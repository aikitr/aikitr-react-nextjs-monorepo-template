import { describe, expect, it, vi } from 'vitest'

import { assertNever, invariant, InvariantError } from '../assert'
import { retry, singleFlight, withTimeout } from '../async'
import { createMoney, formatFileSize, formatMoney, getInitials, truncate } from '../format'
import { buildPageInfo, compact, uniqueBy } from '../object'
import { enumEnv, MissingEnvError, requireEnv } from '../env'
import { isErr, isOk, tryCatch, unwrapOr } from '../result'
import { maskEmail, slugify } from '../string'

describe('assert', () => {
  it('throws InvariantError when the condition is falsy', () => {
    expect(() => invariant(false, 'boom')).toThrow(InvariantError)
    expect(() => invariant(true, 'boom')).not.toThrow()
  })

  it('assertNever guards exhaustiveness at runtime too', () => {
    expect(() => assertNever('unexpected' as never)).toThrow(InvariantError)
  })
})

describe('money', () => {
  it('stores minor units so cents never drift', () => {
    expect(createMoney(19.99, 'CNY')).toEqual({ amountInMinorUnits: 1999, currency: 'CNY' })
    // 0.1 + 0.2 problems simply cannot happen with integers
    expect(createMoney(0.1).amountInMinorUnits + createMoney(0.2).amountInMinorUnits).toBe(30)
  })

  it('formats JPY without decimals', () => {
    const formatted = formatMoney({ amountInMinorUnits: 1200, currency: 'JPY' }, 'en-US')
    expect(formatted).not.toContain('.')
  })
})

describe('format helpers', () => {
  it('formats file sizes', () => {
    expect(formatFileSize(512)).toBe('512 B')
    expect(formatFileSize(1536)).toBe('1.5 KB')
  })

  it('truncates with an ellipsis', () => {
    expect(truncate('abcdefghij', 5)).toBe('abcd…')
    expect(truncate('abc', 5)).toBe('abc')
  })

  it('derives initials', () => {
    expect(getInitials('Ada Lovelace')).toBe('AL')
    expect(getInitials('cher')).toBe('CH')
    expect(getInitials('   ')).toBe('?')
  })
})

describe('object helpers', () => {
  it('drops undefined but keeps null and false', () => {
    expect(compact({ a: 1, b: undefined, c: null, d: false })).toEqual({ a: 1, c: null, d: false })
  })

  it('dedupes by key, keeping the first occurrence', () => {
    const items = [
      { id: 1, v: 'a' },
      { id: 1, v: 'b' },
      { id: 2, v: 'c' },
    ]
    expect(uniqueBy(items, (item) => item.id).map((item) => item.v)).toEqual(['a', 'c'])
  })

  it('computes page info', () => {
    expect(buildPageInfo({ page: 2, pageSize: 10, total: 25 })).toMatchObject({
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    })
  })
})

describe('env helpers', () => {
  it('throws a helpful error when a required var is missing', () => {
    expect(() => requireEnv('NOPE', {})).toThrow(MissingEnvError)
    expect(requireEnv('OK', { OK: 'value' })).toBe('value')
  })

  it('validates enum values', () => {
    const allowed = ['supabase', 'selfhosted'] as const
    expect(enumEnv('P', allowed, 'supabase', { P: 'selfhosted' })).toBe('selfhosted')
    expect(enumEnv('P', allowed, 'supabase', {})).toBe('supabase')
    expect(() => enumEnv('P', allowed, 'supabase', { P: 'mysql' })).toThrow(/Invalid value/)
  })
})

describe('result', () => {
  it('captures failures instead of throwing', async () => {
    const failure = await tryCatch(async () => {
      throw new Error('nope')
    })
    expect(isErr(failure)).toBe(true)
    expect(unwrapOr(failure, 'fallback')).toBe('fallback')

    const success = await tryCatch(async () => 42)
    expect(isOk(success)).toBe(true)
  })
})

describe('async', () => {
  it('retries until success and respects shouldRetry', async () => {
    let calls = 0
    const value = await retry(
      async () => {
        calls += 1
        if (calls < 3) throw new Error('flaky')
        return 'done'
      },
      { retries: 5, baseDelayMs: 1 }
    )
    expect(value).toBe('done')
    expect(calls).toBe(3)

    let fatalCalls = 0
    await expect(
      retry(
        async () => {
          fatalCalls += 1
          throw new Error('4xx')
        },
        { retries: 5, baseDelayMs: 1, shouldRetry: () => false }
      )
    ).rejects.toThrow('4xx')
    expect(fatalCalls).toBe(1)
  })

  it('collapses concurrent calls into one', async () => {
    const spy = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10))
      return 'token'
    })
    const refresh = singleFlight(spy)
    const results = await Promise.all([refresh(), refresh(), refresh()])
    expect(results).toEqual(['token', 'token', 'token'])
    expect(spy).toHaveBeenCalledTimes(1)
  })

  it('times out', async () => {
    await expect(withTimeout(new Promise<void>(() => undefined), 5)).rejects.toThrow(/timed out/)
  })
})

describe('string', () => {
  it('slugifies latin and CJK text', () => {
    expect(slugify('Hello World!')).toBe('hello-world')
    expect(slugify('企业 平台')).toBe('企业-平台')
  })

  it('masks emails', () => {
    expect(maskEmail('alice@example.com')).toBe('a***e@example.com')
  })
})
