# Aikitr — a React monorepo wired to a Spring Cloud backend

Most "full-stack templates" weld the frontend to one vendor. This one puts a thin
`ServiceProvider` interface between the UI and the backend, so application code never touches a
transport client directly — and there is exactly one backend behind it.

> **The backend is your Spring Cloud gateway** (JWT auth + Server-Sent Events).
> Point `NEXT_PUBLIC_API_BASE_URL` at it and every app runs.

```bash
pnpm install
cp apps/portal/.env.example apps/portal/.env.local   # set NEXT_PUBLIC_API_BASE_URL
pnpm dev
```

---

## Why an interface, even with one backend

The seam is not there to keep a second vendor warm. It is there because a transport client and
an application are two different rates of change. Three things keep it honest:

**1. A closed error vocabulary.** The gateway returns RFC 7807 `ProblemDetail` bodies. The
adapter translates them — along with timeouts, aborts and bodiless 5xx — into eleven
`ServiceError` codes at the boundary, so UI code branches on `error.code === 'UNAUTHENTICATED'`
instead of on a status number.

**2. Capability feature-detection.** Not every deployment enables every feature. The provider
publishes a `ProviderCapabilities` record and the UI branches on what it _can do_, never on a
backend name:

```tsx
// apps/dashboard/src/components/notification-feed.tsx
useNotificationStream(capabilities.realtime) // SSE when the gateway exposes it
```

**3. Boundaries that are enforced, not documented.** Exactly one file per app may import the
adapter — its composition root, `src/lib/services.ts`. Everything else sees only the contract
surface, `@aikitr/api-client`. Two independent guards fail CI if that is violated: one via
ESLint, one via source scanning.

---

## Quick start

```bash
pnpm install
cp apps/portal/.env.example apps/portal/.env.local
pnpm dev
```

Set `NEXT_PUBLIC_API_BASE_URL` in `.env.local` to your Spring Cloud gateway (or a WireMock /
MSW stub). There is no in-memory mock: E2E and local runs need a real (or stubbed) gateway.

**Requirements:** Node ≥ 20.11, pnpm ≥ 9 (the repo pins pnpm 11 via `packageManager`).

---

## What is in the box

### Applications

| App              | Port | What it demonstrates                                                                                               |
| ---------------- | ---- | ------------------------------------------------------------------------------------------------------------------ |
| `apps/portal`    | 3000 | Public product surface: i18n routing (`en` / `zh-CN`), forms with server-driven field errors, optimistic mutations |
| `apps/admin`     | 3001 | Back-office: RBAC-gated views, server-side paginated tables, a capability matrix for the live gateway              |
| `apps/dashboard` | 3002 | Signed-in workspace: realtime notifications over SSE, an honest polling fallback, Zustand client state, motion     |

### Packages

| Package              | Layer | Responsibility                                                                                                                                                                                       |
| -------------------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@aikitr/types`      | 0     | Domain models (`UserProfile`, `Session`, `Paginated<T>` …). No wire types, no framework types.                                                                                                       |
| `@aikitr/utils`      | 1     | Framework-free helpers (`cn`, pagination, …).                                                                                                                                                        |
| `@aikitr/errors`     | 1     | The closed `ServiceError` vocabulary — eleven codes, no HTTP statuses. A leaf package, so `@aikitr/ui` can consume it without touching transport.                                                    |
| `@aikitr/api-client` | 2     | **Root** = the contract: `ServiceProvider`, `ProviderCapabilities`, `RequestContext`, and a reusable contract test suite. **`/spring`** = the one adapter: REST, JWT store, SSE, DTO→domain mapping. |
| `@aikitr/auth`       | 3     | The DI context (`ServicesProvider`, `useServices`, `useCapabilities`), session state, route guards, and a client-side permission matrix.                                                             |
| `@aikitr/ui`         | 3     | ~40 accessible components on Radix + Tailwind v4, plus composites (`DataTable`, `ErrorState`, `EmptyState`, `ConfirmDialog`).                                                                        |
| `@aikitr/hooks`      | 4     | TanStack Query hooks over the service contract. Query keys, optimistic updates, invalidation.                                                                                                        |

Only `@aikitr/api-client/spring` names the backend. Nothing above layer 2 may import it —
except each app's composition root, which is the whole point of having one.

---

## The guards

Architecture that depends on discipline decays. Everything below runs in `pnpm check`:

```bash
pnpm boundaries   # no business code may import the adapter outside its composition root
pnpm i18n         # every t('…') key exists in every locale, and locales stay in sync
pnpm lint         # ESLint, including a no-restricted-imports mirror of the above
pnpm typecheck    # strict TS, no `any`, exactOptionalPropertyTypes
pnpm test         # unit + contract suites
pnpm test:e2e     # Playwright, per app
```

**The contract suite.** `@aikitr/api-client` exports `runProviderContractTests()`. The Spring
adapter runs them against an in-memory fake gateway that also verifies the wire format —
zero-based `Page<T>` offsets, RFC 7807 bodies, tenant and trace header propagation.
"Implements the interface" means "passes the behaviour tests", not "compiles".

---

## Documentation

| Document                                                         | Read it when                                                                                               |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)                   | You want the reasoning: layers, the error vocabulary, capabilities, why the boundary is drawn where it is. |
| [`docs/services-architecture.md`](docs/services-architecture.md) | You are working inside `packages/api-client` and want the file-level layout.                               |
| [`CONTRIBUTING.md`](CONTRIBUTING.md)                             | You are about to open a pull request.                                                                      |

---

## Honest limitations

- **The permission matrix in `@aikitr/auth` is UX, not security.** It decides which buttons
  render. Every rule must be re-enforced server-side by Spring Security's `@PreAuthorize`.
  Editing it in devtools reveals affordances; it does not grant access.
- **There is no in-memory mock backend.** Local and E2E runs need a running Spring Cloud
  gateway (or a WireMock / MSW stub) at `NEXT_PUBLIC_API_BASE_URL`.
- **`pnpm install` respects pnpm 11's supply-chain cooldown.** A dependency published in the
  last 24 hours will be refused. That is deliberate. See
  [`CONTRIBUTING.md`](CONTRIBUTING.md#dependencies) before reaching for a bypass flag.
