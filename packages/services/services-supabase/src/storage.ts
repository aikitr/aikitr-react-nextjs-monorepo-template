import type { StorageService } from '@aikitr/services-core'
import { ServiceError } from '@aikitr/services-core'
import type { Paginated, StorageBucket, StoredFile, UUID } from '@aikitr/types'
import { buildPageInfo } from '@aikitr/utils'

import { SUPABASE_PROVIDER_NAME, type SupabaseProviderConfig, type TypedSupabaseClient } from './client'
import { toServiceError } from './errors'

/**
 * Logical bucket → physical bucket.
 *
 * Business code says `bucket: 'avatars'`. Whether that is a Supabase Storage
 * bucket, an S3 prefix or a MinIO container is decided right here.
 */
function resolveBucket(bucket: StorageBucket, config: SupabaseProviderConfig): string {
  return config.bucketMap?.[bucket] ?? bucket
}

function guessMimeType(input: UploadLike, fallback?: string): string {
  if (fallback) return fallback
  if (typeof Blob !== 'undefined' && input instanceof Blob && input.type) return input.type
  return 'application/octet-stream'
}

type UploadLike = Blob | File | ArrayBuffer

function sizeOf(input: UploadLike): number {
  if (input instanceof ArrayBuffer) return input.byteLength
  return input.size
}

function fileNameOf(path: string): string {
  return path.split('/').pop() ?? path
}

export function createSupabaseStorageService(
  client: TypedSupabaseClient,
  config: SupabaseProviderConfig
): StorageService {
  return {
    async upload(input) {
      const bucket = resolveBucket(input.bucket, config)
      const contentType = guessMimeType(input.file, input.contentType)

      // Supabase Storage has no progress events on the JS client. Rather than
      // fake a smooth bar, we report the two moments we actually know about.
      input.onProgress?.(0)

      const { data, error } = await client.storage.from(bucket).upload(input.path, input.file, {
        contentType,
        upsert: input.upsert ?? false,
        cacheControl: String(input.cacheControlSeconds ?? 3600),
      })

      if (error) throw toServiceError(error, 'storage.upload')
      input.onProgress?.(100)

      const { data: user } = await client.auth.getUser()

      return {
        id: data.id as UUID,
        bucket: input.bucket,
        path: data.path,
        name: fileNameOf(data.path),
        mimeType: contentType,
        sizeInBytes: sizeOf(input.file),
        checksum: null,
        uploadedBy: (user.user?.id ?? null) as UUID | null,
        createdAt: new Date().toISOString(),
        metadata: input.metadata ?? {},
      }
    },

    async download(bucket, path) {
      const { data, error } = await client.storage.from(resolveBucket(bucket, config)).download(path)
      if (error) throw toServiceError(error, 'storage.download')
      return data
    },

    async remove(bucket, path) {
      const { error } = await client.storage.from(resolveBucket(bucket, config)).remove([path])
      if (error) throw toServiceError(error, 'storage.remove')
    },

    getPublicUrl(bucket, path) {
      return client.storage.from(resolveBucket(bucket, config)).getPublicUrl(path).data.publicUrl
    },

    async createSignedUrl(options) {
      const { data, error } = await client.storage
        .from(resolveBucket(options.bucket, config))
        .createSignedUrl(options.path, options.expiresInSeconds, {
          download: options.download,
        })

      if (error) throw toServiceError(error, 'storage.createSignedUrl')
      if (!data.signedUrl) {
        throw new ServiceError({
          code: 'PROVIDER_UNAVAILABLE',
          message: 'Supabase returned no signed URL.',
          provider: SUPABASE_PROVIDER_NAME,
        })
      }
      return data.signedUrl
    },

    async list(query): Promise<Paginated<StoredFile>> {
      const limit = Math.min(Math.max(1, query.limit ?? 20), 100)
      const offset = Math.max(0, query.offset ?? 0)

      const { data, error } = await client.storage
        .from(resolveBucket(query.bucket, config))
        .list(query.prefix ?? '', { limit, offset, sortBy: { column: 'created_at', order: 'desc' } })

      if (error) throw toServiceError(error, 'storage.list')

      const prefix = query.prefix ? `${query.prefix.replace(/\/+$/, '')}/` : ''
      const items: StoredFile[] = (data ?? []).map((object) => ({
        id: (object.id ?? `${prefix}${object.name}`) as UUID,
        bucket: query.bucket,
        path: `${prefix}${object.name}`,
        name: object.name,
        mimeType:
          typeof object.metadata?.['mimetype'] === 'string'
            ? object.metadata['mimetype']
            : 'application/octet-stream',
        sizeInBytes: typeof object.metadata?.['size'] === 'number' ? object.metadata['size'] : 0,
        checksum: null,
        uploadedBy: null,
        createdAt: object.created_at ?? new Date().toISOString(),
        metadata: {},
      }))

      // Storage has no exact count; the page info is honest about that by
      // reporting what we can see rather than inventing a total.
      return {
        items,
        pageInfo: buildPageInfo({
          page: Math.floor(offset / limit) + 1,
          pageSize: limit,
          total: offset + items.length + (items.length === limit ? 1 : 0),
        }),
      }
    },
  }
}
