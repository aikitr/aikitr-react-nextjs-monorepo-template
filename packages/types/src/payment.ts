import type { BaseEntity, ISODateString, ListQuery, Money, Nullable, UUID } from './common'
import type { TenantPlan } from './tenant'

export const SUBSCRIPTION_STATUSES = [
  'trialing',
  'active',
  'past_due',
  'canceled',
  'incomplete',
] as const
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number]

export const BILLING_INTERVALS = ['month', 'year'] as const
export type BillingInterval = (typeof BILLING_INTERVALS)[number]

export interface Plan {
  id: string
  name: string
  tier: TenantPlan
  price: Money
  interval: BillingInterval
  features: string[]
  seatsIncluded: Nullable<number>
}

export interface Subscription extends BaseEntity {
  tenantId: UUID
  planId: string
  status: SubscriptionStatus
  currentPeriodStart: ISODateString
  currentPeriodEnd: ISODateString
  cancelAtPeriodEnd: boolean
  trialEndsAt: Nullable<ISODateString>
  quantity: number
}

export const INVOICE_STATUSES = ['draft', 'open', 'paid', 'void', 'uncollectible'] as const
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number]

export interface Invoice extends BaseEntity {
  tenantId: UUID
  number: string
  status: InvoiceStatus
  total: Money
  amountDue: Money
  dueAt: Nullable<ISODateString>
  paidAt: Nullable<ISODateString>
  hostedInvoiceUrl: Nullable<string>
  pdfUrl: Nullable<string>
}

export interface CheckoutSessionInput {
  tenantId: UUID
  planId: string
  interval?: BillingInterval
  quantity?: number
  successUrl: string
  cancelUrl: string
}

export interface CheckoutSession {
  id: string
  url: string
  expiresAt: ISODateString
}

export type InvoiceSortField = 'createdAt' | 'total' | 'status'

export interface InvoiceFilters {
  status?: InvoiceStatus[]
  tenantId?: UUID
}

export type InvoiceListQuery = ListQuery<InvoiceSortField, InvoiceFilters>
