import { baseConfig } from './base.mjs'
import { providerBoundaries } from './boundaries.mjs'

/**
 * Config for framework-agnostic TypeScript libraries
 * (services-core, api-client, providers, utils, types).
 * @type {import('eslint').Linter.Config[]}
 */
export const libraryConfig = [...baseConfig, providerBoundaries]

export default libraryConfig
