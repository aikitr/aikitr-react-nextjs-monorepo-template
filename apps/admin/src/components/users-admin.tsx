'use client'

import { Authorized, RequirePermission } from '@aikitr/auth'
import { useDebouncedValue, useDeleteUser, useUsers } from '@aikitr/hooks'
import { ServiceError } from '@aikitr/services-core'
import type { UserStatus } from '@aikitr/types'
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  ErrorState,
  Input,
  PageHeader,
} from '@aikitr/ui'
import type {
  CellContext,
  ColumnDef,
  PaginationState,
  SortingState,
  Table as TanStackTable,
} from '@tanstack/react-table'
import { Trash2, UserPlus } from 'lucide-react'
import { useFormatter, useTranslations } from 'next-intl'
import * as React from 'react'

import type { AdminUser } from '~/lib/services'

import { CreateUserDialog } from './create-user-dialog'

const STATUS_VARIANT: Record<UserStatus, 'success' | 'secondary' | 'warning' | 'destructive'> = {
  active: 'success',
  invited: 'secondary',
  suspended: 'warning',
  deleted: 'destructive',
}

/**
 * Spring Boot serialises `status` as a bare string — its enum is not part of
 * the wire contract, so the console can be handed a value it has never heard
 * of the moment the backend ships a new one.
 *
 * The old code hid this behind a shared `User` type that *claimed* the field
 * was a four-value union. That claim was never checked at runtime: an unknown
 * status produced `STATUS_VARIANT[unknown] === undefined`, a badge silently
 * rendered with the default variant, and `t('status.<unknown>')` threw or
 * printed a raw key. Now the widening is visible in the type system and we
 * handle it deliberately.
 */
function isKnownStatus(raw: string): raw is UserStatus {
  return Object.hasOwn(STATUS_VARIANT, raw)
}

/**
 * Closures the table cells need but cannot capture themselves. Cells are
 * hoisted to module scope (so ESLint's no-unstable-nested-components stays
 * quiet) and reach these through TanStack's `table.options.meta` — the
 * idiomatic way to hand a table per-row callbacks without redefining columns
 * on every render.
 */
interface UsersAdminMeta {
  t: ReturnType<typeof useTranslations>
  format: ReturnType<typeof useFormatter>
  onDeleteUser: (user: AdminUser) => void
  search: string
  onSearchChange: (value: string) => void
  searchPlaceholder: string
}

function UsersNameCell({ row }: CellContext<AdminUser, unknown>) {
  const user = row.original
  return (
    <div className="min-w-0">
      <p className="truncate font-medium">{user.displayName ?? '—'}</p>
      <p className="truncate text-xs text-muted-foreground">{user.email}</p>
    </div>
  )
}

function UsersStatusCell({ row, table }: CellContext<AdminUser, unknown>) {
  const meta = table.options.meta as UsersAdminMeta
  const status = row.original.status
  // Unknown statuses are shown verbatim in a neutral badge rather than
  // being dropped or mislabelled — an operator seeing "pending_review"
  // can act on it; an operator seeing a blank cell files a bug.
  return isKnownStatus(status) ? (
    <Badge variant={STATUS_VARIANT[status]}>{meta.t(`status.${status}`)}</Badge>
  ) : (
    <Badge variant="outline">{status}</Badge>
  )
}

function UsersCreatedCell({ row, table }: CellContext<AdminUser, unknown>) {
  const meta = table.options.meta as UsersAdminMeta
  return (
    <span className="text-sm text-muted-foreground">
      {meta.format.dateTime(new Date(row.original.createdAt), 'short')}
    </span>
  )
}

function UsersActionsCell({ row, table }: CellContext<AdminUser, unknown>) {
  const meta = table.options.meta as UsersAdminMeta
  // Disabled rather than hidden: the operator should know the action
  // exists and that their role is what is blocking it.
  return (
    <Authorized permission="user:delete">
      {(allowed) => (
        <Button
          variant="ghost"
          size="icon"
          aria-label={meta.t('actions.delete')}
          disabled={!allowed}
          onClick={() => meta.onDeleteUser(row.original)}
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </Button>
      )}
    </Authorized>
  )
}

function UsersToolbar(table: TanStackTable<AdminUser>) {
  const meta = table.options.meta as UsersAdminMeta
  return (
    <Input
      value={meta.search}
      onChange={(event) => meta.onSearchChange(event.target.value)}
      placeholder={meta.searchPlaceholder}
      aria-label={meta.searchPlaceholder}
      className="max-w-xs"
    />
  )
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
 *
 * The row type is `AdminUser` (= the selfhosted `UserDTO`), resolved from this
 * app's `AppUserRegistry` augmentation in `~/lib/services`. `useUsers()` is the
 * same shared hook the portal calls, but here it is typed as the shape Spring
 * Boot actually returns — no lowest-common-denominator `User`, no cast.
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
  const [pendingDelete, setPendingDelete] = React.useState<AdminUser | null>(null)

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

  const columns = React.useMemo<Array<ColumnDef<AdminUser, unknown>>>(
    () => [
      {
        id: 'displayName',
        accessorFn: (row) => row.displayName ?? row.email,
        header: t('columns.name'),
        cell: UsersNameCell,
      },
      {
        id: 'status',
        accessorKey: 'status',
        header: t('columns.status'),
        enableSorting: false,
        cell: UsersStatusCell,
      },
      {
        id: 'createdAt',
        accessorKey: 'createdAt',
        header: t('columns.created'),
        cell: UsersCreatedCell,
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: UsersActionsCell,
      },
    ],
    [t],
  )

  const meta: UsersAdminMeta = {
    t,
    format,
    onDeleteUser: setPendingDelete,
    search,
    onSearchChange: setSearch,
    searchPlaceholder: t('searchPlaceholder'),
  }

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

      <DataTable<AdminUser, unknown>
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
        meta={meta}
        toolbar={UsersToolbar}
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
