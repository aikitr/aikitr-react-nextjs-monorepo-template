import type { Paginated, PageInfo } from '@aikitr/types'

/** Remove `undefined` values so they never reach a query string or JSON body. */
export function compact<T extends Record<string, unknown>>(input: T): Partial<T> {
  const output: Partial<T> = {}
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) {
      output[key as keyof T] = value as T[keyof T]
    }
  }
  return output
}

export function pick<T extends object, K extends keyof T>(input: T, keys: readonly K[]): Pick<T, K> {
  const output = {} as Pick<T, K>
  for (const key of keys) {
    if (key in input) output[key] = input[key]
  }
  return output
}

export function omit<T extends object, K extends keyof T>(input: T, keys: readonly K[]): Omit<T, K> {
  const output = { ...input }
  for (const key of keys) delete output[key]
  return output
}

export function groupBy<T, K extends string>(items: T[], keyOf: (item: T) => K): Record<K, T[]> {
  const output = {} as Record<K, T[]>
  for (const item of items) {
    const key = keyOf(item)
    ;(output[key] ??= []).push(item)
  }
  return output
}

export function unique<T>(items: T[]): T[] {
  return [...new Set(items)]
}

export function uniqueBy<T, K>(items: T[], keyOf: (item: T) => K): T[] {
  const seen = new Set<K>()
  return items.filter((item) => {
    const key = keyOf(item)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** Build a `PageInfo` from raw counts — every provider needs exactly this. */
export function buildPageInfo(params: {
  page: number
  pageSize: number
  total: number
  nextCursor?: string
}): PageInfo {
  const { page, pageSize, total, nextCursor } = params
  const totalPages = pageSize > 0 ? Math.max(1, Math.ceil(total / pageSize)) : 1
  return {
    page,
    pageSize,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
    ...(nextCursor ? { nextCursor } : {}),
  }
}

export function emptyPage<T>(pageSize = 20): Paginated<T> {
  return {
    items: [],
    pageInfo: buildPageInfo({ page: 1, pageSize, total: 0 }),
  }
}
