export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason instanceof Error ? signal.reason : new Error('Aborted'))
      return
    }
    const timer = setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer)
        reject(signal.reason instanceof Error ? signal.reason : new Error('Aborted'))
      },
      { once: true }
    )
  })
}

export interface RetryOptions {
  retries: number
  /** Base delay in ms; grows exponentially. */
  baseDelayMs?: number
  maxDelayMs?: number
  /** Return false to stop retrying immediately (e.g. 4xx responses). */
  shouldRetry?: (error: unknown, attempt: number) => boolean
  signal?: AbortSignal
  onRetry?: (error: unknown, attempt: number, delayMs: number) => void
}

/** Exponential backoff with full jitter — avoids thundering herds on recovery. */
export async function retry<T>(fn: () => Promise<T>, options: RetryOptions): Promise<T> {
  const { retries, baseDelayMs = 300, maxDelayMs = 8_000, shouldRetry, signal, onRetry } = options

  let lastError: unknown
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await fn()
    } catch (error) {
      lastError = error
      const isLastAttempt = attempt === retries
      if (isLastAttempt || (shouldRetry && !shouldRetry(error, attempt))) {
        throw error
      }
      const exponential = Math.min(baseDelayMs * 2 ** attempt, maxDelayMs)
      const delayMs = Math.round(Math.random() * exponential)
      onRetry?.(error, attempt + 1, delayMs)
      await sleep(delayMs, signal)
    }
  }
  throw lastError
}

/**
 * Collapse concurrent calls into a single in-flight promise.
 * Used for token refresh: ten parallel 401s must trigger exactly one refresh.
 */
export function singleFlight<T>(fn: () => Promise<T>): () => Promise<T> {
  let inFlight: Promise<T> | null = null
  return () => {
    inFlight ??= fn().finally(() => {
      inFlight = null
    })
    return inFlight
  }
}

/** Reject if the promise does not settle within `ms`. */
export async function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  message = `Operation timed out after ${ms}ms`
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), ms)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}
