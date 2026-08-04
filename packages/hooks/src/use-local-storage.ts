'use client'

import { useCallback, useEffect, useState } from 'react'

/**
 * Persisted state that stays in sync across tabs.
 * Reads lazily so SSR renders the fallback and hydration stays stable.
 */
export function useLocalStorage<T>(
  key: string,
  initialValue: T
): [T, (value: T | ((previous: T) => T)) => void, () => void] {
  const [stored, setStored] = useState<T>(initialValue)

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key)
      if (raw !== null) setStored(JSON.parse(raw) as T)
    } catch {
      // Corrupted entry or storage disabled — keep the initial value.
    }
  }, [key])

  const setValue = useCallback(
    (value: T | ((previous: T) => T)) => {
      setStored((previous) => {
        const next = value instanceof Function ? value(previous) : value
        try {
          window.localStorage.setItem(key, JSON.stringify(next))
        } catch {
          // Quota exceeded or private mode — state still updates in memory.
        }
        return next
      })
    },
    [key]
  )

  const remove = useCallback(() => {
    try {
      window.localStorage.removeItem(key)
    } catch {
      // ignore
    }
    setStored(initialValue)
  }, [key, initialValue])

  useEffect(() => {
    const onStorage = (event: StorageEvent): void => {
      if (event.key !== key || event.newValue === null) return
      try {
        setStored(JSON.parse(event.newValue) as T)
      } catch {
        // ignore malformed payloads from other tabs
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [key])

  return [stored, setValue, remove]
}
