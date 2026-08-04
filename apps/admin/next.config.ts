import createNextIntlPlugin from 'next-intl/plugin'
import type { NextConfig } from 'next'

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

const nextConfig: NextConfig = {
  reactStrictMode: true,

  transpilePackages: [
    '@aikitr/auth',
    '@aikitr/hooks',
    '@aikitr/services',
    '@aikitr/services-core',
    '@aikitr/services-mock',
    '@aikitr/services-selfhosted',
    '@aikitr/types',
    '@aikitr/ui',
    '@aikitr/utils',
  ],

  experimental: {
    optimizePackageImports: ['@aikitr/ui', 'lucide-react'],
  },

  eslint: {
    ignoreDuringBuilds: true,
  },
}

export default withNextIntl(nextConfig)
