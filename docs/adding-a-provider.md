# Adding a provider

You need a backend that is not one of the four shipped providers — a private Postgres
instance, a different BaaS, a gRPC gateway. This guide walks through wiring it as a first‑class
`ServiceProvider` so the rest of the app never learns its name.

Read [`ARCHITECTURE.md`](ARCHITECTURE.md) first if you have not; it explains *why* the seam
exists and the boundary guards that will reject a wrong‑shaped provider.

The whole exercise is **additive**. No file under `apps/*`, `packages/ui`, `packages/hooks`
changes. That is the proof the abstraction works.

---

## 0. The 30‑second version

1. Create `packages/services/services-<name>/` (layer 3).
2. Implement a `ServiceProvider` factory from `@aikitr/services-core` types.
3. Translate the backend's errors into `ServiceError` codes.
4. Declare a `ProviderCapabilities` record (opt *in* to what you support).
5. Register a sub‑path export (`@aikitr/services/<name>`) in `@aikitr/services`.
6. In each app that will ship it: add `<name>Provider` to the composition‑root `registry`
   **and** list `<name>` in `package.json` → `aikitr.serviceProviders`.
7. Make `runProviderContractTests()` green for your provider.
8. Decide which `ProviderCapabilities` you honour, and add a degraded E2E branch if you
   decline `realtime`.

---

## 1. Scaffold the package

Mirror the layout of an existing provider (`packages/services/services-supabase`):

```
packages/services/services-<name>/
  package.json          # name: @aikitr/services-<name>; deps: @aikitr/services-core, @aikitr/database, <your SDK>
  tsconfig.json         # extends the workspace base
  src/
    index.ts            # exports `<name>Provider` (a ProviderDefinition) and the config type
    client.ts           # typed client alias + any provider-specific config types
    errors.ts           # error mapping → ServiceError
    auth.ts user.ts tenant.ts storage.ts notification.ts payment.ts   # the six services
```

`package.json` must place the package at **layer 3**. The boundary guard (`scripts/check-boundaries.mjs`)
knows the provider layer by exact name, so name it exactly `@aikitr/services-<name>` and add it
to `PROVIDER_PACKAGES` in that script if it is a brand‑new name the guard does not already list.
(Providers named `supabase` / `selfhosted` / `firebase` / `mock` are already recognised.)

---

## 2. Implement the factory

A provider package exports a `ProviderDefinition`, built with `defineProvider` from
`@aikitr/services`. The `create` function receives the config and returns a `ServiceProvider`.

```ts
// packages/services/services-<name>/src/index.ts
import { defineProvider, type ServiceProvider } from '@aikitr/services'
import type { ProviderConfigMap } from '@aikitr/services' // the shared config map
import { create<Name>AuthService } from './auth'
// … the other five services

export interface <Name>ProviderConfig {
  url: string
  apiKey: string
  disableRealtime?: boolean
}

// Register this provider's config shape in the shared ProviderConfigMap
// (packages/services/factory/src/config.ts) under the key "<name>".

export const <name>Provider = defineProvider({
  name: '<name>',
  create(config): ServiceProvider {
    const client = new <Name>Client(config)
    return {
      name: '<name>',
      capabilities: {
        realtime: !config.disableRealtime && <supportsRealtime>,
        fileUpload: <bool>,
        signedUrls: <bool>,
        multiTenancy: <bool>,
        hostedBillingPortal: <bool>,
        oauthProviders: <OAuthProviderId[]>,
        rowLevelSecurity: <bool>,
      },
      auth: create<Name>AuthService(client),
      user: create<Name>UserService(client),
      tenant: create<Name>TenantService(client),
      storage: create<Name>StorageService(client),
      notification: create<Name>NotificationService(client, config),
      payment: create<Name>PaymentService(client),
    }
  },
})
```

Each service file returns the matching interface from `@aikitr/services-core`
(`AuthService`, `UserService`, `TenantService`, `StorageService`, `NotificationService`,
`PaymentService`). The interfaces are *types only* — implement them; do not import their files
into app code.

> **Server vs browser instances.** `create` returns a **fresh** instance every call. The app
> composition root memoises it for the browser (`getBrowserServices`) and calls `create` per
> request on the server. Never cache a client at module scope on the server — that is how one
> user's token reaches another user.

---

## 3. Translate errors

Every backend has its own failure shape. Map it to `ServiceError` at the adapter boundary so UI
code branches on `error.code`, never on a vendor type. The vocabulary is eleven codes
(`@aikitr/services-core/errors`): `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`,
`VALIDATION_FAILED`, `RATE_LIMITED`, `QUOTA_EXCEEDED`, `PROVIDER_UNAVAILABLE`,
`NOT_IMPLEMENTED`, `CANCELLED`, `UNKNOWN`.

```ts
// packages/services/services-<name>/src/errors.ts
import { ServiceError, type ServiceErrorCode } from '@aikitr/services-core'

export function toServiceError(error: unknown, operation: string): ServiceError {
  if (error instanceof ServiceError) return error
  // …map your backend's status / error class to a ServiceErrorCode…
  return ServiceError.from(error, '<name>')
}
```

`ServiceError.from(error, provider)` already handles `AbortError` → `CANCELLED`. Use
`ServiceError.validation(violations, provider)` for field errors so forms can bind them, and
`ServiceError.notImplemented(capability, provider)` inside any method you choose not to support.

