import type { ISODateString, Nullable, UUID } from './common'

/** Logical buckets. Providers map these onto their own bucket/container names. */
export const STORAGE_BUCKETS = ['avatars', 'documents', 'public-assets', 'tenant-private'] as const
export type StorageBucket = (typeof STORAGE_BUCKETS)[number]

export interface StoredFile {
  id: UUID
  bucket: StorageBucket
  /** Path inside the bucket, e.g. `tenant-id/2026/08/report.pdf`. */
  path: string
  name: string
  mimeType: string
  sizeInBytes: number
  checksum: Nullable<string>
  uploadedBy: Nullable<UUID>
  createdAt: ISODateString
  metadata: Record<string, string>
}

export interface UploadFileInput {
  bucket: StorageBucket
  path: string
  file: Blob | File | ArrayBuffer
  contentType?: string
  /** Overwrite an existing object at the same path. */
  upsert?: boolean
  cacheControlSeconds?: number
  metadata?: Record<string, string>
  onProgress?: (percent: number) => void
  signal?: AbortSignal
}

export interface SignedUrlOptions {
  bucket: StorageBucket
  path: string
  expiresInSeconds: number
  download?: boolean | string
}

export interface ListFilesQuery {
  bucket: StorageBucket
  prefix?: string
  limit?: number
  offset?: number
}
