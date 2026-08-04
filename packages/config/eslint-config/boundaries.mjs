/**
 * Architecture boundary rules.
 *
 * These are the rules that keep the Adapter Pattern honest. If business code
 * could `import { supabase } from '@supabase/supabase-js'`, the whole
 * abstraction would rot within a sprint. So we make it a lint error.
 */

/**
 * Backend SDKs and transport libraries that business code must never import.
 *
 * Keep these patterns *specific* (exact package names / explicit subpaths).
 * A bare, metacharacter-free pattern such as `supabase` is matched by
 * ESLint as a substring, so it would also swallow the provider subpath
 * `@aikitr/services/supabase` and wrongly forbid the composition root from
 * wiring a backend. We therefore forbid `@supabase/supabase-js` (the raw SDK)
 * but never a bare `supabase`, and rely on the explicit `@aikitr/services/*`
 * group below (plus the composition-root exemption in `businessBoundaries`)
 * to govern provider wiring.
 */
export const FORBIDDEN_IN_BUSINESS_CODE = [
  {
    group: ['@supabase/supabase-js'],
    message:
      'Business code must not import Supabase directly. Use `services.*` from @aikitr/services instead. (Adapter Pattern — see ARCHITECTURE.md)',
  },
  {
    group: ['firebase/*', 'firebase-admin', 'firebase-admin/*'],
    message:
      'Business code must not import Firebase directly. Use `services.*` from @aikitr/services instead.',
  },
  {
    group: ['axios', 'axios/*', 'ofetch', 'got', 'superagent', 'node-fetch'],
    message:
      'Business code must not call HTTP libraries directly. Use `services.*`; transport lives in @aikitr/api-client.',
  },
  {
    group: ['@apollo/client', 'graphql', 'graphql-request', 'urql'],
    message: 'Business code must not talk GraphQL directly. Add a provider under packages/services/*.',
  },
  {
    group: ['@prisma/client', 'prisma', 'drizzle-orm', 'pg', 'mysql2'],
    message: 'Database drivers must never reach the frontend. Use `services.*`.',
  },
  {
    // Both spellings must be blocked: the provider package itself, and the
    // factory's per-provider subpath (`@aikitr/services/supabase`), which is
    // the ergonomic way to opt into one backend — and therefore just as
    // effective a way to leak backend knowledge into a feature file.
    group: [
      '@aikitr/services-supabase',
      '@aikitr/services-selfhosted',
      '@aikitr/services-firebase',
      '@aikitr/services-mock',
      '@aikitr/services/supabase',
      '@aikitr/services/selfhosted',
      '@aikitr/services/firebase',
      '@aikitr/services/mock',
      '@aikitr/services/auto',
    ],
    message:
      'Never import a concrete provider from feature code. Only the app composition root (src/lib/services.ts) may wire providers.',
  },
]

/**
 * Rules applied to app + UI feature code.
 *
 * The composition root (`src/lib/services.ts` and friends) is the single place
 * allowed to name concrete providers, so it is excluded from these rules via
 * the negated `files` globs below. This is deliberately expressed as a
 * negation rather than as a separate config with positive `files`, because a
 * separate config's `files` globs proved unreliable to match across the
 * monorepo's nested app directories.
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
 * allowed to name concrete providers, so the `no-restricted-imports` rule above
 * is switched off for exactly those files.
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
 * Provider packages are the *only* place a backend SDK may appear.
 * @type {import('eslint').Linter.Config}
 */
export const providerBoundaries = {
  name: 'aikitr/boundaries/provider',
  rules: {
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          {
            group: ['@aikitr/ui', '@aikitr/ui/*', '@aikitr/hooks', 'next', 'next/*'],
            message:
              'Provider packages must stay framework-agnostic: no UI, no Next.js. They are plain TypeScript adapters.',
          },
        ],
      },
    ],
  },
}
