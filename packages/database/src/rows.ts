/**
 * Physical row shapes.
 *
 * These mirror the SQL schema exactly — snake_case, nullable columns, no
 * conveniences. They exist so that mapping to the domain model is an explicit,
 * type-checked step rather than a hopeful `as User`.
 *
 * Any SQL-backed provider (Supabase today, Spring/Postgres tomorrow) can reuse
 * them; Firebase or a GraphQL backend simply won't.
 */

/**
 * Row types are `interface`s (not `type` aliases) on purpose: the shared
 * `@typescript-eslint/consistent-type-definitions` rule mandates `interface`
 * for object type definitions. A plain `interface` is *not* directly
 * assignable to `Record<string, unknown>`, which is what Supabase's
 * `GenericTable.Row` constraint requires under `@supabase/supabase-js` 2.x.
 * That assignability gap is closed one layer up, in `supabase-schema.ts`
 * (`TableDefinition.Row` intersects the row with `Record<string, unknown>`),
 * so the rows stay as `interface`s here and the Supabase client still infers
 * concrete table types instead of collapsing to `never`.
 */
export interface ProfileRow {
  id: string
  email: string
  email_verified: boolean
  display_name: string | null
  avatar_url: string | null
  phone: string | null
  status: string
  current_tenant_id: string | null
  last_sign_in_at: string | null
  locale: string | null
  bio: string | null
  job_title: string | null
  company: string | null
  timezone: string | null
  metadata: Record<string, unknown> | null
  created_at: string
  updated_at: string
}

export interface TenantRow {
  id: string
  name: string
  slug: string
  logo_url: string | null
  plan: string
  status: string
  owner_id: string
  seats_used: number
  seats_limit: number | null
  trial_ends_at: string | null
  settings: Record<string, unknown> | null
  created_at: string
  updated_at: string
}

export interface TenantMemberRow {
  id: string
  tenant_id: string
  user_id: string
  role: string
  invited_by: string | null
  joined_at: string | null
  created_at: string
  updated_at: string
}

export interface NotificationRow {
  id: string
  recipient_id: string
  tenant_id: string | null
  channel: string
  level: string
  title: string
  body: string | null
  action_url: string | null
  read_at: string | null
  payload: Record<string, unknown> | null
  created_at: string
  updated_at: string
}

export interface OrderRow {
  id: string
  tenant_id: string
  order_no: string
  customer_id: string
  customer_name: string | null
  status: string
  subtotal_minor: number
  discount_minor: number
  tax_minor: number
  total_minor: number
  currency: string
  paid_at: string | null
  note: string | null
  created_at: string
  updated_at: string
}

export interface OrderItemRow {
  id: string
  order_id: string
  product_id: string
  name: string
  quantity: number
  unit_price_minor: number
  currency: string
}

export interface SubscriptionRow {
  id: string
  tenant_id: string
  plan_id: string
  status: string
  current_period_start: string
  current_period_end: string
  cancel_at_period_end: boolean
  trial_ends_at: string | null
  quantity: number
  created_at: string
  updated_at: string
}

/** Table names in one place, so a typo cannot reach production. */
export const TABLES = {
  profiles: 'profiles',
  tenants: 'tenants',
  tenantMembers: 'tenant_members',
  notifications: 'notifications',
  orders: 'orders',
  orderItems: 'order_items',
  subscriptions: 'subscriptions',
} as const

export type TableName = (typeof TABLES)[keyof typeof TABLES]
