#!/usr/bin/env node
/**
 * Architecture boundary guard (flattened, single-backend edition).
 *
 * The monorepo has exactly one backend: Spring Cloud, reached through the
 * `@aikitr/api-client/spring` subpath. Business code (apps/*, packages/ui,
 * packages/hooks) must never name that subpath — only the app composition root
 * (`src/lib/services.ts`) may wire it. ESLint enforces this at the source
 * level; this script enforces it at the *dependency graph* level, so nobody
 * can sneak a backend SDK into an app's package.json and bypass the adapter
 * layer.
 *
 * Compared with the old multi-backend version this drops the `aikitr.serviceProviders`
 * declaration (there is only one backend, so nothing to choose) and the
 * `services-core` / `services-selfhosted` / `services` layers — `@aikitr/api-client`
 * is the sole transport-allowed package, and its `/spring` subpath is the only
 * place a concrete provider may be named.
 *
 * Run: pnpm boundaries
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join, resolve, relative } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')

/** Packages that are allowed to talk to a concrete backend SDK. */
const PROVIDER_PACKAGES = ['@aikitr/api-client']

/** Backend SDKs / transport libraries that business code must not depend on. */
const FORBIDDEN_DEPENDENCIES = [
  'axios',
  'ofetch',
  'graphql',
  '@apollo/client',
  'prisma',
  '@prisma/client',
  'drizzle-orm',
]

/**
 * Layer rules: a package may only depend on packages from lower layers.
 * Derived from the real dependency graph (no false positives):
 *   types(0) ← utils(1), errors(1) ← api-client(2) ← auth(3), ui(3) ← hooks(4)
 * Apps are intentionally absent — they depend on every package and are gated
 * by the composition-root rule below instead of the layer rule.
 */
const LAYERS = {
  '@aikitr/types': 0,
  '@aikitr/utils': 1,
  '@aikitr/errors': 1,
  '@aikitr/api-client': 2,
  '@aikitr/auth': 3,
  '@aikitr/ui': 3,
  '@aikitr/hooks': 4,
}

/** The single concrete provider subpath. */
const PROVIDER_IMPORT_RE = /^@aikitr\/api-client\/spring$/

/** Files allowed to name a provider. Mirrors the ESLint `businessBoundariesExempt`. */
const COMPOSITION_ROOT_RE = /\/src\/(lib\/services\.tsx?|services\.config\.ts)$/

/** `import ... from 'x'`, `export ... from 'x'`, and `import('x')`. */
const IMPORT_SPECIFIER_RE =
  /(?:from\s*|import\s*\(\s*)['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\)/g

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'])

function collectSourceFiles(dir, acc = []) {
  if (!existsSync(dir)) return acc
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules') continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) {
      collectSourceFiles(full, acc)
      continue
    }
    const dot = entry.lastIndexOf('.')
    if (dot !== -1 && SOURCE_EXTENSIONS.has(entry.slice(dot))) acc.push(full)
  }
  return acc
}

const errors = []
const checked = []

function collectPackageJsonFiles(dir, acc = []) {
  if (!existsSync(dir)) return acc
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry.startsWith('.')) continue
    const full = join(dir, entry)
    if (!statSync(full).isDirectory()) continue
    const pkgPath = join(full, 'package.json')
    if (existsSync(pkgPath)) acc.push(pkgPath)
    else collectPackageJsonFiles(full, acc)
  }
  return acc
}

const pkgFiles = [
  ...collectPackageJsonFiles(join(ROOT, 'apps')),
  ...collectPackageJsonFiles(join(ROOT, 'packages')),
]

for (const pkgPath of pkgFiles) {
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
  const name = pkg.name
  const rel = relative(ROOT, pkgPath).replaceAll('\\', '/')
  const deps = { ...pkg.dependencies, ...pkg.peerDependencies }
  checked.push(name)

  // Rule 1 - no backend SDK outside the provider layer.
  if (!PROVIDER_PACKAGES.includes(name)) {
    for (const forbidden of FORBIDDEN_DEPENDENCIES) {
      if (deps[forbidden]) {
        errors.push(
          `${rel}: "${name}" must not depend on "${forbidden}". ` +
            `Backend SDKs belong to the provider package (@aikitr/api-client/spring).`
        )
      }
    }
  }

  // Rule 2 - apps may only reach the concrete provider subpath from their
  // composition root. There is exactly one backend (Spring Cloud), so no
  // `serviceProviders` declaration is needed.
  const isApp = rel.startsWith('apps/')
  if (isApp) {
    // 2a - package.json level: an app depends on `@aikitr/api-client` (the
    // contract surface) but must never list the `/spring` subpath directly.
    // The subpath is only ever imported inside src/lib/services.ts.
    for (const dep of Object.keys(deps)) {
      if (PROVIDER_IMPORT_RE.test(dep)) {
        errors.push(
          `${rel}: app depends on "${dep}" directly in package.json. ` +
            `Wire the provider inside src/lib/services.ts; only the composition ` +
            `root may name the /spring subpath.`
        )
      }
    }

    // 2b - source level. package.json alone cannot catch
    // `import { createServices } from '@aikitr/api-client/spring'`, because a
    // feature file could import the subpath too. So read the files.
    const appDir = join(pkgPath, '..')
    for (const file of collectSourceFiles(join(appDir, 'src'))) {
      const fileRel = relative(ROOT, file).replaceAll('\\', '/')
      const source = readFileSync(file, 'utf8')
      for (const match of source.matchAll(IMPORT_SPECIFIER_RE)) {
        const specifier = match[1] ?? match[2]
        if (!specifier || !PROVIDER_IMPORT_RE.test(specifier)) continue

        if (!COMPOSITION_ROOT_RE.test(fileRel)) {
          errors.push(
            `${fileRel}: imports "${specifier}" outside the composition root. ` +
              `Only src/lib/services.ts may name the concrete provider — everything else ` +
              `receives a ServiceProvider through <ServicesProvider>.`
          )
        }
      }
    }
  }

  // Rule 3 - layer direction: never depend upwards.
  const ownLayer = LAYERS[name]
  if (ownLayer !== undefined) {
    for (const dep of Object.keys(deps)) {
      const depLayer = LAYERS[dep]
      if (depLayer !== undefined && depLayer >= ownLayer) {
        errors.push(
          `${rel}: "${name}" (layer ${ownLayer}) must not depend on ` +
            `"${dep}" (layer ${depLayer}). Dependencies may only point downwards.`
        )
      }
    }
  }
}

if (errors.length > 0) {
  console.error('\n✖ Architecture boundary violations:\n')
  for (const error of errors) console.error(`  - ${error}`)
  console.error(`\n${errors.length} violation(s) found.\n`)
  process.exit(1)
}

console.log(`✔ Architecture boundaries OK (${checked.length} packages checked).`)