---

## 4. Declare capabilities honestly

Start from `DEFAULT_CAPABILITIES` (all `false`) and opt *in* to each behaviour you actually
implement. The UI feature‑detects on these flags; a capability you advertise but do not honour
is a silent bug. If you cannot do realtime, say so — the dashboard will run its polling fallback
and the E2E degradation branch still passes.

---

## 5. Register the sub‑path export

In `packages/services/factory/package.json`, add a sub‑path so apps can import just your
provider:

```jsonc
"exports": {
  ".": "./src/index.ts",
  "./auto": "./src/auto.ts",
  "./react": "./src/react.tsx",
  "./supabase": "./src/providers/supabase.ts",
  "./selfhosted": "./src/providers/selfhosted.ts",
  "./firebase": "./src/providers/firebase.ts",
  "./mock": "./src/providers/mock.ts",
  "./<name>": "./src/providers/<name>.ts"   // ← add this
}
```

`src/providers/<name>.ts` should re‑export your `<name>Provider` so the import path
`@aikitr/services/<name>` resolves. **Do not** add your provider to `./auto` unless you want it
bundled into every app that imports `@aikitr/services/auto` — prefer apps registering exactly
the providers they ship (see step 6), which keeps unused SDKs out of the client.

Also add `<name>` to `SERVICE_PROVIDER_NAMES` in `@aikitr/services-core/provider.ts` and to the
`ProviderConfigMap` / per‑provider `configFromEnv` helpers in
`packages/services/factory/src/{config,env}.ts` so `createServicesFromEnv` can drive it from the
`NEXT_PUBLIC_SERVICE_PROVIDER` variable.

---

## 6. Wire the composition root (per app)

In each app that will run your provider, edit `src/lib/services.ts`:

```ts
import { <name>Provider } from '@aikitr/services/<name>'
// …
const registry = [supabaseProvider, <name>Provider]   // only what this app ships
```

…and declare it in that app's `package.json`:

```jsonc
"aikitr": {
  "serviceProviders": ["supabase", "<name>"]
}
```

Both guards require this: the boundary script rejects a provider import outside the composition
root, and it rejects a provider that is *used* but not *declared* in `aikitr.serviceProviders`.
The registry (not `@aikitr/services/auto`) is the bundle‑size lever — only listed providers are
compiled into the client.

Set the active backend with the env variable:

```dotenv
NEXT_PUBLIC_SERVICE_PROVIDER=<name>
NEXT_PUBLIC_<NAME>_URL=…
```

---

## 7. Pass the contract suite

`@aikitr/services-core` exports `runProviderContractTests()`. Run the **same** assertions every
other provider runs — this is what makes "implements the interface" mean *behaves correctly*,
not *compiles*. Your provider's test file calls it against a real or faked backend:

```ts
import { runProviderContractTests } from '@aikitr/services-core'
import { <name>Provider } from '../src'

runProviderContractTests('<name>', (config) => <name>Provider.create(config))
```

If you implement the self‑hosted‑style REST contract, you get extra mileage from the in‑memory
fake gateway the self‑hosted provider ships: it asserts the wire format (zero‑based `Page<T>`
offsets, RFC 7807 bodies, tenant and trace header propagation). Borrow that pattern for any HTTP
backend so the *transport* is tested, not just the mapping.

---

## 8. Honour degradation

If your provider does not set `capabilities.realtime`, the dashboard's polling fallback covers
it — but you must prove that branch still works. Add or extend the E2E specs so they run with the
capability forced off:

```bash
E2E_DEGRADED=1 pnpm --filter @aikitr/dashboard test:e2e
```

A capability tested in only one position has not been tested.

---

## 9. Pitfalls (learned the hard way)

- **Row types are `type`, not `interface`.** Supabase's `Database` generic requires each
  `Tables[…].Row` to satisfy `Record<string, unknown>`; a named `interface` does **not** carry
  the implicit index signature and collapses every table operation to `never`. Declare row
  shapes in `@aikitr/database` as `type` aliases (inline objects). Reuse them across SQL‑backed
  providers via the shared `TABLES` constant.
- **Attach `abortSignal` *before* the terminal method.** `RequestContext.signal` becomes a
  PostgREST `abortSignal`. But the terminal `.single()` / `.maybeSingle()` builders return the
  base `PostgrestBuilder`, which no longer exposes a public `abortSignal`. So
  `withSignal(builder.select(…).eq(…), context).maybeSingle()` — apply the signal to the filter
  builder, then terminate. The bundled `withSignal` helper already tolerates builders that lack
  `abortSignal` (it simply passes them through), so signal propagation is best‑effort, not a
  hard requirement.
- **Next.js env access must be literal.** In a client bundle, `process.env.NEXT_PUBLIC_X` is
  textually substituted; `process.env[key]` is not and evaluates to `undefined`. Hand the
  composition root an object literal of literal accesses (see `env.ts`).
- **Do not branch on provider name in UI.** Use `useCapabilities()` / `if (services.capabilities.realtime)`.
  Code that switches on `'supabase'` breaks the moment a fifth provider appears.
- **Keep the module‑level registry additive.** Register your provider via `defineProvider` +
  the app's `registry` array. Avoid mutating the global registry from app code unless you truly
  need `@aikitr/services/auto`.
