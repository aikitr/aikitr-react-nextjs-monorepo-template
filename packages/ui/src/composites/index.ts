/**
 * Composites — opinionated components assembled from primitives.
 *
 * These may know about cross-cutting platform concepts (the `ServiceError`
 * vocabulary, form validation) but still must not import a provider package
 * or perform data fetching themselves.
 */
export * from './confirm-dialog'
export * from './data-table'
export * from './empty-state'
export * from './error-state'
export * from './form'
export * from './motion'
export * from './page-header'
