import type { PaymentService } from '@aikitr/services-core'

import type { MockStore } from './store'
import { guardAborted, notFound, paginate, withLatency } from './support'

export function createMockPaymentService(store: MockStore, latencyMs: number): PaymentService {
  return {
    async listPlans(context) {
      guardAborted(context)
      return withLatency(store.plans, context, latencyMs)
    },

    async getSubscription(tenantId, context) {
      guardAborted(context)
      return withLatency(store.subscriptions.get(tenantId) ?? null, context, latencyMs)
    },

    async createCheckoutSession(input, context) {
      guardAborted(context)
      return withLatency(
        {
          id: `cs_mock_${Date.now()}`,
          url: `${input.successUrl}?session_id=cs_mock&plan=${input.planId}`,
          expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        },
        context,
        latencyMs
      )
    },

    async cancelSubscription(tenantId, options, context) {
      guardAborted(context)
      const subscription = store.subscriptions.get(tenantId)
      if (!subscription) throw notFound('Subscription')

      const updated = {
        ...subscription,
        status: options?.atPeriodEnd === false ? ('canceled' as const) : subscription.status,
        cancelAtPeriodEnd: options?.atPeriodEnd ?? true,
        updatedAt: new Date().toISOString(),
      }
      store.subscriptions.set(tenantId, updated)
      return withLatency(updated, context, latencyMs)
    },

    async listInvoices(query = {}, context) {
      guardAborted(context)
      return withLatency(
        paginate(store.invoices, query.page, query.pageSize),
        context,
        latencyMs
      )
    },
  }
}
