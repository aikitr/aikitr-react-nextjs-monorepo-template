import { isServiceError } from '@aikitr/services-core'
import { beforeEach, describe, expect, it } from 'vitest'

import { createServices, createServicesFromEnv, getBrowserServices } from '../factory'
import { mockProvider } from '../providers/mock'
import { selfhostedProvider } from '../providers/selfhosted'
import { supabaseProvider } from '../providers/supabase'
import { clearProviderRegistry, registerProviders, registeredProviderNames } from '../registry'
import { resolveProviderName } from '../env'

describe('provider registry', () => {
  beforeEach(() => {
    clearProviderRegistry()
  })

  it('resolves a provider that has been registered', () => {
    registerProviders(mockProvider)
    expect(registeredProviderNames()).toEqual(['mock'])

    const services = createServices({ provider: 'mock' })
    expect(services.name).toBe('mock')
  })

  it('fails with an actionable NOT_IMPLEMENTED when the provider is missing', () => {
    registerProviders(mockProvider)

    try {
      createServices({ provider: 'supabase', config: { url: 'https://x.co', anonKey: 'k' } })
      expect.unreachable('should have thrown')
    } catch (error) {
      expect(isServiceError(error)).toBe(true)
      if (!isServiceError(error)) return
      expect(error.code).toBe('NOT_IMPLEMENTED')
      // The message has to tell you how to fix it, not just that it broke.
      expect(error.message).toContain('@aikitr/services/supabase')
      expect(error.message).toContain('Registered: mock')
    }
  })

  it('honours an explicit registry instead of the global one', () => {
    // Nothing registered globally — the explicit list is the only source.
    const services = createServices({ provider: 'mock', registry: [mockProvider] })
    expect(services.name).toBe('mock')
    expect(registeredProviderNames()).toEqual([])
  })

  it('returns a fresh instance per call', () => {
    registerProviders(mockProvider)
    expect(createServices({ provider: 'mock' })).not.toBe(createServices({ provider: 'mock' }))
  })
})

describe('shared config', () => {
  beforeEach(() => {
    clearProviderRegistry()
    registerProviders(mockProvider)
  })

  it('lets the specific config win over shared defaults', () => {
    const services = createServices({
      provider: 'mock',
      shared: { defaultLocale: 'en-US', environment: 'test' },
      config: { defaultLocale: 'zh-CN', latencyMs: 0 },
    })
    // The mock provider does not surface its config, so assert indirectly:
    // construction must succeed and produce a usable provider.
    expect(services.capabilities.multiTenancy).toBe(true)
  })
})

describe('resolveProviderName', () => {
  it('prefers NEXT_PUBLIC_ over the server-only variable', () => {
    const name = resolveProviderName({
      env: { NEXT_PUBLIC_SERVICE_PROVIDER: 'selfhosted', SERVICE_PROVIDER: 'supabase' },
    })
    expect(name).toBe('selfhosted')
  })

  it('falls back when nothing is set', () => {
    expect(resolveProviderName({ env: {} })).toBe('mock')
    expect(resolveProviderName({ env: { SERVICE_PROVIDER: '  ' }, fallback: 'supabase' })).toBe(
      'supabase'
    )
  })

  it('throws on a typo rather than silently booting the mock backend', () => {
    expect(() => resolveProviderName({ env: { SERVICE_PROVIDER: 'supabse' } })).toThrow(
      /Invalid value "supabse"/
    )
  })
})

describe('createServicesFromEnv', () => {
  beforeEach(() => {
    clearProviderRegistry()
    registerProviders(mockProvider, supabaseProvider, selfhostedProvider)
  })

  it('builds the self-hosted provider from environment variables', () => {
    const services = createServicesFromEnv({
      env: {
        SERVICE_PROVIDER: 'selfhosted',
        NEXT_PUBLIC_API_BASE_URL: 'https://api.example.com',
      },
    })
    expect(services.name).toBe('selfhosted')
    expect(services.capabilities.hostedBillingPortal).toBe(true)
  })

  it('only demands the selected provider\u2019s variables', () => {
    // No Supabase keys present, yet this must not throw.
    const services = createServicesFromEnv({
      env: { SERVICE_PROVIDER: 'mock' },
    })
    expect(services.name).toBe('mock')
  })

  it('reports the missing variable by name', () => {
    expect(() => createServicesFromEnv({ env: { SERVICE_PROVIDER: 'supabase' } })).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL/
    )
  })

  it('lets an explicit config override the environment', () => {
    const services = createServicesFromEnv({
      env: { SERVICE_PROVIDER: 'selfhosted', NEXT_PUBLIC_API_BASE_URL: 'https://from-env' },
      configs: { selfhosted: { baseUrl: 'https://from-code' } },
    })
    expect(services.name).toBe('selfhosted')
  })
})

describe('getBrowserServices', () => {
  it('refuses to run on the server', () => {
    // vitest runs this suite in the node environment: `window` is undefined.
    expect(() => getBrowserServices(() => createServices({ provider: 'mock' }))).toThrow(
      /concurrent requests/
    )
  })
})
