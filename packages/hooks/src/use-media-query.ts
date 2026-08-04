'use client'

import { useSyncExternalStore } from 'react'

function subscribe(query: string) {
  return (onChange: () => void): (() => void) => {
    const list = window.matchMedia(query)
    list.addEventListener('change', onChange)
    return () => list.removeEventListener('change', onChange)
  }
}

/**
 * SSR-safe media query hook built on `useSyncExternalStore`,
 * so there is no hydration flash and no `useEffect` round-trip.
 */
export function useMediaQuery(query: string, serverFallback = false): boolean {
  return useSyncExternalStore(
    subscribe(query),
    () => window.matchMedia(query).matches,
    () => serverFallback
  )
}

export const useIsMobile = (): boolean => useMediaQuery('(max-width: 767px)')
export const usePrefersDark = (): boolean => useMediaQuery('(prefers-color-scheme: dark)')
export const usePrefersReducedMotion = (): boolean =>
  useMediaQuery('(prefers-reduced-motion: reduce)')
