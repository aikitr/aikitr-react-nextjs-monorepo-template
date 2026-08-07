#!/usr/bin/env node
/**
 * Message-catalogue guard.
 *
 * `next-intl` resolves keys at runtime: a missing one surfaces as a thrown
 * error in the browser, in one locale, on one route, usually after ship. That
 * is far too late for something a script can prove in 200ms.
 *
 * This checks three things per app:
 *
 *  1. **Coverage** — every `t('…')` used in source exists in every locale file.
 *  2. **Parity**   — all locales carry the same key set (no half-translated
 *     catalogue silently falling back to the default locale).
 *  3. **Drift**    — keys in the catalogue nobody references any more.
 *
 * Only (1) and (2) fail the build. (3) is advisory, because dynamic keys —
 * `t(`level.${notification.level}`)` — are legitimate and unresolvable
 * statically. Those call sites are reported so the reviewer can eyeball them
 * rather than being punished for using the feature.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..')
const APPS_DIR = join(ROOT, 'apps')

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx'])
const IGNORED_DIRS = new Set(['node_modules', '.next', 'dist', '.turbo', 'e2e'])

/**
 * `const t = useTranslations('ns')` / `const t = await getTranslations('ns')`.
 *
 * The namespace argument is optional: `useTranslations()` binds the *root* of
 * the catalogue, and components that do so write fully-qualified keys like
 * `t('shell.signIn')`. Treating that form as unparseable made the scanner skip
 * the file wholesale and then report every one of its keys as unreferenced.
 */
const HOOK_RE =
  /(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*(?:(['"])([^'"]*)\2\s*)?\)/g

function walk(dir, out = []) {
  let entries
  try {
    entries = readdirSync(dir)
  } catch {
    return out
  }
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry)) continue
    const full = join(dir, entry)
    const stats = statSync(full)
    if (stats.isDirectory()) walk(full, out)
    else if (SOURCE_EXTENSIONS.has(entry.slice(entry.lastIndexOf('.')))) out.push(full)
  }
  return out
}

/**
 * Blank out comments before the key regexes run.
 *
 * Without this the scanner reads documentation as code: a docblock explaining
 * that "`t('status.<unknown>')` used to throw" registers `status.<unknown>` as
 * a required key, and the guard fails the build over prose.
 *
 * Comments are replaced with spaces rather than removed so that every offset —
 * and therefore every line number we might report — stays put. Strings and
 * template literals are copied verbatim, since a `//` inside them is data, not
 * a comment. Regex literals are tracked too, otherwise a pattern such as
 * `/['"]/` would open a phantom string and swallow the rest of the file.
 *
 * @param {string} source
 * @returns {string}
 */
function stripComments(source) {
  /** Chars after which a `/` begins a regex literal rather than a division. */
  const REGEX_ALLOWED_BEFORE = new Set('(,=:[!&|?{};+-*%~^<>\n\r\t ')
  const KEYWORDS_BEFORE_REGEX =
    /\b(?:return|typeof|instanceof|in|of|new|delete|void|case|do|else|yield|await)$/

  let out = ''
  let i = 0

  const startsRegex = () => {
    const before = out.replace(/\s+$/, '')
    if (before === '') return true
    const last = before[before.length - 1]
    if (REGEX_ALLOWED_BEFORE.has(last)) return true
    return KEYWORDS_BEFORE_REGEX.test(before)
  }

  while (i < source.length) {
    const ch = source[i]
    const next = source[i + 1]

    if (ch === '/' && next === '/') {
      while (i < source.length && source[i] !== '\n') {
        out += ' '
        i += 1
      }
      continue
    }

    if (ch === '/' && next === '*') {
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) {
        // Keep newlines so line-based tooling downstream still lines up.
        out += source[i] === '\n' ? '\n' : ' '
        i += 1
      }
      out += '  '
      i += 2
      continue
    }

    if (ch === "'" || ch === '"' || ch === '`') {
      out += ch
      i += 1
      while (i < source.length) {
        const c = source[i]
        out += c
        i += 1
        if (c === '\\') {
          if (i < source.length) {
            out += source[i]
            i += 1
          }
          continue
        }
        if (c === ch) break
      }
      continue
    }

    if (ch === '/' && startsRegex()) {
      out += ch
      i += 1
      let inClass = false
      while (i < source.length) {
        const c = source[i]
        out += c
        i += 1
        if (c === '\\') {
          if (i < source.length) {
            out += source[i]
            i += 1
          }
          continue
        }
        if (c === '[') inClass = true
        else if (c === ']') inClass = false
        else if (c === '/' && !inClass) break
        else if (c === '\n') break // unterminated — bail rather than eat the file
      }
      continue
    }

    out += ch
    i += 1
  }

  return out
}

