# Architecture

This document explains *why* the monorepo is shaped the way it is. For task‑oriented
instructions — adding a backend, opening a pull request — see
[`adding-a-provider.md`](adding-a-provider.md) and [`CONTRIBUTING.md`](../CONTRIBUTING.md).

If you read one sentence, read this:

> **Application code talks to a `ServiceProvider` interface and nothing else.
> The backend is a swappable implementation detail.**

`supabase.from('users')` may appear in exactly one place per app. Everywhere else it is
impossible — there is no import path to a backend SDK from `apps/*` or `packages/ui`.

---

## 1. The mental model

A typical "full‑stack template" welds the frontend to one vendor. Rip out Supabase and you
are not refactoring a data layer, you are rewriting the application, because `supabase.from(...)`
leaked into hundreds of components.

This repo inverts that. There is one seam — the `ServiceProvider` contract in
`@aikitr/services-core` — and every backend is an implementation of it:

| Provider | Backend | Package |
| --- | --- | --- |
| `supabase` | Postgres + Realtime + RLS | `@aikitr/services-supabase` |
| `selfhosted` | Spring Cloud gateway (JWT + SSE) | `@aikitr/services-selfhosted` |
| `firebase` | Firebase (scaffold) | `@aikitr/services-firebase` |
| `mock` | In‑memory, no network | `@aikitr/services-mock` |

The same components, hooks and tests run against all four, switched by one environment
variable (`NEXT_PUBLIC_SERVICE_PROVIDER`).

---

## 2. The layered map

Dependencies only point **downwards**. `scripts/check-boundaries.mjs` enforces this at the
dependency‑graph level; ESLint enforces the provider‑import rule at the source level. The
layers are:

| Layer | Packages | May depend on |
| ---: | --- | --- |
| 0 | `@aikitr/types` | — |
| 1 | `@aikitr/utils` | types |
| 2 | `@aikitr/services-core`, `@aikitr/api-client`, `@aikitr/database` | ≤ 1 |
| 3 | `@aikitr/services-{supabase,selfhosted,firebase,mock}` | ≤ 2 (and the SDK they wrap) |
| 4 | `@aikitr/services` (the factory) | ≤ 3 |
| 5 | `@aikitr/auth`, `@aikitr/hooks` | ≤ 4 |
| 6 | `@aikitr/ui` | ≤ 5 |

Rule of thumb: **layer 2 holds contracts, layer 3 holds SDKs, layers 4–6 hold app logic.**
Anything above layer 3 contains *zero* backend SDK code.

### Packages at a glance

- **`@aikitr/types`** — domain models only. No vendor types, no framework types.
- **`@aikitr/utils`** — framework‑free helpers (`cn`, pagination, etc.).
- **`@aikitr/services-core`** — the contract: `ServiceProvider`, `ProviderCapabilities`,
  the `ServiceError` vocabulary, and the reusable contract test suite. *No implementation.*
- **`@aikitr/api-client`** — transport for the self‑hosted provider: retries, timeouts,
  interceptors, RFC 7807 parsing.
- **`@aikitr/database`** — Drizzle schema + row types for the SQL‑backed paths. Shared so
  Supabase and a future Postgres provider agree on the physical shape.
- **`@aikitr/services-{supabase,selfhosted,firebase,mock}`** — the four implementations.
- **`@aikitr/services`** — the factory/registry + React bindings. Sub‑path exports
  (`/supabase`, `/mock`, `/selfhosted`, `/firebase`, `/auto`) keep unused SDKs out of the
  client bundle.
- **`@aikitr/auth`** — session context, route guards, client‑side permission matrix (UX, not security).
- **`@aikitr/hooks`** — TanStack Query hooks over the service contract.
- **`@aikitr/ui`** — Radix + Tailwind components and composites.

### Applications

| App | Port | Providers wired | Demonstrates |
| --- | --- | --- | --- |
| `apps/portal` | 3000 | Supabase + mock | i18n routing (`en`/`zh-CN`), server‑driven field errors, optimistic mutations |
| `apps/admin` | 3001 | Self‑hosted + mock | RBAC‑gated views, server‑side paginated tables, capability matrix |
| `apps/dashboard` | 3002 | Supabase + mock | Realtime notifications with an honest polling fallback, Zustand, motion |

Three apps on three different providers, sharing one component library, is what makes the
"provider independence" claim *testable* rather than aspirational.

---

## 3. The contract

Three things keep the abstraction honest when providers genuinely disagree.

### 3.1 A closed error vocabulary

Supabase returns PostgREST codes, Spring returns RFC 7807 `ProblemDetail`, Firebase returns
its own strings. Every provider translates its native failure into one of **eleven**
`ServiceError` codes (see `@aikitr/services-core/errors`):

```
UNAUTHENTICATED · FORBIDDEN · NOT_FOUND · CONFLICT · VALIDATION_FAILED
RATE_LIMITED · QUOTA_EXCEEDED · PROVIDER_UNAVAILABLE · NOT_IMPLEMENTED
CANCELLED · UNKNOWN
```

UI code branches on `error.code === 'UNAUTHENTICATED'`, never on a vendor status number or
error class. `ServiceError` also carries `violations` (for form binding), `provider`,
`requestId`, and `isRetryable` / `requiresAuthentication` helpers.

### 3.2 Capability feature‑detection

Providers are not equally capable, and pretending otherwise is how abstractions break. Each
provider publishes a `ProviderCapabilities` record:

