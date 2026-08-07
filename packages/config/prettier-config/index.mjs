import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// `tailwindStylesheet` is resolved by prettier-plugin-tailwindcss against the
// *working directory* of the prettier process, not against this file. A
// relative literal therefore breaks the moment someone runs `prettier` from a
// workspace subdirectory instead of the repo root — and silently points
// outside the repo when it does. Anchor it to this module instead, so the
// path is correct regardless of where prettier is invoked from.
const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

/** @type {import("prettier").Config} */
const config = {
  semi: false,
  singleQuote: true,
  trailingComma: 'es5',
  printWidth: 100,
  tabWidth: 2,
  useTabs: false,
  arrowParens: 'always',
  bracketSpacing: true,
  endOfLine: 'lf',
  plugins: ['prettier-plugin-tailwindcss'],
  tailwindStylesheet: resolve(REPO_ROOT, 'packages/ui/src/styles.css'),
  tailwindFunctions: ['cn', 'cva', 'clsx'],
  overrides: [
    {
      files: ['*.json', '*.jsonc'],
      options: { trailingComma: 'none' },
    },
    {
      files: ['*.md', '*.mdx'],
      options: { proseWrap: 'preserve' },
    },
  ],
}

export default config
