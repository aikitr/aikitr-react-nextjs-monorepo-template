import { describeProviderContract } from '@aikitr/services-core/testing'
import { describe, expect, it } from 'vitest'

import { createSupabaseServices } from '../index'

/**
 * The shared provider contract, run against a **real** Supabase project.
 *
 * A deliberate decision: there is no fake PostgREST client here.
 *
 * Faking Supabase means re-implementing the fluent builder, RLS, triggers and
 * the `{ data, error }` envelope — hundreds of lines that would mostly test
 * the fake. The failures this contract is meant to catch (an RLS policy that
 * denies the read, a migration that never ran, `.single()` returning zero rows)
 * are exactly the ones a fake cannot produce.
 *
 * So: the pure translation layer is unit-tested in `errors.test.ts`, and the
 * end-to-end contract runs opt-in against a throwaway project. Set these to
 * enable it — in CI, point them at a `supabase start` instance:
 *
 *   SUPABASE_TEST_URL=http://127.0.0.1:54321
 *   SUPABASE_TEST_ANON_KEY=...
 *   SUPABASE_TEST_EMAIL=demo@aikitr.dev
 *   SUPABASE_TEST_PASSWORD=demo-password
 */

const url = process.env['SUPABASE_TEST_URL']
const anonKey = process.env['SUPABASE_TEST_ANON_KEY']
const email = process.env['SUPABASE_TEST_EMAIL']
const password = process.env['SUPABASE_TEST_PASSWORD']

const configured = Boolean(url && anonKey && email && password)

if (configured) {
  describeProviderContract('supabase', {
    createProvider: () =>
      createSupabaseServices({
        url: url!,
        anonKey: anonKey!,
        // Realtime would hold a websocket open and stall the test runner exit.
        disableRealtime: true,
      }),
    knownUser: { email: email!, password: password! },
  })
} else {
  describe.skip('service provider contract: supabase (integration)', () => {
    it('needs SUPABASE_TEST_URL / _ANON_KEY / _EMAIL / _PASSWORD', () => {
      expect(configured).toBe(true)
    })
  })
}

/**
 * Capability declarations are static, so they can always be checked. This is
 * the guard rail behind "branch on capabilities, never on provider name".
 */
describe('supabase capabilities', () => {
  const build = (disableRealtime = false) =>
    createSupabaseServices({
      url: 'https://project.supabase.co',
      anonKey: 'anon-key',
      disableRealtime,
    })

  it('advertises realtime unless it has been switched off', () => {
    expect(build().capabilities.realtime).toBe(true)
    expect(build(true).capabilities.realtime).toBe(false)
  })

  it('does not claim OAuth providers Supabase cannot do', () => {
    // The self-hosted gateway offers WeChat; Supabase has no first-party
    // provider for it. A UI that hard-codes a WeChat button breaks on swap —
    // one that renders `capabilities.oauthProviders` does not.
    const { oauthProviders } = build().capabilities
    expect(oauthProviders).toContain('github')
    expect(oauthProviders).not.toContain('wechat')
  })

  it('reports RLS on and hosted billing off', () => {
    const { rowLevelSecurity, hostedBillingPortal } = build().capabilities
    expect(rowLevelSecurity).toBe(true)
    expect(hostedBillingPortal).toBe(false)
  })

  it('fails loudly when credentials are missing rather than half-working', () => {
    expect(() => createSupabaseServices({ url: '', anonKey: '' })).toThrowError(
      /requires `url` and `anonKey`/
    )
  })
})
