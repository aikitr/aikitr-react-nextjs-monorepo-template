'use client'

import { Authorized, RequirePermission } from '@aikitr/auth'
import { useDebouncedValue, useDeleteUser, useUsers } from '@aikitr/hooks'
import { ServiceError } from '@aikitr/services-core'
import type { User, UserStatus } from '@aikitr/types'
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  ErrorState,
  Input,
  PageHeader,
} from '@aikitr/ui'
import type { ColumnDef, PaginationState, SortingState } from '@tanstack/react-table'
import { Trash2, UserPlus } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import * as React from 'react'

import { CreateUserDialog } from './create-user-dialog'

const STATUS_VARIANT: Record<UserStatus, 'success' | 'secondary' | 'warning' | 'destructive'> = {
  active: 'success',
  invited: 'secondary',
  suspended: 'warning',
  deleted: 'destructive',
}

/**
 * The back-office user list.
 *
 * Compare with `apps/portal/src/components/users-table.tsx`: same hook, same
 * `DataTable`, same pagination wiring — but this one talks to Spring Boot and
 * the portal talks to Supabase. Neither file knows.
 *
 * Server-side pagination and sorting: the table is a pure renderer and the
 * query hook owns the fetch, which is the only arrangement that survives a
 * table with a million rows.
 */
export function UsersAdmin() {
  const t = useTranslations('users')
  const format = useFormatter()

  const [search, setSearch] = React.useState('')
  const debouncedSearch = useDebouncedValue(search, 300)
  const [sorting, setSorting] = React.useState<SortingState>([
    { id: 'createdAt', desc: true },
  ])
  const [pagination, setPagination] = React.useState<PaginationState>({
    pageIndex: 0,
    pageSize: 10,
  })
  const [pendingDelete, setPendingDelete] = React.useState<User | null>(null)

  // Any change to the filters must reset to page 1, otherwise a narrower search
  // lands the operator on an empty page 7 and looks like a bug.
  React.useEffect(() => {
    setPagination((current) => ({ ...current, pageIndex: 0 }))
  }, [debouncedSearch])

  const query = useUsers({
    page: pagination.pageIndex + 1,
    pageSize: pagination.pageSize,
    ...(debouncedSearch ? { search: debouncedSearch } : {}),
    sort: sorting.map((entry) => ({
      field: entry.id as 'createdAt' | 'email' | 'displayName' | 'lastSignInAt' | 'updatedAt',
      direction: entry.desc ? ('desc' as const) : ('asc' as const),
    })),
  })

  const deleteUser = useDeleteUser()

  const columns = React.useMemo<Array<ColumnDef<User, unknown>>>(
    () => [
      {
        id: 'displayName',
        accessorFn: (row) => row.displayName ?? row.email,
        header: t('columns.name'),
        cell: ({ row }) => (
          <div className="min-w-0">
            <p className="truncate font-medium">{row.original.displayName ?? '—'}</p>
            <p className="truncate text-xs text-muted-foreground">{row.original.email}</p>
          </div>
        ),
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: t('columns.status'),
        enableSorting: false,
        cell: ({ row }) => (
          <Badge variant={STATUS_VARIANT[row.original.status]}>
            {t(`status.${row.original.status}`)}
          </Badge>
        ),
      },
      {
        id: 'createdAt',
        accessorKey: 'createdAt',
        header: t('columns.created'),
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground">
            {format.dateTime(new Date(row.original.createdAt), 'short')}
          </span>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          // Disabled rather than hidden: the operator should know the action
          // exists and that their role is what is blocking it.
          <Authorized permission="user:delete">
            {(allowed) => (
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('actions.delete')}
                disabled={!allowed}
                onClick={() => setPendingDelete(row.original)}
              >
                <Trash2 className="size-4" aria-hidden="true" />
              </Button>
            )}
          </Authorized>
        ),
      },
    ],
    [t, format],
  )

  return (
    <RequirePermission
      permission="user:read"
      fallback={<ErrorState error={ServiceError.forbidden(t('forbidden'))} />}
    >
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          <Authorized permission="user:create">
            {(allowed) =>
              allowed ? (
                <CreateUserDialog
                  trigger={
                    <Button size="sm">
                      <UserPlus className="size-4" aria-hidden="true" />
                      {t('actions.create')}
                    </Button>
                  }
                />
              ) : null
            }
          </Authorized>
        }
      />

      <DataTable<User, unknown>
        columns={columns}
        data={query.data?.items ?? []}
        isLoading={query.isPending}
        error={query.error}
        onRetry={() => void query.refetch()}
        emptyTitle={t('empty.title')}
        emptyDescription={t('empty.description')}
        manualPagination
        manualSorting
        rowCount={query.data?.pageInfo.total ?? 0}
        pagination={pagination}
        onPaginationChange={setPagination}
        sorting={sorting}
        onSortingChange={setSorting}
        getRowId={(row) => row.id}
        toolbar={() => (
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('searchPlaceholder')}
            aria-label={t('searchPlaceholder')}
            className="max-w-xs"
          />
        )}
      />

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
        destructive
        title={t('deleteDialog.title')}
        description={t('deleteDialog.description', {
          name: pendingDelete?.displayName ?? pendingDelete?.email ?? '',
        })}
        confirmLabel={t('actions.delete')}
        onConfirm={async () => {
          if (!pendingDelete) return
          // Errors propagate: ConfirmDialog keeps itself open on rejection so
          // the operator does not lose context.
          await deleteUser.mutateAsync(pendingDelete.id)
          setPendingDelete(null)
        }}
      />

      {deleteUser.error ? <ErrorState error={deleteUser.error} /> : null}
    </RequirePermission>
  )
}
