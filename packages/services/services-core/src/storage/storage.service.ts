import type {
  ListFilesQuery,
  Paginated,
  SignedUrlOptions,
  StorageBucket,
  StoredFile,
  UploadFileInput,
} from '@aikitr/types'

import type { RequestContext } from '../context'

export interface StorageService {
  upload: (input: UploadFileInput, context?: RequestContext) => Promise<StoredFile>

  download: (bucket: StorageBucket, path: string, context?: RequestContext) => Promise<Blob>

  remove: (bucket: StorageBucket, path: string, context?: RequestContext) => Promise<void>

  /** Synchronous because it is pure string building for public buckets. */
  getPublicUrl: (bucket: StorageBucket, path: string) => string

  createSignedUrl: (options: SignedUrlOptions, context?: RequestContext) => Promise<string>

  list: (query: ListFilesQuery, context?: RequestContext) => Promise<Paginated<StoredFile>>
}
