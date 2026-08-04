'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export interface CopyToClipboard {
  copy: (text: string) => Promise<boolean>
  isCopied: boolean
}

export function useCopyToClipboard(resetAfterMs = 2000): CopyToClipboard {
  const [isCopied, setIsCopied] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  useEffect(() => () => clearTimeout(timerRef.current), [])

  const copy = useCallback(
    async (text: string) => {
      try {
        await navigator.clipboard.writeText(text)
        setIsCopied(true)
        clearTimeout(timerRef.current)
        timerRef.current = setTimeout(() => setIsCopied(false), resetAfterMs)
        return true
      } catch {
        setIsCopied(false)
        return false
      }
    },
    [resetAfterMs]
  )

  return { copy, isCopied }
}
