import createNextIntlPlugin from 'next-intl/plugin'
import type { NextConfig } from 'next'

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

const nextConfig: NextConfig = {
  reactStrictMode: true,

  /**
   * Workspace packages ship raw TypeScript (no build step), which keeps the
   * inner dev loop instant. Next must therefore compile them itself.
   */
  transpilePackages: [
    '@aikitr/auth',
    '@aikitr/hooks',
    '@aikitr/services',
    '@aikitr/services-core',
    '@aikitr/services-mock',
    '@aikitr/services-supabase',
    '@aikitr/types',
    '@aikitr/ui',
    '@aikitr/utils',
  ],

  experimental: {
    // Tree-shake barrel imports from the design system.
    optimizePackageImports: ['@aikitr/ui', 'lucide-react'],
  },

  eslint: {
    // Linting runs as its own Turborepo task; don't pay for it twice.
    ignoreDuringBuilds: true,
  },
}

export default withNextIntl(nextConfig)
