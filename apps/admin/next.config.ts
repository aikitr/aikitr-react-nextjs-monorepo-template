import createNextIntlPlugin from 'next-intl/plugin'
import type { NextConfig } from 'next'

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts')

const nextConfig: NextConfig = {
  reactStrictMode: true,

  transpilePackages: [
    '@aikitr/auth',
    '@aikitr/hooks',
    '@aikitr/api-client',
    '@aikitr/errors',
    '@aikitr/types',
    '@aikitr/ui',
    '@aikitr/utils',
  ],
}

export default withNextIntl(nextConfig)
