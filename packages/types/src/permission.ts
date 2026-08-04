import type { BaseEntity, Nullable, UUID } from './common'

export const PERMISSION_ACTIONS = ['create', 'read', 'update', 'delete', 'manage'] as const
export type PermissionAction = (typeof PERMISSION_ACTIONS)[number]

export const RESOURCES = [
  'user',
  'tenant',
  'order',
  'billing',
  'storage',
  'notification',
  'settings',
  'audit_log',
] as const
export type ResourceName = (typeof RESOURCES)[number]

/**
 * Permissions are expressed as `resource:action`, e.g. `user:read`.
 * The template string type gives us autocompletion and typo protection for free.
 */
export type PermissionKey = `${ResourceName}:${PermissionAction}`

export interface Permission {
  key: PermissionKey
  resource: ResourceName
  action: PermissionAction
  description: Nullable<string>
}

export const SYSTEM_ROLES = ['owner', 'admin', 'member', 'viewer'] as const
export type SystemRoleName = (typeof SYSTEM_ROLES)[number]

export interface Role extends BaseEntity {
  name: string
  /** Null for custom roles defined by a tenant. */
  systemRole: Nullable<SystemRoleName>
  description: Nullable<string>
  tenantId: Nullable<UUID>
  permissions: PermissionKey[]
}

export interface AccessCheck {
  resource: ResourceName
  action: PermissionAction
  /** Optional record id for row-level checks. */
  resourceId?: UUID
}
