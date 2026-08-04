import nextPlugin from '@next/eslint-plugin-next'

import { reactConfig } from './react.mjs'

/**
 * Config for Next.js applications.
 * @type {import('eslint').Linter.Config[]}
 */
export const nextConfig = [
  ...reactConfig,
  // `@next/eslint-plugin-next` v16 ships native flat configs. `core-web-vitals`
  // already bundles the `recommended` rules plus the Core Web Vitals set and
  // self-registers the `@next/next` plugin.
  nextPlugin.configs['core-web-vitals'],
  {
    name: 'aikitr/next/ignores',
    ignores: ['.next/**', 'next-env.d.ts'],
  },
]

export default nextConfig
