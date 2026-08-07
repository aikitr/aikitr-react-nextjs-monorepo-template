/**
 * @aikitr/hooks — reusable React hooks.
 *
 * `./` exports UI-level hooks with no backend knowledge.
 * `./query` (also re-exported below for convenience) holds the TanStack Query
 * bindings. Those speak only to the `services.*` contract resolved from
 * `@aikitr/api-client` through `<ServicesProvider>` — they never construct a
 * client or name an endpoint. Import `@aikitr/hooks/query` directly when you
 * want only those and nothing else.
 */
export * from './use-debounced-value'
export * from './use-media-query'
export * from './use-local-storage'
export * from './use-disclosure'
export * from './use-copy-to-clipboard'
export * from './query'
