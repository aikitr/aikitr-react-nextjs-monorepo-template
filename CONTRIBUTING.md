# Contributing

Thanks for pitching in. This repo is deliberately opinionated — its whole point is that the
backend sits behind a clean `ServiceProvider` interface, and the conventions below keep that
promise machine-checkable. Read [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the _why_ and
[`docs/services-architecture.md`](docs/services-architecture.md) before working in
`packages/api-client`.

---

## 1. Requirements & first run

- **Node** ≥ 20.11
- **pnpm** ≥ 9 (the repo pins **pnpm 11** via `packageManager` in `package.json` — use it)

```bash
pnpm install
pnpm dev          # boots against the Spring Cloud gateway at NEXT_PUBLIC_API_BASE_URL
```

Point `NEXT_PUBLIC_API_BASE_URL` at a running gateway (or a WireMock / MSW stub). There is no
in-memory mock backend.

---

## 2. Repository conventions

- **pnpm workspace + Turborepo.** Packages live in `packages/*`, apps in `apps/*`. Run tasks
  through Turbo: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm dev`. Use
  `pnpm --filter <pkg> <script>` to target one.
- **Strict TypeScript.** `strict` and `exactOptionalPropertyTypes` are on. No `any` in
  business code — the typecheck will fail. Prefer `unknown` + narrowing.
- **The boundary is law, not advice.** Application code (`apps/*`, `packages/ui`,
  `packages/hooks`) must never import a transport or `@aikitr/api-client/spring`. Exactly one
  file per app may: its composition root (`src/lib/services.ts`). Two guards enforce this
  (ESLint + `scripts/check-boundaries.mjs`) and they run in CI.
- **Capability, not name.** Branch on `services.capabilities.*` / `useCapabilities()`, never on
  `services.name === 'spring'`.
- **Closed error vocabulary.** Translate gateway failures to `ServiceError` codes
  (`@aikitr/errors`, re-exported from `@aikitr/api-client`). UI branches on `error.code`.
- **Domain types above the adapter.** Everything above `@aikitr/api-client/spring` speaks
  `@aikitr/types` shapes. A `UserDTO` (or any wire shape) leaking out of `src/spring/` is a bug
  — add the mapping to `dto.ts` instead.
- **Formatting is automated.** Prettier + ESLint with `--max-warnings 0`. Run `pnpm format` and
  `pnpm lint:fix` before pushing.

---

## 3. The golden rule: one file names the backend

If you add or change how an app reaches the backend, do it **only** in that app's
`src/lib/services.ts`.

```ts
// the single allowed adapter import in the entire app
import { createSpringServices, getBrowserServices } from '@aikitr/api-client/spring'
```

Everything else receives a `ServiceProvider` through `<ServicesProvider>` and cannot tell what
is behind it. If you find yourself importing `@aikitr/api-client/spring` outside
`apps/*/src/lib/services.ts`, stop — you have crossed the boundary. Import
`@aikitr/api-client` (the contract) or call `useServices()` instead.

---

## 4. Dependencies

The `.npmrc` encodes a deliberate supply-chain posture. Do not "fix" it to make an install
faster.

- **`resolution-mode=lowest-direct`.** Every `^x.y.z` resolves to _exactly what the manifest
  declares_, not the newest published version. Upgrades are an explicit `pnpm update`, reviewed
  in a diff — not a side effect of when someone ran install.
- **pnpm 11 `minimumReleaseAge` cooldown.** A package published in the last 24 hours is refused
  by default. That is intentional.
- **Network tuning** (`network-concurrency`, `fetch-retries`, …) is set for mirrors that
  rate-limit aggressive parallelism. Leave it unless you know why you are changing it.

### Adding a dependency

1. Prefer a `workspace:*` package over a new third-party one.
2. If you must add an external package, pin a real range (`^x.y.z`), not `*`.
3. If install fails the cooldown for a _legitimate_ freshly-published package, that is a
   signal to wait or vendor it — **not** an invitation to disable the policy.
4. HTTP clients and backend SDKs (`axios`, `ofetch`, `got`, …) belong **only** in
   `packages/api-client`. Adding one to an app, `ui`, or `hooks` fails `pnpm boundaries`.

---

## 5. Quality gates

`pnpm check` runs the full gauntlet that CI enforces:

```bash
pnpm format:check   # prettier
pnpm boundaries     # dependency-graph + adapter-import guard
pnpm i18n           # every t('…') key exists in every locale
pnpm lint           # eslint --max-warnings 0
pnpm typecheck      # strict tsc, no any
pnpm test           # unit + provider contract suites
```

Run `pnpm check` locally before opening a PR. E2E runs separately per app:

```bash
pnpm test:e2e                              # Playwright, per app
```

A backend behaviour is not "done" until `runProviderContractTests()` is green for it.

---

## 6. Pull requests

- **Keep the backend out of app/hook/ui diffs.** If your PR adds an
  `@aikitr/api-client/spring` import outside a composition root, the boundary guard will reject
  it — re-route it through the contract.
- **Describe the capability story.** If the change affects the adapter, say which
  `capabilities` changed. A capability flip is a behaviour change for the UI.
- **Tests.** New backend behaviour → extend the contract suite. New UI behaviour → a unit or E2E
  test. Pure refactors still need `pnpm check` green.
- **Commits.** Write messages in the imperative ("add realtime capability flag", not "added
  realtime flag"). Keep each commit coherent; squash noise before review if your branch drifted.
- **No forced pushes, no `--no-verify`.** Hooks exist for a reason (the boundary guard among
  them). If a hook blocks you, fix the cause.

---

## 7. Where to put what

| You are adding…            | Put it in…                                               |
| -------------------------- | -------------------------------------------------------- |
| A domain type              | `@aikitr/types`                                          |
| A framework-free helper    | `@aikitr/utils`                                          |
| A new error code           | `@aikitr/errors` (and its mapping in `spring/errors.ts`) |
| A new service method shape | `packages/api-client/src/contracts` (interface)          |
| A backend implementation   | `packages/api-client/src/spring`                         |
| React bindings / hooks     | `@aikitr/hooks` (over the contract, never the transport) |
| A UI component             | `@aikitr/ui`                                             |
| App-specific wiring        | `apps/<app>/src/lib/services.ts` (composition root only) |

When in doubt, ask: _"could this file name a backend?"_ If yes, it is in the wrong layer.
