'use client'

import { useDebouncedValue } from '@aikitr/hooks'
import { useUsers } from '@aikitr/hooks/query'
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
import type { CellContext, ColumnDef, PaginationState } from '@tanstack/react-table'
import { useTranslations } from 'next-intl'
import * as React from 'react'

import type { PortalUser } from '~/lib/services'

/**
 * Closures the cells need but cannot capture at module scope. Cells are hoisted
 * out of the component body (so ESLint's no-unstable-nested-components stays
 * quiet) and read these through TanStack's `table.options.meta`.
 */
interface PortalUsersMeta {
  t: ReturnType<typeof useTranslations>
}

function PortalUserCell({ row }: CellContext<PortalUser, unknown>) {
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
}

function PortalStatusCell({ row }: CellContext<PortalUser, unknown>) {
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
}

function PortalVerifiedCell({ row, table }: CellContext<PortalUser, unknown>) {
  const meta = table.options.meta as PortalUsersMeta
  return meta.t(row.original.emailVerified ? 'yes' : 'no')
}

/**
 * A feature component with zero backend *plumbing* knowledge.
 *
 * `useUsers` → `services.user.list()` → the provider this app is pinned to.
 * Search and pagination are pushed to the server through the query object, so
 * the component neither builds a Supabase `range()` nor a Spring `Pageable`.
 *
 * What it does know is the shape of a row: `PortalUser`, which resolves from
 * this app's `AppUserRegistry` augmentation to Supabase's `UserProfile`. That
 * is deliberate. A UI has to render concrete fields, and pretending the row is
 * a lowest-common-denominator `User` would both hide the profile fields this
 * app is entitled to (`bio`, `jobTitle`, …) and let a future backend swap pass
 * type-check while silently breaking every cell.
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

  const columns = React.useMemo<Array<ColumnDef<PortalUser>>>(
    () => [
      {
        id: 'user',
        header: t('columns.user'),
        cell: PortalUserCell,
      },
      {
        accessorKey: 'status',
        header: t('columns.status'),
        cell: PortalStatusCell,
      },
      {
        accessorKey: 'emailVerified',
        header: t('columns.verified'),
        cell: PortalVerifiedCell,
      },
    ],
    [t],
  )

  const meta: PortalUsersMeta = { t }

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
        meta={meta}
      />
    </div>
  )
}
