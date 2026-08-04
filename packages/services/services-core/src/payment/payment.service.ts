import type {
  CheckoutSession,
  CheckoutSessionInput,
  Invoice,
  InvoiceListQuery,
  Paginated,
  Plan,
  Subscription,
  UUID,
} from '@aikitr/types'

import type { RequestContext } from '../context'

export interface PaymentService {
  listPlans: (context?: RequestContext) => Promise<Plan[]>

  getSubscription: (tenantId: UUID, context?: RequestContext) => Promise<Subscription | null>

  createCheckoutSession: (
    input: CheckoutSessionInput,
    context?: RequestContext
  ) => Promise<CheckoutSession>

  cancelSubscription: (
    tenantId: UUID,
    options?: { atPeriodEnd?: boolean },
    context?: RequestContext
  ) => Promise<Subscription>

  listInvoices: (query?: InvoiceListQuery, context?: RequestContext) => Promise<Paginated<Invoice>>

  /** Opens the provider's hosted billing portal, when one exists. */
  createBillingPortalUrl?: (
    tenantId: UUID,
    returnUrl: string,
    context?: RequestContext
  ) => Promise<string>
}
