import type { StorageService } from '@aikitr/services-core'
import type { Paginated, StoredFile } from '@aikitr/types'
import { buildPageInfo, compact } from '@aikitr/utils'

import { requestOptions, type SelfhostedContext } from './client'
import { mapStoredFileDTO, type StoredFileDTO } from './dto'
import { call } from './errors'

function toBlob(file: Blob | File | ArrayBuffer, contentType?: string): Blob {
  if (file instanceof ArrayBuffer) {
    return new Blob([file], { type: contentType ?? 'application/octet-stream' })
  }
  return file
}

/**
 * Object storage behind the gateway (MinIO / OSS / S3 — the frontend neither
 * knows nor cares). Uploads go out as multipart; the browser sets its own
 * boundary because `@aikitr/api-client` strips the Content-Type for FormData.
 */
export function createSelfhostedStorageService(context: SelfhostedContext): StorageService {
  const { http, config } = context

  return {
    async upload(input, ctx) {
      const form = new FormData()
      const blob = toBlob(input.file, input.contentType)
      form.append('file', blob, input.path.split('/').pop() ?? 'upload')
      form.append('bucket', input.bucket)
      form.append('path', input.path)
      form.append('upsert', String(input.upsert ?? false))
      if (input.metadata) form.append('metadata', JSON.stringify(input.metadata))

      input.onProgress?.(0)

      const dto = await call('storage.upload', () =>
        http.post<StoredFileDTO>('/files', form, {
          ...requestOptions(ctx),
          // `fetch` cannot report upload progress; pretending otherwise would
          // be a lie. Callers that need a real progress bar use XHR via a
          // custom HttpAdapter — the seam exists precisely for this.
          signal: input.signal ?? ctx?.signal,
          skipRetry: true,
          timeoutMs: 120_000,
        })
      )

      input.onProgress?.(100)
      return mapStoredFileDTO(dto, input.bucket)
    },

    async download(bucket, path, ctx) {
      return call('storage.download', () =>
        http.get<Blob>('/files/download', {
          ...requestOptions(ctx),
          query: { bucket, path },
          responseType: 'blob',
        })
      )
    },

    async remove(bucket, path, ctx) {
      await call('storage.remove', () =>
        http.delete<void>('/files', { ...requestOptions(ctx), query: { bucket, path } })
      )
    },

    getPublicUrl(bucket, path) {
      const base = config.baseUrl.replace(/\/+$/, '')
      return `${base}/files/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`
    },

    async createSignedUrl(options, ctx) {
      const response = await call('storage.createSignedUrl', () =>
        http.post<{ url: string }>(
          '/files/signed-url',
          {
            bucket: options.bucket,
            path: options.path,
            expiresInSeconds: options.expiresInSeconds,
            download: options.download,
          },
          requestOptions(ctx)
        )
      )
      return response.url
    },

    async list(query, ctx): Promise<Paginated<StoredFile>> {
      const limit = Math.min(Math.max(1, query.limit ?? 20), 100)
      const offset = Math.max(0, query.offset ?? 0)

      const response = await call('storage.list', () =>
        http.get<{ items: StoredFileDTO[]; total: number }>('/files', {
          ...requestOptions(ctx),
          query: compact({ bucket: query.bucket, prefix: query.prefix, limit, offset }),
        })
      )

      return {
        items: response.items.map((dto) => mapStoredFileDTO(dto, query.bucket)),
        pageInfo: buildPageInfo({
          page: Math.floor(offset / limit) + 1,
          pageSize: limit,
          total: response.total,
        }),
      }
    },
  }
}
