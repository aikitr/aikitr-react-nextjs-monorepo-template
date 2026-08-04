'use client'

import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query'

import { useServices } from '@aikitr/services/react'
import type { ServiceError } from '@aikitr/services-core'
import type { StoredFile, UploadFileInput } from '@aikitr/types'

import { queryKeys } from './query-keys'

export function useUploadFile(): UseMutationResult<StoredFile, ServiceError, UploadFileInput> {
  const services = useServices()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: UploadFileInput) => services.storage.upload(input),
    onSuccess: (file) => {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.storage.list(file.bucket),
      })
    },
  })
}

export function useDeleteFile(): UseMutationResult<
  void,
  ServiceError,
  { bucket: StoredFile['bucket']; path: string }
> {
  const services = useServices()
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ bucket, path }) => services.storage.remove(bucket, path),
    onSuccess: (_data, { bucket }) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.storage.list(bucket) })
    },
  })
}
