import type {
  CreateTenantInput,
  InviteMemberInput,
  Paginated,
  Tenant,
  TenantListQuery,
  TenantMember,
  UUID,
} from '@aikitr/types'

import type { RequestContext } from '../context'

/**
 * Multi-tenancy capability.
 *
 * Single-tenant deployments implement this by returning one fixed tenant,
 * which keeps every consumer identical across editions.
 */
export interface TenantService {
  getCurrent: (context?: RequestContext) => Promise<Tenant | null>

  getById: (id: UUID, context?: RequestContext) => Promise<Tenant>

  getBySlug: (slug: string, context?: RequestContext) => Promise<Tenant>

  list: (query?: TenantListQuery, context?: RequestContext) => Promise<Paginated<Tenant>>

  create: (input: CreateTenantInput, context?: RequestContext) => Promise<Tenant>

  update: (id: UUID, input: Partial<CreateTenantInput>, context?: RequestContext) => Promise<Tenant>

  listMembers: (tenantId: UUID, context?: RequestContext) => Promise<Paginated<TenantMember>>

  inviteMember: (input: InviteMemberInput, context?: RequestContext) => Promise<TenantMember>

  removeMember: (tenantId: UUID, userId: UUID, context?: RequestContext) => Promise<void>

  /** Switch the active tenant of the current session. */
  switchTenant: (tenantId: UUID, context?: RequestContext) => Promise<void>
}
