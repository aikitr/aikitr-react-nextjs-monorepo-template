/**
 * `@aikitr/api-client` — the contract every layer above it codes against.
 *
 * Importing this package gets you interfaces and the error vocabulary: what
 * the platform can do, and how it fails. It gets you no HTTP client, no base
 * URL, no token store, and no mention of Spring Cloud. Those live one
 * specifier away in `@aikitr/api-client/spring`, which only each app's
 * composition root is allowed to import.
 *
 * The split is the point. Hooks, components and pages depend on a shape;
 * exactly one file per app depends on a backend.
 */
export * from './contracts'
