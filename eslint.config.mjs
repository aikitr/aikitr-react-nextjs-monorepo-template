import { baseConfig } from '@aikitr/eslint-config/base'

/**
 * Root ESLint flat config.
 *
 * Each workspace package owns its own `eslint.config.mjs`; this root config only
 * lints repo-level scripts and config files.
 */
export default [
  ...baseConfig,
  {
    ignores: ['apps/**', 'packages/**'],
  },
]
