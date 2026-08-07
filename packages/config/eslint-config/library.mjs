import { baseConfig } from './base.mjs'
import { libraryBoundaries } from './boundaries.mjs'

/**
 * Config for framework-agnostic TypeScript libraries
 * (`@aikitr/types`, `@aikitr/utils`, `@aikitr/errors`, `@aikitr/api-client`).
 *
 * React packages (`auth`, `ui`, `hooks`) use `reactConfig` instead — they are
 * allowed to import React and Next, but are subject to the business-code
 * boundaries.
 *
 * @type {import('eslint').Linter.Config[]}
 */
export const libraryConfig = [...baseConfig, libraryBoundaries]

export default libraryConfig
