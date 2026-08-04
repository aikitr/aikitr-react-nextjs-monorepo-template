import type { BaseEntity, ISODateString, ListQuery, Money, Nullable, TenantScoped, UUID } from './common'

export const ORDER_STATUSES = [
  'draft',
  'pending_payment',
  'paid',
  'fulfilled',
  'cancelled',
  'refunded',
] as const
export type OrderStatus = (typeof ORDER_STATUSES)[number]

export interface OrderItem {
  id: UUID
  productId: UUID
  name: string
  quantity: number
  unitPrice: Money
  subtotal: Money
}

export interface Order extends BaseEntity, TenantScoped {
  orderNo: string
  customerId: UUID
  customerName: Nullable<string>
  status: OrderStatus
  items: OrderItem[]
  subtotal: Money
  discount: Money
  tax: Money
  total: Money
  paidAt: Nullable<ISODateString>
  note: Nullable<string>
}

export interface CreateOrderInput {
  customerId: UUID
  items: Array<{ productId: UUID; quantity: number }>
  note?: string
}

export type OrderSortField = 'createdAt' | 'total' | 'status' | 'orderNo'

export interface OrderFilters {
  status?: OrderStatus[]
  customerId?: UUID
  createdAfter?: ISODateString
  createdBefore?: ISODateString
  minTotal?: number
  maxTotal?: number
}

export type OrderListQuery = ListQuery<OrderSortField, OrderFilters>
