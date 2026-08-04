import type { StorageService } from '@aikitr/services-core'
import type { StoredFile, UUID } from '@aikitr/types'
import { createId } from '@aikitr/utils'

import type { MockStore } from './store'
import { guardAborted, notFound, paginate, withLatency } from './support'

const MOCK_CDN = 'https://mock-cdn.aikitr.dev'

async function toBlob(file: Blob | File | ArrayBuffer): Promise<Blob> {
  return file instanceof Blob ? file : new Blob([file])
}

export function createMockStorageService(store: MockStore, latencyMs: number): StorageService {
  const keyOf = (bucket: string, path: string): string => `${bucket}/${path}`

  return {
    async upload(input, context) {
      guardAborted(context)
      const blob = await toBlob(input.file)
      const key = keyOf(input.bucket, input.path)

      // Simulate progress so UI code can be exercised without a real network.
      input.onProgress?.(0)
      store.files.set(key, {
        blob,
        size: blob.size,
        mimeType: input.contentType ?? blob.type ?? 'application/octet-stream',
      })
      input.onProgress?.(100)

      const stored: StoredFile = {
        id: createId() as UUID,
        bucket: input.bucket,
        path: input.path,
        name: input.path.split('/').pop() ?? input.path,
        mimeType: input.contentType ?? blob.type ?? 'application/octet-stream',
        sizeInBytes: blob.size,
        checksum: null,
        uploadedBy: store.session?.user.id ?? null,
        createdAt: new Date().toISOString(),
        metadata: input.metadata ?? {},
      }
      return withLatency(stored, context, latencyMs)
    },

    async download(bucket, path, context) {
      guardAborted(context)
      const entry = store.files.get(keyOf(bucket, path))
      if (!entry) throw notFound('File')
      return withLatency(entry.blob, context, latencyMs)
    },

    async remove(bucket, path, context) {
      guardAborted(context)
      if (!store.files.delete(keyOf(bucket, path))) throw notFound('File')
      await withLatency(undefined, context, latencyMs)
    },

    getPublicUrl(bucket, path) {
      return `${MOCK_CDN}/${bucket}/${path}`
    },

    async createSignedUrl(options, context) {
      guardAborted(context)
      const expiresAt = Date.now() + options.expiresInSeconds * 1000
      return withLatency(
        `${MOCK_CDN}/${options.bucket}/${options.path}?token=mock&expires=${expiresAt}`,
        context,
        latencyMs
      )
    },

    async list(query, context) {
      guardAborted(context)
      const prefix = keyOf(query.bucket, query.prefix ?? '')
      const items: StoredFile[] = [...store.files.entries()]
        .filter(([key]) => key.startsWith(prefix))
        .map(([key, entry]) => ({
          id: createId() as UUID,
          bucket: query.bucket,
          path: key.slice(query.bucket.length + 1),
          name: key.split('/').pop() ?? key,
          mimeType: entry.mimeType,
          sizeInBytes: entry.size,
          checksum: null,
          uploadedBy: null,
          createdAt: new Date().toISOString(),
          metadata: {},
        }))

      return withLatency(paginate(items, 1, query.limit ?? 20), context, latencyMs)
    },
  }
}