/** Flatten a catalogue into dot-paths pointing at leaf strings. */
function flatten(value, prefix = '', out = new Set()) {
  for (const [key, child] of Object.entries(value)) {
    const path = prefix ? `${prefix}.${key}` : key
    if (child !== null && typeof child === 'object' && !Array.isArray(child))
      flatten(child, path, out)
    else out.add(path)
  }
  return out
}

function collectUsage(files) {
  /** @type {Set<string>} */
  const used = new Set()
  /** @type {{ file: string; namespace: string; snippet: string }[]} */
  const dynamic = []

  for (const file of files) {
    const source = stripComments(readFileSync(file, 'utf8'))

    /** @type {Map<string, string>} */
    const scopes = new Map()
    // `match[3]` is undefined for the root-namespace form; '' is the prefix.
    for (const match of source.matchAll(HOOK_RE)) scopes.set(match[1], match[3] ?? '')
    if (scopes.size === 0) continue

    for (const [variable, namespace] of scopes) {
      const prefix = namespace ? `${namespace}.` : ''

      // t('key') and t.rich('key') — the statically resolvable shape.
      const staticRe = new RegExp(
        `\\b${variable}(?:\\.rich|\\.markup|\\.raw)?\\(\\s*(['"])([^'"]+)\\1`,
        'g'
      )
      for (const match of source.matchAll(staticRe)) used.add(prefix + match[2])

      // t(cond ? 'yes' : 'no') — both arms are static, so both are required.
      // Deliberately narrow: a general "collect every literal in the argument
      // list" sweep would also harvest interpolation values out of
      // `t('greeting', { name: 'Bob' })` and fail the build on a missing `Bob`.
      const ternaryRe = new RegExp(
        `\\b${variable}(?:\\.rich|\\.markup|\\.raw)?\\(\\s*[^,()'"\`]*?\\?\\s*(['"])([^'"]+)\\1\\s*:\\s*(['"])([^'"]+)\\3\\s*\\)`,
        'g'
      )
      for (const match of source.matchAll(ternaryRe)) {
        used.add(prefix + match[2])
        used.add(prefix + match[4])
      }

      // t(`literal.${expr}`) — record the resolvable prefix so drift detection
      // does not flag the whole family, and surface it for human review.
      const templateRe = new RegExp(
        `\\b${variable}(?:\\.rich|\\.markup|\\.raw)?\\(\\s*\`([^\`]*)\``,
        'g'
      )
      for (const match of source.matchAll(templateRe)) {
        dynamic.push({
          file: relative(ROOT, file),
          namespace,
          snippet: `${variable}(\`${match[1]}\`)`,
        })
        // An empty literal prefix (`${key}.label`) means the whole namespace is
        // reachable, so mark it wholesale rather than nothing at all.
        used.add(`__dynamic__${prefix}${match[1].split('${')[0]}`)
      }

      // t(key) — a bare identifier. Nothing is statically resolvable, so the
      // entire namespace has to be treated as reachable. Without this the
      // guard would cry wolf on every capability label.
      const identifierRe = new RegExp(
        `\\b${variable}(?:\\.rich|\\.markup|\\.raw)?\\(\\s*([A-Za-z_$][\\w$.]*)\\s*[,)]`,
        'g'
      )
      for (const match of source.matchAll(identifierRe)) {
        dynamic.push({
          file: relative(ROOT, file),
          namespace,
          snippet: `${variable}(${match[1]})`,
        })
        used.add(`__dynamic__${prefix}`)
      }
    }
  }

  return { used, dynamic }
}

