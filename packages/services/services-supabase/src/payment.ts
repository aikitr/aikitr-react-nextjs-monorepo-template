import { mapSubscriptionRow, TABLES, type SubscriptionRow } from '@aikitr/database'
import type { PaymentService } from '@aikitr/services-core'
import { ServiceError } from '@aikitr/services-core'
import type { CheckoutSession, Invoice, Paginated, Plan } from '@aikitr/types'
import { emptyPage } from '@aikitr/utils'

import { SUPABASE_PROVIDER_NAME, type TypedSupabaseClient } from './client'
import { toServiceError } from './errors'
import { withSignal } from './queries'

/**
 * Billing on Supabase.
 *
 * Supabase has no billing primitives of its own, so everything that touches
 * money goes through Edge Functions holding the payment secret. The provider's
 * job is only to keep that fact invisible to the rest of the app.
 *
 * Plans are a static catalogue on purpose: they change with a deploy, not with
 * a query, and a hard-coded list cannot be tampered with from the client.
 */
export function createSupabasePaymentService(
  client: TypedSupabaseClient,
  plans: Plan[]
): PaymentService {
  return {
    async listPlans() {
      return plans
    },

    async getSubscription(tenantId, context) {
      const { data, error } = await withSignal(
        client
          .from(TABLES.subscriptions)
          .select('*')
          .eq('tenant_id', tenantId)
          .order('created_at', { ascending: false })
          .limit(1),
        context
      ).maybeSingle()

      if (error) throw toServiceError(error, 'subscriptions.get')
      return data ? mapSubscriptionRow(data) : null
    },

    async createCheckoutSession(input): Promise<CheckoutSession> {
      const { data, error } = await client.functions.invoke<CheckoutSession>('create-checkout', {
        body: input,
      })
      if (error) throw toServiceError(error, 'functions.create-checkout')
      if (!data) {
        throw new ServiceError({
          code: 'PROVIDER_UNAVAILABLE',
          message: 'The create-checkout function returned no session.',
          provider: SUPABASE_PROVIDER_NAME,
        })
      }
      return data
    },

    async cancelSubscription(tenantId, options) {
      const { data, error } = await client.functions.invoke<SubscriptionRow>('cancel-subscription', {
        body: { tenantId, atPeriodEnd: options?.atPeriodEnd ?? true },
      })
      if (error) throw toServiceError(error, 'functions.cancel-subscription')
      if (!data) {
        throw new ServiceError({
          code: 'PROVIDER_UNAVAILABLE',
          message: 'The cancel-subscription function returned no subscription.',
          provider: SUPABASE_PROVIDER_NAME,
        })
      }
      return mapSubscriptionRow(data)
    },

    async listInvoices(): Promise<Paginated<Invoice>> {
      // Invoices live in the payment processor, not in our database. Until an
      // Edge Function mirrors them, be honest and return nothing rather than
      // inventing rows.
      return emptyPage<Invoice>()
    },
  }
}
