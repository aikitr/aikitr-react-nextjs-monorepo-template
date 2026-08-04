import { describe, expect, it } from 'vitest'

import { can, canAll, canAny, permissionsForRole, roleAtLeast } from '../permissions'

describe('can', () => {
  it('grants what the role explicitly lists', () => {
    expect(can('member', 'order:create')).toBe(true)
    expect(can('viewer', 'order:create')).toBe(false)
  })

  it('treats `resource:manage` as implying every action on that resource', () => {
    // `owner` holds `billing:manage`, so `billing:delete` follows without
    // being listed. This is the rule that keeps the matrix from doubling in
    // size every time an action is added.
    expect(can('owner', 'billing:delete')).toBe(true)
    expect(can('admin', 'billing:delete')).toBe(false)
  })

  it('denies everything for a missing role', () => {
    expect(can(null, 'user:read')).toBe(false)
    expect(can(undefined, 'user:read')).toBe(false)
    expect(permissionsForRole(null)).toEqual([])
  })

  it('merges extra grants from a custom role', () => {
    expect(can('viewer', 'audit_log:read')).toBe(false)
    expect(can('viewer', 'audit_log:read', ['audit_log:read'])).toBe(true)
  })
})

describe('canAll / canAny', () => {
  it('canAll requires every permission', () => {
    expect(canAll('admin', ['user:read', 'user:update'])).toBe(true)
    expect(canAll('admin', ['user:read', 'tenant:delete'])).toBe(false)
  })

  it('canAny requires just one', () => {
    expect(canAny('viewer', ['tenant:delete', 'order:read'])).toBe(true)
    expect(canAny('viewer', ['tenant:delete', 'order:delete'])).toBe(false)
  })

  it('is vacuously true for an empty list', () => {
    expect(canAll('viewer', [])).toBe(true)
    expect(canAny('viewer', [])).toBe(false)
  })
})

describe('roleAtLeast', () => {
  it('orders viewer < member < admin < owner', () => {
    expect(roleAtLeast('owner', 'admin')).toBe(true)
    expect(roleAtLeast('admin', 'admin')).toBe(true)
    expect(roleAtLeast('member', 'admin')).toBe(false)
    expect(roleAtLeast(null, 'viewer')).toBe(false)
  })
})
