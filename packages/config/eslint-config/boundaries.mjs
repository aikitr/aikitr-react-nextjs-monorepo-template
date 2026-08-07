/**
 * Architecture boundary rules (flattened, single-backend edition).
 *
 * The repo talks to exactly one backend: a Spring Cloud gateway, reached
 * through `@aikitr/api-client/spring`. Everything above that subpath speaks
 * the contract surface exported from `@aikitr/api-client` and receives a
 * `ServiceProvider` via `<ServicesProvider>` — it never names a transport, a
 * backend SDK, or the `/spring` subpath.
 *
 * These are the rules that keep that seam honest. If a feature file could
 * `import axios` or reach into `@aikitr/api-client/spring`, the abstraction
 * would rot within a sprint. So we make it a lint error.
 *
 * The companion graph-level guard is `scripts/check-boundaries.mjs`, which
 * enforces the same intent on `package.json` dependencies (ESLint only sees
 * import statements). Keep the two in sync — in particular
 * `businessBoundariesExempt.files` below and `COMPOSITION_ROOT_RE` there.
 */

/**
 * Modules that business code (apps/*, packages/ui, packages/hooks) must never
 * import.
 *
 * Keep these patterns *specific* (exact package names / explicit subpaths).
 * A bare, metacharacter-free pattern such as `spring` is matched by ESLint as
 * a substring, so it would swallow unrelated specifiers and wrongly forbid the
 * composition root from wiring the backend.
 */
export const FORBIDDEN_IN_BUSINESS_CODE = [
  {
    // The one concrete backend implementation. Only the app composition root
    // may name it; everything else consumes the `ServiceProvider` it produces.
    group: ['@aikitr/api-client/spring', '@aikitr/api-client/spring/*'],
    message:
      'Never import the Spring adapter from feature code. Only the app composition root ' +
      '(src/lib/services.ts) may wire it — everything else receives a ServiceProvider ' +
      'through <ServicesProvider> and imports contracts from @aikitr/api-client. ' +
      '(Adapter Pattern — see docs/ARCHITECTURE.md)',
  },
  {
    group: ['axios', 'axios/*', 'ofetch', 'got', 'superagent', 'node-fetch'],
    message:
      'Business code must not call HTTP libraries directly. Use `services.*` from ' +
      '`useServices()`; transport lives in @aikitr/api-client.',
  },
  {
    group: ['@apollo/client', 'graphql', 'graphql-request', 'urql'],
    message:
      'Business code must not talk GraphQL directly. Add the call to a service contract in ' +
      '`@aikitr/api-client/src/contracts` and implement it under `src/spring`.',
  },
  {
    group: ['@prisma/client', 'prisma', 'drizzle-orm', 'pg', 'mysql2'],
    message:
      'Database drivers must never reach the frontend. The Spring gateway owns persistence; ' +
      'call it through `services.*`.',
  },
  {
    // There is one backend by design. Introducing a second BaaS SDK in feature
    // code silently re-creates the multi-backend coupling this layout removed.
    group: [
      '@supabase/supabase-js',
      '@supabase/*',
      'firebase',
      'firebase/*',
      'firebase-admin',
      'firebase-admin/*',
    ],
    message:
      'This template targets a single Spring Cloud backend. Do not import a third-party BaaS ' +
      'SDK — add the capability to the service contracts and implement it in the Spring adapter.',
  },
]

/**
 * Rules applied to app + UI feature code.
 *
 * The composition root (`src/lib/services.ts` and friends) is the single place
 * allowed to name the concrete adapter, so it is exempted by
 * `businessBoundariesExempt` below, which must come *after* this config in the
 * array so its `off` wins.
 *
 * @type {import('eslint').Linter.Config}
 */
export const businessBoundaries = {
  name: 'aikitr/boundaries/business',
  files: ['**/*.ts', '**/*.tsx'],
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: FORBIDDEN_IN_BUSINESS_CODE,
      },
    ],
  },
}

/**
 * The composition root (`src/lib/services.ts` and friends) is the *only* place
 * allowed to name the concrete adapter, so the `no-restricted-imports` rule
 * above is switched off for exactly those files.
 *
 * Why a separate config instead of a negated glob inside
 * `businessBoundaries.files`: flat-config glob negation proved unreliable for
 * the monorepo's nested app directories — a bare `!services.ts` only matches a
 * root-level file, and a `!**\/`-style negation was also not consistently
 * honoured, so the composition root kept getting flagged (contradicting the
 * rule's own message). An explicit positive `files` glob that targets the known
 * composition-root location is the reliable alternative. It must come *after*
 * `businessBoundaries` in the array so its `off` wins.
 *
 * @type {import('eslint').Linter.Config}
 */
export const businessBoundariesExempt = {
  name: 'aikitr/boundaries/business-exempt',
  files: ['src/**/services.ts', 'src/**/services.tsx', 'src/**/services.config.ts'],
  rules: {
    'no-restricted-imports': 'off',
  },
}

/**
 * Plain-TypeScript library packages (`@aikitr/types`, `utils`, `errors`,
 * `api-client`) must stay framework-agnostic: they are consumed by Next.js
 * server components, route handlers and plain Node scripts alike, so a stray
 * `next/headers` or a React component import would make them unusable in half
 * of those contexts — and would invert the layer graph on top of that.
 *
 * `@aikitr/api-client` is the one package allowed to own transport and to know
 * the backend's wire shapes, which is exactly why it must not also know about
 * rendering.
 *
 * @type {import('eslint').Linter.Config}
 */
export const libraryBoundaries = {
  name: 'aikitr/boundaries/library',
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: [
              '@aikitr/ui',
              '@aikitr/ui/*',
              '@aikitr/hooks',
              '@aikitr/hooks/*',
              '@aikitr/auth',
              '@aikitr/auth/*',
              'next',
              'next/*',
            ],
            message:
              'Library packages must stay framework-agnostic: no UI, no hooks, no Next.js. ' +
              'They are plain TypeScript modules that both the browser and the server import.',
          },
        ],
      },
    ],
  },
}

/**
 * Back-compat alias.
 *
 * The old multi-backend layout called this `providerBoundaries` because it
 * guarded `packages/services/services-*`. The packages are gone; the rule (and
 * its intent) is not. Keep the alias so a stale import does not break a
 * downstream config mid-upgrade.
 *
 * @deprecated Use {@link libraryBoundaries}.
 * @type {import('eslint').Linter.Config}
 */
export const providerBoundaries = libraryBoundaries
