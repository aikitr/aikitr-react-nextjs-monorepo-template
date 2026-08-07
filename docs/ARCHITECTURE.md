# Architecture

This document explains _why_ the monorepo is shaped the way it is. For task-oriented
instructions — working inside `packages/api-client`, opening a pull request — see
[`services-architecture.md`](services-architecture.md) and [`CONTRIBUTING.md`](../CONTRIBUTING.md).

If you read one sentence, read this:

> **Application code talks to a `ServiceProvider` interface and nothing else.
> The backend is a Spring Cloud gateway reached only through that interface.**

The HTTP client may appear in exactly one file per app. Everywhere else it is impossible —
there is no import path to a transport from `apps/*`, `packages/ui` or `packages/hooks`.

---

## 1. The mental model

The backend is your Spring Cloud gateway (JWT auth + Server-Sent Events). The UI never calls it
directly; it goes through the `ServiceProvider` contract exported by `@aikitr/api-client`. The
one implementation lives behind a separate entry point, `@aikitr/api-client/spring`.

That is the whole seam: **one package, two import paths.** The root is open to everyone; the
`/spring` subpath is closed to everything except each app's composition root
(`src/lib/services.ts`). Keeping them in one package removes four `package.json` files and a
provider registry that existed only to express a decision the repo now makes once, at compile
time.

---

## 2. The layered map

Dependencies only point **downwards**. `scripts/check-boundaries.mjs` enforces this at the
dependency-graph level; ESLint enforces the import rule at the source level. The layers are:

| Layer | Packages                          | May depend on |
| ----: | --------------------------------- | ------------- |
|     0 | `@aikitr/types`                   | —             |
|     1 | `@aikitr/utils`, `@aikitr/errors` | ≤ 0           |
|     2 | `@aikitr/api-client`              | ≤ 1           |
|     3 | `@aikitr/auth`, `@aikitr/ui`      | ≤ 2           |
|     4 | `@aikitr/hooks`                   | ≤ 3           |

Rule of thumb: **layer 2 holds the contract _and_ the only transport; layers 3–4 hold app
logic.** Nothing above layer 2 contains a URL, a header or a `fetch`.

`@aikitr/ui` sits at layer 3 alongside `@aikitr/auth`, but it does **not** depend on
`@aikitr/api-client` — it reaches for `@aikitr/errors` only, so the design system stays usable
outside this repo.

### Packages at a glance

- **`@aikitr/types`** — domain models only (`UserProfile`, `Session`, `Paginated<T>`). No wire
  types, no framework types.
- **`@aikitr/utils`** — framework-free helpers (`cn`, pagination, etc.).
- **`@aikitr/errors`** — the closed `ServiceError` vocabulary. A leaf package so both the API
  client and the design system can consume it without depending on each other.
- **`@aikitr/api-client`** — root: the contract (`ServiceProvider`, `ProviderCapabilities`,
  `RequestContext`) and the reusable contract test suite. `/spring`: the one adapter — REST
  transport, JWT token store, SSE, DTO→domain mapping, `createSpringServices`,
  `getBrowserServices`.
- **`@aikitr/auth`** — the DI context (`ServicesProvider`, `useServices`, `useCapabilities`),
  session state, route guards, client-side permission matrix (UX, not security).
- **`@aikitr/ui`** — Radix + Tailwind components and composites.
- **`@aikitr/hooks`** — TanStack Query hooks over the service contract.

### Applications

| App              | Port | Demonstrates                                                                  |
| ---------------- | ---- | ----------------------------------------------------------------------------- |
| `apps/portal`    | 3000 | i18n routing (`en`/`zh-CN`), server-driven field errors, optimistic mutations |
| `apps/admin`     | 3001 | RBAC-gated views, server-side paginated tables, capability matrix             |
| `apps/dashboard` | 3002 | Realtime notifications (SSE) with an honest polling fallback, Zustand, motion |

---

## 3. The contract

Three things keep the abstraction honest when the gateway genuinely disagrees with the UI's
assumptions.

### 3.1 A closed error vocabulary

The gateway returns RFC 7807 `ProblemDetail` bodies. The adapter translates them — plus
timeouts, aborts and bodiless 5xx — into one of **eleven** `ServiceError` codes (see
`@aikitr/errors`, re-exported from `@aikitr/api-client`):

```
UNAUTHENTICATED · FORBIDDEN · NOT_FOUND · CONFLICT · VALIDATION_FAILED
RATE_LIMITED · QUOTA_EXCEEDED · PROVIDER_UNAVAILABLE · NOT_IMPLEMENTED
CANCELLED · UNKNOWN
```

UI code branches on `error.code === 'UNAUTHENTICATED'`, never on a status number.
`ServiceError` also carries `violations` (for form binding), `provider`, `requestId`, and
`isRetryable` / `requiresAuthentication` helpers.

### 3.2 Capability feature-detection

Not every deployment enables every feature, and pretending otherwise is how abstractions break.
The provider publishes a `ProviderCapabilities` record:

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

The UI branches on **what the deployment can do**, never on a backend name:

```tsx
const { realtime } = useCapabilities()
return realtime ? <LiveFeed /> : <PollingFeed />
```

A gateway that exposes the SSE endpoint reports `realtime: true`. One that does not reports
`false`, and the same component degrades to interval refetch — a path covered by the contract
suite, so the degraded branch is never left untested.

### 3.3 Boundaries that are enforced, not documented

Exactly one file per app may import the adapter — its composition root
(`src/lib/services.ts`). Two independent guards fail CI if anything else does:

1. **ESLint** — a `no-restricted-imports` rule in the shared config that rejects
   `@aikitr/api-client/spring` (and raw HTTP libraries) outside the composition root.
2. **`scripts/check-boundaries.mjs`** — a source scan that:
   - forbids HTTP clients (`axios`, `ofetch`, `got`, …) outside `packages/api-client` (Rule 1);
   - allows `@aikitr/api-client/spring` only from `src/lib/services.ts` (Rule 2);
   - enforces the layer direction (Rule 3).

A convention nobody checks is a convention that already broke.

---

## 4. The composition root

The composition root builds the `ServiceProvider` once and hands it to the React tree via
`<ServicesProvider>`. Abridged from `apps/admin/src/lib/services.ts`:

```ts
import type { ServiceProvider } from '@aikitr/api-client'
import {
  createSpringServices,
  getBrowserServices,
  type SpringProviderConfig,
} from '@aikitr/api-client/spring'

function buildConfig(env: Record<string, string | undefined>): SpringProviderConfig {
  const config: SpringProviderConfig = { baseUrl: env.NEXT_PUBLIC_API_BASE_URL ?? '' }
  if (env.NEXT_PUBLIC_API_TIMEOUT_MS) {
    const ms = Number(env.NEXT_PUBLIC_API_TIMEOUT_MS)
    if (Number.isFinite(ms)) config.requestTimeoutMs = ms
  }
  return config
}

const build = (): ServiceProvider => createSpringServices(buildConfig(publicEnv()))

export function getClientServices(): ServiceProvider {
  // Server render of a client component: fresh instance. Browser: shared per tab.
  return typeof window === 'undefined' ? build() : getBrowserServices(build)
}

export function createServerServices(): ServiceProvider {
  return build()
}
```

`apps/*/src/app/providers.tsx` then wraps the tree:

```tsx
<ServicesProvider services={getClientServices()}>{children}</ServicesProvider>
```

Components and hooks reach the instance through `useServices()` / `useCapabilities()` and
receive an **interface**.

Two wiring rules matter:

- **Client:** one shared instance per tab (`getBrowserServices` memoises it) so the auth
  session and the SSE connection are not duplicated.
- **Server:** a **fresh instance per request** (`createServerServices`). A module-level
  singleton on the server would let one user's access token leak into another user's render.

---

## 5. The user type

There is exactly one user shape above the adapter: `UserProfile`, owned by `@aikitr/types`.
`mapUserDTO` converts the gateway's `UserDTO` at the boundary — `attributes` → `metadata`,
absent profile fields → `null` — so nothing above `@aikitr/api-client/spring` ever sees a wire
field name.

This is why the shared layers carry no generics. Role resolution, for example, is a single
non-generic function in `@aikitr/auth/server`:

```ts
const role = session.user.metadata['role']
```

---

## 6. Data flow

```
page / component
   │  useServices() → ServiceProvider (interface only)
   ▼
@aikitr/hooks              TanStack Query: query keys, optimistic updates, invalidation
   ▼
ServiceProvider            e.g. services.user.getProfile(context?)
   ▼
@aikitr/api-client/spring  maps domain call → REST call, DTO → domain, error → ServiceError
   ▼
backend                    Spring Cloud gateway
```

`RequestContext` (the optional last argument on every service method) carries a cancellation
`signal`, tenant scope, locale, access token, idempotency and trace id. It is optional so call
sites stay terse (`services.user.list()`) while server components and background jobs can still
pass a signal or override the tenant.

---

## 7. Tests that prove the seam

`@aikitr/api-client` exports `runProviderContractTests()`. The Spring adapter runs them against
an in-memory fake gateway that additionally verifies the wire format — zero-based `Page<T>`
offsets, RFC 7807 bodies, tenant and trace header propagation. "Implements the interface" means
_passes the behaviour tests_, not _compiles_.

---

## 8. Honest limitations

- **The permission matrix in `@aikitr/auth` is UX, not security.** It decides which buttons
  render. Every rule must be re-enforced server-side by Spring Security's `@PreAuthorize`.
  Editing it in devtools reveals affordances; it does not grant access.
- **There is no in-memory mock backend.** Local and E2E runs need a running Spring Cloud
  gateway (or a WireMock / MSW stub) at `NEXT_PUBLIC_API_BASE_URL`.
- **`pnpm install` respects pnpm 11's supply-chain cooldown.** A dependency published in the
  last 24 hours is refused by default. That is deliberate — see
  [`CONTRIBUTING.md`](../CONTRIBUTING.md#dependencies) before reaching for a bypass flag.