function checkApp(appDir) {
  const appName = relative(APPS_DIR, appDir)
  const messagesDir = join(appDir, 'messages')

  let localeFiles
  try {
    localeFiles = readdirSync(messagesDir).filter((file) => file.endsWith('.json'))
  } catch {
    return { appName, skipped: true, errors: [], warnings: [] }
  }
  if (localeFiles.length === 0) return { appName, skipped: true, errors: [], warnings: [] }

  const catalogues = new Map()
  for (const file of localeFiles) {
    const locale = file.replace(/\.json$/, '')
    const raw = readFileSync(join(messagesDir, file), 'utf8')
    try {
      catalogues.set(locale, flatten(JSON.parse(raw)))
    } catch (error) {
      return {
        appName,
        skipped: false,
        errors: [`messages/${file} is not valid JSON: ${error.message}`],
        warnings: [],
      }
    }
  }

  const { used, dynamic } = collectUsage(walk(join(appDir, 'src')))
  const staticKeys = [...used].filter((key) => !key.startsWith('__dynamic__'))
  const dynamicPrefixes = [...used]
    .filter((key) => key.startsWith('__dynamic__'))
    .map((key) => key.slice('__dynamic__'.length))

  const errors = []
  const warnings = []

  // 1. Coverage.
  for (const [locale, keys] of catalogues) {
    const missing = staticKeys.filter((key) => !keys.has(key)).sort()
    if (missing.length > 0) {
      errors.push(
        `${locale}: ${missing.length} key(s) used in source but absent from the catalogue`
      )
      for (const key of missing) errors.push(`    · ${key}`)
    }
  }

  // 2. Parity across locales.
  const locales = [...catalogues.keys()]
  if (locales.length > 1) {
    const [reference, ...rest] = locales
    const referenceKeys = catalogues.get(reference)
    for (const locale of rest) {
      const keys = catalogues.get(locale)
      const missing = [...referenceKeys].filter((key) => !keys.has(key)).sort()
      const extra = [...keys].filter((key) => !referenceKeys.has(key)).sort()
      if (missing.length > 0) {
        errors.push(`${locale}: missing ${missing.length} key(s) present in ${reference}`)
        for (const key of missing) errors.push(`    · ${key}`)
      }
      if (extra.length > 0) {
        errors.push(`${locale}: has ${extra.length} key(s) absent from ${reference}`)
        for (const key of extra) errors.push(`    · ${key}`)
      }
    }
  }

  // 3. Drift (advisory).
  const referenceKeys = catalogues.get(locales[0])
  const unused = [...referenceKeys]
    .filter((key) => !staticKeys.includes(key))
    .filter((key) => !dynamicPrefixes.some((prefix) => key.startsWith(prefix)))
    .sort()
  if (unused.length > 0) {
    warnings.push(
      `${unused.length} catalogue key(s) with no static reference: ${unused.join(', ')}`
    )
  }

  return { appName, skipped: false, errors, warnings, dynamic, localeCount: locales.length }
}

let appDirs = []
try {
  appDirs = readdirSync(APPS_DIR)
    .map((entry) => join(APPS_DIR, entry))
    .filter((dir) => statSync(dir).isDirectory())
} catch {
  console.error('✖ No apps/ directory found.')
  process.exit(1)
}

let failed = false
let checked = 0

for (const appDir of appDirs) {
  const result = checkApp(appDir)
  if (result.skipped) continue
  checked += 1

  if (result.errors.length > 0) {
    failed = true
    console.error(`\n✖ ${result.appName}`)
    for (const line of result.errors) console.error(`  ${line}`)
  }
  if (result.warnings.length > 0) {
    console.warn(`\n⚠ ${result.appName}`)
    for (const line of result.warnings) console.warn(`  ${line}`)
  }
  if (result.dynamic?.length) {
    console.log(`\nℹ ${result.appName}: ${result.dynamic.length} dynamic key call site(s)`)
    for (const entry of result.dynamic) console.log(`    · ${entry.file} — ${entry.snippet}`)
  }
}

if (failed) {
  console.error('\n✖ Message catalogue check failed.')
  process.exit(1)
}

console.log(`\n✔ Message catalogues OK (${checked} app(s) checked)`)
