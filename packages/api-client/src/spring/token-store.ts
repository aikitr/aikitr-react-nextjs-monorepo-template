import type { AuthTokens } from '@aikitr/types'

/**
 * Where the session lives between page loads.
 *
 * Split out as an interface because the right answer differs per surface:
 * a Next.js server component has no `localStorage`, a mobile shell wants
 * secure storage, and a security-conscious deployment wants HTTP-only cookies
 * and therefore an in-memory store on the client.
 */
export interface TokenStore {
  get: () => AuthTokens | null
  set: (tokens: AuthTokens | null) => void
  /** Notified on every change, so the auth context can react to another tab. */
  subscribe?: (listener: (tokens: AuthTokens | null) => void) => () => void
}

export function createMemoryTokenStore(initial: AuthTokens | null = null): TokenStore {
  let tokens = initial
  const listeners = new Set<(value: AuthTokens | null) => void>()

  return {
    get: () => tokens,
    set: (value) => {
      tokens = value
      for (const listener of listeners) listener(value)
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

function isTokens(value: unknown): value is AuthTokens {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { accessToken?: unknown }).accessToken === 'string'
  )
}

/**
 * Browser store backed by `localStorage`, with cross-tab synchronisation.
 *
 * Falls back to memory when `localStorage` is unavailable (SSR, private mode,
 * embedded web views), so the same code path works everywhere.
 */
export function createBrowserTokenStore(storageKey = 'aikitr.session'): TokenStore {
  if (typeof window === 'undefined' || !('localStorage' in window)) {
    return createMemoryTokenStore()
  }

  const listeners = new Set<(value: AuthTokens | null) => void>()

  const read = (): AuthTokens | null => {
    try {
      const raw = window.localStorage.getItem(storageKey)
      if (!raw) return null
      const parsed: unknown = JSON.parse(raw)
      return isTokens(parsed) ? parsed : null
    } catch {
      return null
    }
  }

  let cached = read()

  window.addEventListener('storage', (event) => {
    if (event.key !== storageKey) return
    cached = read()
    for (const listener of listeners) listener(cached)
  })

  return {
    get: () => cached,
    set: (value) => {
      cached = value
      try {
        if (value) window.localStorage.setItem(storageKey, JSON.stringify(value))
        else window.localStorage.removeItem(storageKey)
      } catch {
        // Quota or private mode — the in-memory cache still works for this tab.
      }
      for (const listener of listeners) listener(value)
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/** True when the access token is expired or expires within `skewMs`. */
export function isExpired(tokens: AuthTokens | null, skewMs = 30_000): boolean {
  if (!tokens) return true
  const expiresAt = Date.parse(tokens.expiresAt)
  if (Number.isNaN(expiresAt)) return false
  return expiresAt - skewMs <= Date.now()
}
