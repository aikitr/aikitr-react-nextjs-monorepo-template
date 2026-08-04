import type { PaymentService } from '@aikitr/services-core'
import type {
  BillingInterval,
  CheckoutSession,
  Invoice,
  InvoiceStatus,
  Paginated,
  Plan,
  TenantPlan,
  UUID,
} from '@aikitr/types'
import { compact } from '@aikitr/utils'

import { requestOptions, toSpringPaging, type SelfhostedContext } from './client'
import {
  mapMoneyDTO,
  mapPage,
  mapSubscriptionDTO,
  type MoneyDTO,
  type SpringPage,
  type SubscriptionDTO,
} from './dto'
import { call } from './errors'

interface PlanDTO {
  id: string
  name: string
  tier: string
  price: MoneyDTO
  interval: string
  features: string[]
  seatsIncluded: number | null
}

interface InvoiceDTO {
  id: string
  tenantId: string
  number: string
  status: string
  total: MoneyDTO
  amountDue: MoneyDTO
  dueAt: string | null
  paidAt: string | null
  hostedInvoiceUrl: string | null
  pdfUrl: string | null
  createdAt: string
  updatedAt: string
}

function mapPlanDTO(dto: PlanDTO): Plan {
  return {
    id: dto.id,
    name: dto.name,
    tier: dto.tier as TenantPlan,
    price: mapMoneyDTO(dto.price),
    interval: dto.interval === 'year' ? 'year' : ('month' satisfies BillingInterval),
    features: dto.features,
    seatsIncluded: dto.seatsIncluded,
  }
}

function mapInvoiceDTO(dto: InvoiceDTO): Invoice {
  return {
    id: dto.id as UUID,
    tenantId: dto.tenantId as UUID,
    number: dto.number,
    status: dto.status as InvoiceStatus,
    total: mapMoneyDTO(dto.total),
    amountDue: mapMoneyDTO(dto.amountDue),
    dueAt: dto.dueAt,
    paidAt: dto.paidAt,
    hostedInvoiceUrl: dto.hostedInvoiceUrl,
    pdfUrl: dto.pdfUrl,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
  }
}

export function createSelfhostedPaymentService(context: SelfhostedContext): PaymentService {
  const { http } = context

  return {
    async listPlans(ctx) {
      const dtos = await call('billing.listPlans', () =>
        http.get<PlanDTO[]>('/billing/plans', { ...requestOptions(ctx), skipAuth: true })
      )
      return dtos.map(mapPlanDTO)
    },

    async getSubscription(tenantId, ctx) {
      const dto = await call('billing.getSubscription', () =>
        http.get<SubscriptionDTO | null>(
          `/billing/subscriptions/${tenantId}`,
          requestOptions(ctx)
        )
      )
      return dto ? mapSubscriptionDTO(dto) : null
    },

    async createCheckoutSession(input, ctx) {
      return call('billing.createCheckout', () =>
        http.post<CheckoutSession>('/billing/checkout', input, {
          ...requestOptions(ctx),
          skipRetry: true,
          headers: ctx?.idempotencyKey ? { 'Idempotency-Key': ctx.idempotencyKey } : undefined,
        })
      )
    },

    async cancelSubscription(tenantId, options, ctx) {
      const dto = await call('billing.cancelSubscription', () =>
        http.post<SubscriptionDTO>(
          `/billing/subscriptions/${tenantId}/cancel`,
          { atPeriodEnd: options?.atPeriodEnd ?? true },
          { ...requestOptions(ctx), skipRetry: true }
        )
      )
      return mapSubscriptionDTO(dto)
    },

    async listInvoices(query = {}, ctx): Promise<Paginated<Invoice>> {
      const paging = toSpringPaging(query.page, query.pageSize)

      const page = await call('billing.listInvoices', () =>
        http.get<SpringPage<InvoiceDTO>>('/billing/invoices', {
          ...requestOptions(ctx),
          query: compact({
            page: paging.page,
            size: paging.size,
            status: query.filters?.status,
            tenantId: query.filters?.tenantId,
          }),
        })
      )

      return mapPage(page, mapInvoiceDTO)
    },

    async createBillingPortalUrl(tenantId, returnUrl, ctx) {
      const response = await call('billing.portal', () =>
        http.post<{ url: string }>(
          `/billing/subscriptions/${tenantId}/portal`,
          { returnUrl },
          requestOptions(ctx)
        )
      )
      return response.url
    },
  }
}
