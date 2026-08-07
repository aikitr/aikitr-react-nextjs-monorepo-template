# Service layer architecture (single backend)

This document describes the structure of `packages/api-client` — the package that owns both the
service contract and the one adapter that implements it (your Spring Cloud gateway). It is the
companion to [`ARCHITECTURE.md`](ARCHITECTURE.md) for work that happens inside that package.

---

## 1. One package, two entry points

There used to be five packages under `packages/services/` — a contract, a factory, and one
adapter per vendor. With a single backend, that shape cost four `package.json` files, four
`tsconfig` files and a registry indirection to express one decision. It is now:

```
packages/api-client/
├── src/
│   ├── contracts/     # the contract — no network code
│   ├── spring/        # the one adapter (Spring Cloud REST)
│   └── index.ts       # export * from './contracts'
└── package.json       # exports: "." and "./spring"
```

The split that matters is not "package vs package" — it is **which import path you are allowed
to type**. `@aikitr/api-client` is the contract surface and is open to everyone.
`@aikitr/api-client/spring` names the backend and is closed to everything except composition
roots.

### `./contracts` — the contract

Defines the shapes the backend implements. Contains **no** network code:

- `ServiceProvider` — `auth`, `user`, `tenant`, `storage`, `notification`, `payment`, plus
  `name` and `capabilities`.
- `AuthService`, `UserService`, … — the six service interfaces.
- `RequestContext` — per-call `signal`, tenant and trace propagation.
- `ProviderCapabilities` — what this deployment can do.
- `ServiceError`, `SERVICE_ERROR_CODES` — re-exported from `@aikitr/errors` so consumers need
  only one import.
- `runProviderContractTests()` — the shared behaviour suite the adapter must pass.

### `./spring` — the adapter

Wraps the Spring Cloud gateway. Owns everything backend-specific:

- `auth.ts` — login / logout / register / getCurrentUser / getSession / refreshSession /
  OAuth / password reset, built on a JWT token store.
- `user.ts`, `tenant.ts`, `storage.ts`, `notification.ts`, `payment.ts` — the five business
  services.
- `dto.ts` — the wire format (`UserDTO`, `SpringPage<T>`, …) and the DTO→domain mapping
  (`mapUserDTO`, `mapPage`, …). **No DTO leaves this package.**
- `client.ts` — the HTTP client: base URL, retries, timeouts, interceptors.
- `errors.ts` — RFC 7807 `ProblemDetail`, timeouts and aborts → `ServiceError` codes.
- `provider.ts` — `createSpringServices(config)`, returning a `ServiceProvider`, and the
  published `CAPABILITIES`.
- `singleton.ts` — `getBrowserServices(build)` / `resetBrowserServices()`, the per-tab
  browser instance.

`createSpringServices` throws if `config.baseUrl` is empty, so a misconfigured app fails loudly
at startup rather than at the first API call.

---

## 2. The user type

There is exactly one user shape above the adapter: `UserProfile`, owned by `@aikitr/types`.

`mapUserDTO` converts the gateway's `UserDTO` at the boundary — including `dto.attributes` →
`metadata`, and the profile fields the wire format leaves absent → `null`. Everything above
`@aikitr/api-client/spring` (auth context, hooks, components) is written against `UserProfile`
and never sees a DTO field name.

That is why nothing in the shared layers is generic. The previous design carried a `TUser` type
parameter and an `AppUserRegistry` module augmentation so each app could pin its backend-native
shape; with one backend and a mapping function, the parameter had exactly one possible value
and the indirection was pure cost.

```ts
// role resolution, everywhere:
const role = session.user.metadata['role']
```

---

## 3. Capabilities, not names

`createSpringServices` publishes a `CAPABILITIES` record (realtime via SSE, file upload, signed
URLs, multi-tenancy, hosted billing, OAuth providers). The UI branches on
`services.capabilities.*` — never on `'spring'`. Capabilities are a **deployment** switch: a
gateway without the SSE endpoint reports `realtime: false` and the same component falls back to
polling. That branch is covered by the contract suite.

---

## 4. Boundary guards

Two guards keep adapter code out of `apps/*`, `packages/ui`, `packages/hooks`:

- **ESLint** (`@aikitr/eslint-config`) — `no-restricted-imports` blocks
  `@aikitr/api-client/spring` everywhere except `src/lib/services.ts`.
- **`scripts/check-boundaries.mjs`** — source scan that enforces the same rule plus layer
  direction (`types` 0 → `utils`/`errors` 1 → `api-client` 2 → `auth`/`ui` 3 → `hooks` 4).

Both run in CI; run `pnpm boundaries` locally.

---

## 5. Adding a backend method

To expose a new capability:

1. Add the method to the relevant interface in `src/contracts/` (e.g. `UserService`).
2. Implement it in `src/spring/`, mapping DTO→domain inside the package.
3. If it is a new wire shape, add the DTO and its mapping in `dto.ts`.
4. Extend `runProviderContractTests()` so the behaviour is pinned, not just the signature.
5. Use it from a hook in `@aikitr/hooks` or a component — never by importing the adapter.

Nothing in `apps/*` changes. The composition root already hands the whole `ServiceProvider`
down through `<ServicesProvider>`.
