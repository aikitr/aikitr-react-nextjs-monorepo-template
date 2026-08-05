#!/usr/bin/env node
/**
 * Architecture boundary guard.
 *
 * The whole point of this monorepo is that business code (apps/*, packages/ui,
 * packages/hooks) must never know which backend is behind `services`.
 * ESLint enforces this at the source level; this script enforces it at the
 * *dependency graph* level, so nobody can sneak a backend SDK into an app's
 * package.json and bypass the adapter layer.
 *
 * Run: pnpm boundaries
 */
import { readFileSync, readdirSync, existsSync, statSync } from 'node:fs'
import { join, resolve, relative } from 'node:path'

const ROOT = resolve(import.meta.dirname, '..')

/** Packages that are allowed to talk to a concrete backend SDK. */
const PROVIDER_PACKAGES = [
  '@aikitr/services-supabase',
  '@aikitr/services-selfhosted',
  '@aikitr/services-firebase',
  '@aikitr/services-mock',
  '@aikitr/api-client',
  '@aikitr/database',
]

/** Backend SDKs / transport libraries that business code must not depend on. */
const FORBIDDEN_DEPENDENCIES = [
  '@supabase/supabase-js',
  '@supabase/ssr',
  'firebase',
  'firebase-admin',
  'axios',
  'ofetch',
  'graphql',
  '@apollo/client',
  'prisma',
  '@prisma/client',
  'drizzle-orm',
]

/** Layer rules: a package may only depend on packages from lower layers. */
const LAYERS = {
  '@aikitr/types': 0,
  '@aikitr/utils': 1,
  '@aikitr/services-core': 2,
  '@aikitr/api-client': 2,
  '@aikitr/database': 2,
  '@aikitr/services-supabase': 3,
  '@aikitr/services-selfhosted': 3,
  '@aikitr/services-firebase': 3,
  '@aikitr/services-mock': 3,
  '@aikitr/services': 4,
  '@aikitr/auth': 5,
  '@aikitr/hooks': 5,
  '@aikitr/ui': 6,
}

/**
 * Matches both ways to reach a concrete provider:
 *   @aikitr/services-supabase        (the package)
 *   @aikitr/services/supabase        (the factory's per-provider subpath)
 *   @aikitr/services/auto            (registers all four at once)
 */
const PROVIDER_IMPORT_RE = /^@aikitr\/services[-/](supabase|selfhosted|firebase|mock|auto)$/

/** Files allowed to name a provider. Mirrors `compositionRootException`. */
const COMPOSITION_ROOT_RE = /\/src\/(lib\/services\.tsx?|services\.config\.ts)$/

/** `import ... from 'x'`, `export ... from 'x'`, and `import('x')`. */
const IMPORT_SPECIFIER_RE = /(?:from\s*|import\s*\(\s*)['"]([^'"]+)['"]|require\(\s*['"]([^'"]+)['"]\s*\)/g

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs'])

function providerNameFrom(specifier) {
  return specifier.replace(/^@aikitr\/services[-/]/, '')
}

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
            `Backend SDKs belong to a provider package (packages/services/*).`
        )
      }
    }
  }

  // Rule 2 - apps may only reach a concrete provider from their composition
  // root, and only for providers they declare up front.
  const isApp = rel.startsWith('apps/')
  if (isApp) {
    const declared = pkg.aikitr?.serviceProviders ?? []

    // 2c - exactly one backend per app.
    //
    // Two providers in one app means two user shapes, and the shared layers
    // (`@aikitr/hooks`, `@aikitr/auth`) resolve `AppUser` to exactly one of
    // them. The usual way this creeps in is "just add mock for local dev";
    // point the real adapter at a local stub instead. Unit tests construct
    // `createMockServices()` directly and never go through the registry, so
    // they are unaffected.
    if (declared.length === 0) {
      errors.push(
        `${rel}: app declares no provider. Add exactly one to "aikitr.serviceProviders" ` +
          `and pin it with createServices({ provider: … }) in src/lib/services.ts.`
      )
    } else if (declared.length > 1) {
      errors.push(
        `${rel}: app declares ${declared.length} providers (${declared.join(', ')}). ` +
          `An app pins exactly one backend — a second one makes the user type a union ` +
          `that every read site has to re-narrow. For offline work, point the pinned ` +
          `adapter at a local stub instead of swapping in another provider.`
      )
    }

    // 2a - package.json level.
    for (const dep of Object.keys(deps)) {
      if (PROVIDER_IMPORT_RE.test(dep)) {
        const provider = providerNameFrom(dep)
        if (!declared.includes(provider)) {
          errors.push(
            `${rel}: app depends on "${dep}" but does not declare it in ` +
              `"aikitr.serviceProviders". Providers may only be wired in the app composition root.`
          )
        }
      }
    }

    // 2b - source level. package.json alone cannot catch
    // `import { supabaseProvider } from '@aikitr/services/supabase'`, because
    // that subpath resolves inside @aikitr/services. So read the files.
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
              `Only src/lib/services.ts may name a concrete provider — everything else ` +
              `receives a ServiceProvider through <ServicesProvider>.`
          )
          continue
        }

        const provider = providerNameFrom(specifier)
        if (!declared.includes(provider)) {
          errors.push(
            `${fileRel}: wires the "${provider}" provider, but "${name}" does not list it in ` +
              `"aikitr.serviceProviders". Declare it so the swap is visible in review.`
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
