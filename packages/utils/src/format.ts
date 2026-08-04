import type { CurrencyCode, ISODateString, Money } from '@aikitr/types'

const MINOR_UNIT_EXPONENT: Record<CurrencyCode, number> = {
  CNY: 2,
  USD: 2,
  EUR: 2,
  GBP: 2,
  HKD: 2,
  JPY: 0,
}

/**
 * Format money without float drift: we store minor units and only divide once,
 * at the very last moment, for display.
 */
export function formatMoney(money: Money, locale = 'zh-CN'): string {
  const exponent = MINOR_UNIT_EXPONENT[money.currency] ?? 2
  const amount = money.amountInMinorUnits / 10 ** exponent
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: money.currency,
    minimumFractionDigits: exponent,
    maximumFractionDigits: exponent,
  }).format(amount)
}

export function createMoney(majorUnits: number, currency: CurrencyCode = 'CNY'): Money {
  const exponent = MINOR_UNIT_EXPONENT[currency] ?? 2
  return {
    amountInMinorUnits: Math.round(majorUnits * 10 ** exponent),
    currency,
  }
}

export function formatNumber(value: number, locale = 'zh-CN'): string {
  return new Intl.NumberFormat(locale).format(value)
}

export function formatPercent(value: number, locale = 'zh-CN', fractionDigits = 1): string {
  return new Intl.NumberFormat(locale, {
    style: 'percent',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(value)
}

export function formatDate(
  value: ISODateString | Date,
  locale = 'zh-CN',
  options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }
): string {
  const date = value instanceof Date ? value : new Date(value)
  return new Intl.DateTimeFormat(locale, options).format(date)
}

export function formatDateTime(value: ISODateString | Date, locale = 'zh-CN'): string {
  return formatDate(value, locale, { dateStyle: 'medium', timeStyle: 'short' })
}

const RELATIVE_UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['year', 1000 * 60 * 60 * 24 * 365],
  ['month', 1000 * 60 * 60 * 24 * 30],
  ['day', 1000 * 60 * 60 * 24],
  ['hour', 1000 * 60 * 60],
  ['minute', 1000 * 60],
  ['second', 1000],
]

export function formatRelativeTime(
  value: ISODateString | Date,
  locale = 'zh-CN',
  now: Date = new Date()
): string {
  const date = value instanceof Date ? value : new Date(value)
  const deltaMs = date.getTime() - now.getTime()
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })

  for (const [unit, msPerUnit] of RELATIVE_UNITS) {
    if (Math.abs(deltaMs) >= msPerUnit || unit === 'second') {
      return formatter.format(Math.round(deltaMs / msPerUnit), unit)
    }
  }
  return formatter.format(0, 'second')
}

export function formatFileSize(bytes: number, fractionDigits = 1): string {
  if (bytes < 1024) return `${bytes} B`
  const units = ['KB', 'MB', 'GB', 'TB'] as const
  let value = bytes / 1024
  let unitIndex = 0
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }
  return `${value.toFixed(fractionDigits)} ${units[unitIndex]}`
}

export function truncate(text: string, maxLength: number, suffix = '…'): string {
  if (text.length <= maxLength) return text
  return text.slice(0, Math.max(0, maxLength - suffix.length)) + suffix
}

/** Turn a display name into initials for avatar fallbacks. */
export function getInitials(name: string, maxChars = 2): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return (parts[0] ?? '').slice(0, maxChars).toUpperCase()
  return parts
    .slice(0, maxChars)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')
}
