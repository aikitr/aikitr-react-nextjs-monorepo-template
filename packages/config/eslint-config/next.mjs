import nextPlugin from '@next/eslint-plugin-next'

import { reactConfig } from './react.mjs'

/**
 * Config for Next.js applications.
 * @type {import('eslint').Linter.Config[]}
 */
export const nextConfig = [
  ...reactConfig,
  {
    name: 'aikitr/next',
    plugins: { '@next/next': nextPlugin },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs['core-web-vitals'].rules,
    },
  },
  {
    name: 'aikitr/next/ignores',
    ignores: ['.next/**', 'next-env.d.ts'],
  },
]

export default nextConfig
