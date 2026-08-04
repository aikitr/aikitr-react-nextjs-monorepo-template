'use client'

import { useDebouncedValue } from '@aikitr/hooks'
import { useUsers } from '@aikitr/hooks/query'
import type { User } from '@aikitr/types'
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  DataTable,
  initialsFrom,
  Input,
  PageHeader,
} from '@aikitr/ui'
import type { ColumnDef, PaginationState } from '@tanstack/react-table'
import { useTranslations } from 'next-intl'
import * as React from 'react'

/**
 * A feature component with zero backend knowledge.
 *
 * `useUsers` → `services.user.list()` → whichever provider is configured.
 * Search and pagination are pushed to the server through the query object, so
 * the same component works against Supabase's `range()` and Spring's
 * `Pageable` without knowing either exists.
 */
export function UsersTable() {
  const t = useTranslations('users')
  const [search, setSearch] = React.useState('')
  const debouncedSearch = useDebouncedValue(search, 300)
  const [pagination, setPagination] = React.useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  })

  // Reset to the first page whenever the filter changes, or you land on an
  // empty page 4 of a 2-page result.
  React.useEffect(() => {
    setPagination((prev) => (prev.pageIndex === 0 ? prev : { ...prev, pageIndex: 0 }))
  }, [debouncedSearch])

  const query = useUsers({
    page: pagination.pageIndex + 1,
    pageSize: pagination.pageSize,
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
  })

  const columns = React.useMemo<Array<ColumnDef<User>>>(
    () => [
      {
        id: 'user',
        header: t('columns.user'),
        cell: ({ row }) => {
          const user = row.original
          return (
            <div className="flex items-center gap-3">
              <Avatar>
                {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt="" /> : null}
                <AvatarFallback>{initialsFrom(user.displayName ?? user.email)}</AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate font-medium">{user.displayName ?? '—'}</p>
                <p className="truncate text-xs text-muted-foreground">{user.email}</p>
              </div>
            </div>
          )
        },
      },
      {
        accessorKey: 'status',
        header: t('columns.status'),
        cell: ({ row }) => {
          const status = row.original.status
          return (
            <Badge
              variant={
                status === 'active' ? 'success' : status === 'suspended' ? 'destructive' : 'outline'
              }
            >
              {status}
            </Badge>
          )
        },
      },
      {
        accessorKey: 'emailVerified',
        header: t('columns.verified'),
        cell: ({ row }) => (row.original.emailVerified ? t('yes') : t('no')),
      },
    ],
    [t],
  )

  return (
    <div className="space-y-6">
      <PageHeader title={t('title')} description={t('description')} />

      <Input
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        placeholder={t('searchPlaceholder')}
        className="max-w-sm"
        aria-label={t('searchPlaceholder')}
      />

      <DataTable
        columns={columns}
        data={query.data?.items ?? []}
        isLoading={query.isPending}
        error={query.error}
        onRetry={() => void query.refetch()}
        emptyTitle={t('empty')}
        emptyDescription={t('emptyHint')}
        manualPagination
        pagination={pagination}
        onPaginationChange={setPagination}
        rowCount={query.data?.pageInfo.total ?? 0}
      />
    </div>
  )
}
