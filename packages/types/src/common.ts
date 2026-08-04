/**
 * Primitive aliases and cross-cutting shapes.
 *
 * These types are backend-agnostic on purpose: nothing here may hint at
 * Supabase rows, Spring DTOs or Firebase documents.
 */

/** RFC 4122 UUID, kept as a branded string so ids are not interchangeable with plain strings. */
export type UUID = string & { readonly __brand?: 'UUID' }

/** ISO-8601 timestamp, e.g. `2026-08-04T06:44:40.000Z`. */
export type ISODateString = string & { readonly __brand?: 'ISODateString' }

/** A value that may be absent. Prefer this over `T | undefined | null` sprinkled everywhere. */
export type Nullable<T> = T | null

export type Maybe<T> = T | null | undefined

/** Make selected keys optional. */
export type PartialBy<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>

/** Make selected keys required. */
export type RequiredBy<T, K extends keyof T> = Omit<T, K> & Required<Pick<T, K>>

/** Every entity persisted by any provider carries these. */
export interface BaseEntity {
  id: UUID
  createdAt: ISODateString
  updatedAt: ISODateString
}

/** Entities that participate in multi-tenancy. */
export interface TenantScoped {
  tenantId: UUID
}

export type SortDirection = 'asc' | 'desc'

export interface SortSpec<TField extends string = string> {
  field: TField
  direction: SortDirection
}

/** Cursor- and offset-based pagination in one shape; providers use what they support. */
export interface PaginationParams {
  /** 1-based page index. Ignored when `cursor` is provided. */
  page?: number
  /** Items per page. Providers clamp this to their own maximum. */
  pageSize?: number
  /** Opaque cursor for keyset pagination. */
  cursor?: string
}

export interface PageInfo {
  page: number
  pageSize: number
  total: number
  totalPages: number
  hasNextPage: boolean
  hasPreviousPage: boolean
  nextCursor?: string
}

export interface Paginated<T> {
  items: T[]
  pageInfo: PageInfo
}

/** Generic list query understood by every service. */
export interface ListQuery<TSortField extends string = string, TFilters = Record<string, unknown>>
  extends PaginationParams {
  search?: string
  sort?: Array<SortSpec<TSortField>>
  filters?: TFilters
}

export interface Money {
  /** Amount in the smallest currency unit (fen / cents), to avoid float drift. */
  amountInMinorUnits: number
  currency: CurrencyCode
}

export type CurrencyCode = 'CNY' | 'USD' | 'EUR' | 'JPY' | 'HKD' | 'GBP'
