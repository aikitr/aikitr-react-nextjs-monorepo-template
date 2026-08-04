# Aikitr — a React monorepo where the backend is a plugin

Most "full-stack templates" are a frontend welded to one vendor. Rip out Supabase and
you are not refactoring a data layer — you are rewriting the application, because
`supabase.from('users')` leaked into three hundred components while nobody was looking.

This template takes the opposite position: **the backend is a swappable
implementation detail**. Application code talks to a `ServiceProvider` interface and
nothing else. Supabase, a Spring Cloud gateway, Firebase and an in-memory mock are
four interchangeable implementations of that interface.

```bash
# The whole demo:
NEXT_PUBLIC_SERVICE_PROVIDER=supabase   pnpm dev   # Postgres + Realtime + RLS
NEXT_PUBLIC_SERVICE_PROVIDER=selfhosted pnpm dev   # Spring Boot + JWT + SSE
NEXT_PUBLIC_SERVICE_PROVIDER=mock       pnpm dev   # no backend at all
```

Same components. Same hooks. Same tests. One environment variable.

---

## Why this is not just "an API layer"

An abstraction is only worth its weight if it survives contact with providers that
genuinely disagree. Three things make this one hold:

**1. A closed error vocabulary.** Supabase returns PostgREST codes, Spring returns
RFC 7807, Firebase returns its own strings. All three are translated into eleven
`ServiceError` codes at the adapter boundary, so UI code branches on
`error.code === 'UNAUTHENTICATED'` instead of on a vendor's error shape.

**2. Capability feature-detection.** Providers are not equally capable, and pretending
otherwise is how abstractions break. Each one publishes a `ProviderCapabilities`
record, and the UI branches on what the backend *can do* — never on its name:

```tsx
// apps/dashboard/src/components/notification-feed.tsx
useNotificationStream(capabilities.realtime)
// Supabase → Realtime channel · Spring → SSE · Firebase → polling fallback
```

**3. Boundaries that are enforced, not documented.** Exactly one file per app may
name a provider — its composition root, `src/lib/services.ts`. Two independent guards
fail CI if anything else does, one via ESLint and one via source scanning, because a
convention nobody checks is a convention that already broke.

---

## Quick start

```bash
pnpm install
cp apps/portal/.env.example apps/portal/.env.local
pnpm dev
```

With no configuration at all the apps boot on the `mock` provider — a complete
in-memory backend with seeded users, notifications and a demo account
(`demo@aikitr.dev` / `demo-password`). There is nothing to install, nothing to
sign up for, and the UI is fully interactive.

Point it at something real by editing `.env.local`:

```dotenv
NEXT_PUBLIC_SERVICE_PROVIDER=supabase
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=…
```

**Requirements:** Node ≥ 20.11, pnpm ≥ 9 (the repo pins pnpm 11 via `packageManager`).

---

## What is in the box

### Applications

| App | Port | Provider | What it demonstrates |
| --- | --- | --- | --- |
| `apps/portal` | 3000 | Supabase + mock | Public product surface: i18n routing (`en` / `zh-CN`), forms with server-driven field errors, optimistic mutations |
| `apps/admin` | 3001 | Self-hosted + mock | Back-office: RBAC-gated views, server-side paginated tables, a capability matrix for the active backend |
| `apps/dashboard` | 3002 | Supabase + mock | Signed-in workspace: realtime notifications with an honest polling fallback, Zustand client state, motion |

Three apps rather than one, because a single app can fake provider-independence by
accident. Three apps on three different providers, sharing one component library,
cannot.

### Packages

| Package | Responsibility |
| --- | --- |
| `@aikitr/types` | Domain models. No vendor types, no framework types. |
| `@aikitr/services-core` | The `ServiceProvider` contract, `ServiceError`, `ProviderCapabilities`, and a reusable contract test suite. |
| `@aikitr/services-supabase` · `-selfhosted` · `-firebase` · `-mock` | Four implementations of that contract. |
| `@aikitr/services` | Factory, registry and React bindings. Sub-path exports (`/supabase`, `/mock`, …) keep unused SDKs out of the bundle. |
| `@aikitr/api-client` | Transport for the self-hosted provider: retries, timeouts, interceptors, RFC 7807 parsing. |
| `@aikitr/auth` | Session context, route guards, and a client-side permission matrix. |
| `@aikitr/hooks` | TanStack Query hooks over the service contract. Query keys, optimistic updates, invalidation. |
| `@aikitr/ui` | ~40 accessible components on Radix + Tailwind v4, plus composites (`DataTable`, `ErrorState`, `EmptyState`, `ConfirmDialog`). |
| `@aikitr/utils` · `@aikitr/database` | Framework-free helpers; Drizzle schema for the self-hosted path. |

---

## The guards

Architecture that depends on discipline decays. Everything below runs in `pnpm check`:

```bash
pnpm boundaries   # no app may import a provider outside its composition root
pnpm i18n         # every t('…') key exists in every locale, and locales stay in sync
pnpm lint         # ESLint, including a no-restricted-imports mirror of the above
pnpm typecheck    # strict TS, no `any`, exactOptionalPropertyTypes
pnpm test         # unit + contract suites
pnpm test:e2e     # Playwright, per app
```

Two of these are worth calling out:

**The contract suite.** `@aikitr/services-core` exports `runProviderContractTests()`.
Every provider runs the *same* assertions, so "implements the interface" means
"passes the behaviour tests", not "compiles". The self-hosted provider runs them
against an in-memory fake Spring gateway that also verifies the wire format —
zero-based `Page<T>` offsets, RFC 7807 bodies, tenant and trace header propagation.

**The degradation matrix.** `apps/dashboard` runs its E2E specs twice: once with
`capabilities.realtime === true`, once with it forced false. The specs assert both
branches rather than skipping. A capability flag tested in only one position is a
capability flag that has not been tested.

```bash
pnpm --filter @aikitr/dashboard test:e2e                    # realtime
E2E_DEGRADED=1 pnpm --filter @aikitr/dashboard test:e2e     # polling fallback
```

---

## Documentation

| Document | Read it when |
| --- | --- |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | You want the reasoning: layers, the error vocabulary, capabilities, why the boundary is drawn where it is. |
| [`docs/adding-a-provider.md`](docs/adding-a-provider.md) | You are wiring a backend that is not one of the four. |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | You are about to open a pull request. |

---

## Honest limitations

- **The permission matrix in `@aikitr/auth` is UX, not security.** It decides which
  buttons render. Every rule must be re-enforced server-side — Postgres RLS on
  Supabase, `@PreAuthorize` on Spring. Editing it in devtools reveals affordances; it
  does not grant access.
- **The Firebase provider is a scaffold.** It implements the contract and reports
  `realtime: false`; it exists to prove the abstraction survives a genuinely different
  backend, not as a production adapter.
- **`pnpm install` respects pnpm 11's supply-chain cooldown.** A dependency published
  in the last 24 hours will be refused. That is deliberate. See
  [`CONTRIBUTING.md`](CONTRIBUTING.md#dependencies) before reaching for a bypass flag.
