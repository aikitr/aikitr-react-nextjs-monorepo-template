/**
 * The error vocabulary now lives in the standalone `@aikitr/errors` leaf
 * package. It is re-exported here so every existing consumer of
 * `@aikitr/services-core` keeps working without a code change. The service
 * layer depends on `@aikitr/errors`; it does not own the vocabulary.
 */
export * from '@aikitr/errors'
