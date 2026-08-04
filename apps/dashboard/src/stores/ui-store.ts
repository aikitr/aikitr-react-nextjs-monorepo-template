'use client'

import * as React from 'react'
import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

/**
 * SSR-safe storage.
 *
 * zustand's `persist` defaults its storage to
 * `createJSONStorage(() => window.localStorage)`. During a Next.js server
 * prerender `window` is undefined, so that factory throws; `createJSONStorage`
 * then returns `undefined` and the `persist` middleware bails out *before*
 * attaching the `api.persist` API. The `useUiStoreHydrated` hook below relies
 * on `useUiStore.persist.hasHydrated()/onFinishHydration()`, which therefore
 * crashed every build with "Cannot read properties of undefined (reading
 * 'hasHydrated')". Returning a noop storage on the server keeps the `.persist`
 * API mounted everywhere while still writing to `localStorage` on the client.
 */
const noopStorage = {
  getItem: () => null,
  setItem: () => undefined,
  removeItem: () => undefined,
}

/**
 * Client state — and *only* client state.
 *
 * ## The rule this file exists to demonstrate
 *
 * TanStack Query owns **server state**: anything that lives in a database,
 * can go stale, and has to be refetched, cached and invalidated.
 *
 * Zustand owns **client state**: things the server neither knows nor cares
 * about — which panel is open, which density the user prefers, whether the
 * notification drawer is showing unread only.
 *
 * Putting server data in Zustand is the single most common way teams end up
 * hand-rolling a cache with no invalidation, no deduplication and no retry.
 * If it came from `services.*`, it belongs in a query.
 *
 * `persist` writes to localStorage, so `skipHydration` is *not* used here:
 * instead the store starts from its defaults on the server and rehydrates on
 * the client. Components that render persisted values must therefore tolerate
 * one frame of defaults — see `useHydratedUiStore` below.
 */
export type Density = 'comfortable' | 'compact'

interface UiState {
  density: Density
  unreadOnly: boolean
  setDensity: (density: Density) => void
  toggleUnreadOnly: () => void
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      density: 'comfortable',
      unreadOnly: false,
      setDensity: (density) => set({ density }),
      toggleUnreadOnly: () => set((state) => ({ unreadOnly: !state.unreadOnly })),
    }),
    {
      name: 'aikitr.dashboard.ui',
      storage: createJSONStorage(() =>
        typeof window !== 'undefined' ? window.localStorage : noopStorage,
      ),
      // Only persist preferences, never anything derived from the backend.
      partialize: (state) => ({ density: state.density, unreadOnly: state.unreadOnly }),
    },
  ),
)

/**
 * Guard against hydration mismatches.
 *
 * The server renders the store's defaults; localStorage may hold something
 * else. Reading the store directly during the first client render therefore
 * risks a mismatch warning — and, worse, a flash of the wrong layout. This
 * returns `false` until rehydration has finished so callers can render the
 * default deliberately.
 */
export function useUiStoreHydrated(): boolean {
  // `hasHydrated()` is a plain getter, not reactive — subscribing to
  // `onFinishHydration` is what actually triggers the re-render once
  // localStorage has been read.
  const [hydrated, setHydrated] = React.useState(() => useUiStore.persist.hasHydrated())

  React.useEffect(() => {
    const unsubscribe = useUiStore.persist.onFinishHydration(() => setHydrated(true))
    // Rehydration may have completed between the initial render and this
    // effect; re-read so we never latch `false` forever.
    setHydrated(useUiStore.persist.hasHydrated())
    return unsubscribe
  }, [])

  return hydrated
}
