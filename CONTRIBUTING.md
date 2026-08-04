# Contributing

Thanks for pitching in. This repo is deliberately opinionated — its whole point is that the
backend is a swappable implementation detail, and the conventions below are what keep that
promise machine‑checkable. Read [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the *why* and
[`docs/adding-a-provider.md`](docs/adding-a-provider.md) before adding a backend.

---

## 1. Requirements & first run

- **Node** ≥ 20.11
- **pnpm** ≥ 9 (the repo pins **pnpm 11** via `packageManager` in `package.json` — use it)

```bash
pnpm install
pnpm dev          # boots on the mock provider with zero configuration
```

With no environment at all, every app runs on the `mock` provider: a complete in‑memory backend
with seeded users and notifications. There is nothing to sign up for.

---

## 2. Repository conventions

- **pnpm workspace + Turborepo.** Packages live in `packages/*`, apps in `apps/*`. Run tasks
  through Turbo: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm dev`. Use
  `pnpm --filter <pkg> <script>` to target one.
- **Strict TypeScript.** `strict` and `exactOptionalPropertyTypes` are on. No `any` in
  business code — the typecheck will fail. Prefer `unknown` + narrowing.
- **The boundary is law, not advice.** Application code (`apps/*`, `packages/ui`,
  `packages/hooks`) must never import a backend SDK or name a provider. Exactly one file per app
  may name a provider: its composition root (`src/lib/services.ts`). Two guards enforce this
  (ESLint + `scripts/check-boundaries.mjs`) and they run in CI.
- **Capability, not name.** Branch on `services.capabilities.*` / `useCapabilities()`, never on
  `provider === 'supabase'`.
- **Closed error vocabulary.** Translate backend failures to `ServiceError` codes
  (`@aikitr/services-core`). UI branches on `error.code`.
- **Formatting is automated.** Prettier + ESLint with `--max-warnings 0`. Run `pnpm format` and
  `pnpm lint:fix` before pushing.

---

## 3. The golden rule: one file names the backend

If you add or change how an app reaches a backend, do it **only** in that app's
`src/lib/services.ts` (and register the provider in `package.json → aikitr.serviceProviders`).

```jsonc
"aikitr": { "serviceProviders": ["supabase", "mock"] }
```

Everything else receives a `ServiceProvider` through `<ServicesProvider>` and cannot tell
Supabase from Spring Boot. If you find yourself importing `@supabase/supabase-js` outside
`packages/services/services-supabase`, stop — you have crossed the boundary.

---

## 4. Dependencies

The `.npmrc` encodes a deliberate supply‑chain posture. Do not "fix" it to make an install
faster.

- **`resolution-mode=lowest-direct`.** Every `^x.y.z` resolves to *exactly what the manifest
  declares*, not the newest published version. Upgrades are an explicit `pnpm update`, reviewed
  in a diff — not a side effect of when someone ran install. (The alternative, `highest`, hands
  attackers a same‑day distribution window and collides with the cooldown below.)
- **pnpm 11 `minimumReleaseAge` cooldown.** A package published in the last 24 hours is refused
  by default. That is intentional.
- **Network tuning** (`network-concurrency`, `fetch-retries`, …) is set for mirrors that
  rate‑limit aggressive parallelism. Leave it unless you know why you are changing it.

### Adding a dependency

1. Prefer a `workspace:*` package over a new third‑party one.
2. If you must add an external package, pin a real range (`^x.y.z`), not `*`.
3. If install fails the cooldown for a *legitimate* freshly‑published package, that is a
   signal to wait or vendor it — **not** an invitation to disable the policy. Discuss in the PR;
   do not smuggle a `--config.strict-peer-dependencies=false`‑style escape hatch into committed
   scripts.
4. Backend SDKs (`@supabase/*`, `firebase`, `prisma`, `axios`, …) belong **only** in a
   `packages/services/services-*` package. Adding one to an app, `ui`, or `hooks` fails
   `pnpm boundaries`.

---

## 5. Quality gates

`pnpm check` runs the full gauntlet that CI enforces:

```bash
pnpm format:check   # prettier
pnpm boundaries     # dependency-graph + provider-import guard
pnpm i18n           # every t('…') key exists in every locale
pnpm lint           # eslint --max-warnings 0
pnpm typecheck      # strict tsc, no any
pnpm test           # unit + provider contract suites
```

Run `pnpm check` locally before opening a PR. E2E runs separately per app:

```bash
pnpm test:e2e                              # Playwright, per app
pnpm --filter @aikitr/dashboard test:e2e  # realtime branch
E2E_DEGRADED=1 pnpm --filter @aikitr/dashboard test:e2e  # polling fallback branch
```

A provider is not "done" until `runProviderContractTests()` is green for it, and any capability
you decline must still pass its degraded E2E branch.

---

## 6. Pull requests

- **Keep the backend out of app/hook/ui diffs.** If your PR touches a provider SDK import
  outside `packages/services/*`, it will be rejected by the boundary guard — re‑route it through
  the composition root.
- **Describe the provider story.** If the change affects a provider, say which of the four it
  touches and whether `capabilities` changed. A capability flip is a behaviour change for the
  UI.
- **Tests.** New provider behaviour → extend the contract suite. New UI behaviour → a unit or E2E
  test. Pure refactors still need `pnpm check` green.
- **Commits.** Write messages in the imperative ("add realtime capability flag", not "added
  realtime flag"). Keep each commit coherent; squash noise before review if your branch drifted.
- **No forced pushes, no `--no-verify`.** Hooks exist for a reason (the boundary guard among
  them). If a hook blocks you, fix the cause.

---

## 7. Where to put what

| You are adding… | Put it in… |
| --- | --- |
| A domain type | `@aikitr/types` |
| A framework‑free helper | `@aikitr/utils` |
| A new service method shape | `@aikitr/services-core` (interface) |
| A backend implementation | `packages/services/services-<name>` |
| React bindings / hooks | `@aikitr/hooks` (over the contract, never the SDK) |
| A UI component | `@aikitr/ui` |
| App‑specific wiring | `apps/<app>/src/lib/services.ts` (composition root only) |

When in doubt, ask: *"could this file name a backend?"* If yes, it is in the wrong layer.
