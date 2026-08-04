/**
 * @aikitr/database — the physical data model.
 *
 * Row types, domain mappers, validation schemas and SQL migrations.
 * Contains no client and opens no connection: it is a shared vocabulary for
 * SQL-backed providers, not a data access layer.
 */
export * from './rows'
export * from './mappers'
export * from './schemas'
export type { Database, PublicSchema, TableRow } from './supabase-schema'
