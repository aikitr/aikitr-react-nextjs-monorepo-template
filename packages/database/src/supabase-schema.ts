/**
 * Structural description of the SQL schema, shaped the way `@supabase/supabase-js`
 * expects its `Database` generic.
 *
 * It is written by hand here (and kept in sync with `sql/*.sql`) rather than
 * generated into the provider package, for one reason: the *shape of the data*
 * belongs to the database layer, not to a particular client. If a Spring
 * backend later exposes the same tables over REST, it reuses `rows.ts` and this
 * file simply stops being read — no rewrite anywhere else.
 *
 * Note there is not a single Supabase import in this file. `@aikitr/database`
 * stays a plain type package; only the provider knows what a Supabase client is.
 *
 * Regenerate reference: `supabase gen types typescript --local`
 */

import type {
  NotificationRow,
  OrderItemRow,
  OrderRow,
  ProfileRow,
  SubscriptionRow,
  TenantMemberRow,
  TenantRow,
} from './rows'

/** Columns the database fills in itself are optional on insert. */
type Insertable<TRow, TGenerated extends keyof TRow> = Omit<TRow, TGenerated> &
  Partial<Pick<TRow, TGenerated>>

type Updatable<TRow> = Partial<TRow>

type Timestamps = 'id' | 'created_at' | 'updated_at'

interface TableDefinition<TRow, TInsert, TUpdate> {
  // `Row` is intersected with `Record<string, unknown>` so the row type
  // (declared as an `interface` to satisfy the lint rule) becomes assignable
  // to Supabase's `GenericTable.Row` constraint under `@supabase/supabase-js`
  // 2.x. Without this, `Database['public']` fails the `GenericSchema` check and
  // every table operation collapses to `never`.
  Row: TRow & Record<string, unknown>
  Insert: TInsert
  Update: TUpdate
  Relationships: []
}

type Table<TRow, TGenerated extends keyof TRow = Extract<keyof TRow, Timestamps>> = TableDefinition<
  TRow,
  Insertable<TRow, TGenerated>,
  Updatable<TRow>
>

export interface Database {
  public: {
    Tables: {
      profiles: Table<ProfileRow>
      tenants: Table<TenantRow>
      tenant_members: Table<TenantMemberRow>
      notifications: Table<NotificationRow>
      orders: Table<OrderRow>
      order_items: Table<OrderItemRow, 'id'>
      subscriptions: Table<SubscriptionRow>
    }
    Views: Record<never, never>
    Functions: {
      /** Defined in `sql/0002_rls.sql`; used by policies and by the tenant service. */
      current_user_tenant_ids: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      is_tenant_admin: {
        Args: { target_tenant_id: string }
        Returns: boolean
      }
    }
    Enums: Record<never, never>
    CompositeTypes: Record<never, never>
  }
}

export type PublicSchema = Database['public']
export type TableRow<TName extends keyof PublicSchema['Tables']> =
  PublicSchema['Tables'][TName]['Row']
