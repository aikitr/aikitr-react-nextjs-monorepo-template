export function slugify(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function capitalize(input: string): string {
  return input.charAt(0).toUpperCase() + input.slice(1)
}

export function camelToKebab(input: string): string {
  return input.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
}

export function snakeToCamel(input: string): string {
  return input.replace(/_([a-z])/g, (_, char: string) => char.toUpperCase())
}

/** Mask an email for display in audit logs: `alice@example.com` → `a***e@example.com`. */
export function maskEmail(email: string): string {
  const [local, domain] = email.split('@')
  if (!local || !domain) return email
  if (local.length <= 2) return `${local.charAt(0)}***@${domain}`
  return `${local.charAt(0)}***${local.charAt(local.length - 1)}@${domain}`
}

/** Crypto-strong id, works in browsers, workers and Node 20+. */
export function createId(): string {
  return globalThis.crypto.randomUUID()
}