```ts
interface ProviderCapabilities {
  realtime: boolean
  fileUpload: boolean
  signedUrls: boolean
  multiTenancy: boolean
  hostedBillingPortal: boolean
  oauthProviders: readonly OAuthProviderId[]
  rowLevelSecurity: boolean
}
```

The UI branches on **what the backend can do**, never on its name:

```tsx
const { realtime } = useCapabilities()
return realtime ? <LiveFeed /> : <PollingFeed />
// Supabase → Realtime channel · Spring → SSE · Firebase → polling fallback
```

`DEFAULT_CAPABILITIES` (all `false`) is the safe baseline; a provider opts *in* to each
capability it can honour.

### 3.3 Boundaries that are enforced, not documented

Exactly one file per app may name a concrete provider — its composition root
(`src/lib/services.ts`). Two independent guards fail CI if anything else does:

1. **ESLint** — a `no-restricted-imports` rule (the `compositionRootException` in the shared
   config) that rejects provider imports anywhere but the composition root.
2. **`scripts/check-boundaries.mjs`** — a source scan that:
   - forbids backend SDKs (`@supabase/supabase-js`, `firebase`, `prisma`, `axios`, …) outside
     the provider layer (Rule 1);
   - requires every app to declare the providers it ships in `package.json`
     (`aikitr.serviceProviders`) and to only *name* them from its composition root (Rule 2);
   - enforces the layer direction (Rule 3).

A convention nobody checks is a convention that already broke.

---

## 4. The composition root

The composition root builds the `ServiceProvider` once and hands it to the React tree via
`<ServicesProvider>`. Example (`apps/portal/src/lib/services.ts`):

```ts
import { createServicesFromEnv, getBrowserServices, type ServiceProvider } from '@aikitr/services'
import { mockProvider } from '@aikitr/services/mock'
import { supabaseProvider } from '@aikitr/services/supabase'

// Only the providers this app is willing to ship. NOT @aikitr/services/auto,
// which would bundle every SDK into the client.
const registry = [supabaseProvider, mockProvider]

export function getClientServices(): ServiceProvider {
  return getBrowserServices(() =>
    createServicesFromEnv({ env: publicEnv(), fallback: 'mock', registry })
  )
}
```

`apps/*/src/app/providers.tsx` then wraps the tree:

```tsx
<ServicesProvider services={getClientServices()}>
  {children}
</ServicesProvider>
```

Components and hooks reach the instance through `useServices()` / `useCapabilities()` and
receive an **interface** — there is no import path to a Supabase client from `apps/*`.

Two wiring rules matter:

- **Client:** one shared instance per tab (`getBrowserServices` memoises it) so the auth
  session and any realtime socket are not duplicated.
- **Server:** a **fresh instance per request** (`createServerServices`). A module‑level
  singleton on the server would let one user's access token leak into another user's render.

---

## 5. Data flow

```
page / component
   │  useServices() → ServiceProvider (interface only)
   ▼
@aikitr/hooks          TanStack Query: query keys, optimistic updates, invalidation
   ▼
ServiceProvider        e.g. auth.user.getProfile(context?)
   ▼
provider package       maps domain call → SDK call, translates errors → ServiceError
   ▼
backend                Supabase / Spring / Firebase / in‑memory mock
```

`RequestContext` (the optional last argument on every service method) carries a cancellation
`signal`, tenant scope, locale, access token, idempotency and trace id. It is optional so
call sites stay terse (`services.user.list()`) while server components and background jobs
can still pass a signal or override the tenant.

---

## 6. Tests that prove independence

Two suites make "implements the contract" mean *behaves correctly*, not *compiles*.

**Contract suite.** `@aikitr/services-core` exports `runProviderContractTests()`. Every
provider runs the *same* assertions, so switching backends cannot silently change behaviour.
The self‑hosted provider runs them against an in‑memory fake Spring gateway that additionally
verifies the wire format — zero‑based `Page<T>` offsets, RFC 7807 bodies, tenant and trace
header propagation.

**Degradation matrix.** `apps/dashboard` runs its E2E specs **twice**: once with
`capabilities.realtime === true`, once with it forced `false` (`E2E_DEGRADED=1`). The specs
*assert both branches* rather than skipping one. A capability flag tested in only one
position has not been tested.

```bash
pnpm --filter @aikitr/dashboard test:e2e                # realtime branch
E2E_DEGRADED=1 pnpm --filter @aikitr/dashboard test:e2e # polling fallback branch
```

---

## 7. Honest limitations

- **The permission matrix in `@aikitr/auth` is UX, not security.** It decides which buttons
  render. Every rule must be re‑enforced server‑side (Postgres RLS on Supabase,
  `@PreAuthorize` on Spring). Editing it in devtools reveals affordances; it does not grant
  access.
- **The Firebase provider is a scaffold.** It implements the contract and reports
  `realtime: false`; it proves the abstraction survives a genuinely different backend, not a
  production adapter.
- **`pnpm install` respects pnpm 11's supply‑chain cooldown.** A dependency published in the
  last 24 hours is refused by default. That is deliberate — see
  [`CONTRIBUTING.md`](../CONTRIBUTING.md#dependencies) before reaching for a bypass flag.
- **Row types in `@aikitr/database` are `type` aliases, not `interface`s.** Inline object
  types carry an implicit index signature (`Record<string, unknown>`), which Supabase's
  `Database` generic requires; a named `interface` fails the constraint and collapses every
  table operation to `never`. Keep new row types as `type`.
