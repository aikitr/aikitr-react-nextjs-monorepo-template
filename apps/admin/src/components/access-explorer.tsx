'use client'

import { ROLE_PERMISSIONS, ROLE_RANK, useAuth } from '@aikitr/auth'
import type { PermissionKey, SystemRoleName } from '@aikitr/types'
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  PageHeader,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@aikitr/ui'
import { Check, Minus, ShieldAlert } from 'lucide-react'
import { useTranslations } from 'next-intl'
import * as React from 'react'

const ROLES = (Object.keys(ROLE_RANK) as SystemRoleName[]).sort(
  (a, b) => ROLE_RANK[a] - ROLE_RANK[b],
)

/**
 * A readable view of the client-side permission matrix.
 *
 * Two reasons this page exists:
 *
 *  1. Support: "why can't this user delete an order?" is answered in seconds.
 *  2. Honesty: it states plainly that the matrix is a *UX* concern and that the
 *     backend is the real authority. Teams that forget this ship 403s to users
 *     — or worse, assume the UI is the gate.
 */
export function AccessExplorer() {
  const t = useTranslations('access')
  const { role } = useAuth()

  const resources = React.useMemo(() => {
    const set = new Set<string>()
    for (const permissions of Object.values(ROLE_PERMISSIONS)) {
      for (const permission of permissions) set.add(permission.split(':')[0] as string)
    }
    return [...set].sort()
  }, [])

  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('subtitle')}
        actions={
          role ? (
            <Badge variant="secondary">{t('yourRole', { role })}</Badge>
          ) : (
            <Badge variant="outline">{t('noRole')}</Badge>
          )
        }
      />

      <Alert>
        <ShieldAlert aria-hidden="true" />
        <AlertTitle>{t('notice.title')}</AlertTitle>
        <AlertDescription>{t('notice.description')}</AlertDescription>
      </Alert>

      <Card>
        <CardHeader>
          <CardTitle>{t('matrix')}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('resource')}</TableHead>
                {ROLES.map((r) => (
                  <TableHead key={r} className="text-center capitalize">
                    {r}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {resources.map((resource) => (
                <TableRow key={resource}>
                  <TableCell className="font-medium capitalize">
                    {resource.replace('_', ' ')}
                  </TableCell>
                  {ROLES.map((r) => {
                    const granted = ROLE_PERMISSIONS[r].filter((permission: PermissionKey) =>
                      permission.startsWith(`${resource}:`),
                    )
                    const manages = granted.includes(`${resource}:manage` as PermissionKey)
                    return (
                      <TableCell key={r} className="text-center">
                        {granted.length === 0 ? (
                          <Minus
                            className="mx-auto size-4 text-muted-foreground"
                            aria-label={t('none')}
                          />
                        ) : manages ? (
                          <Badge variant="success" className="mx-auto">
                            {t('full')}
                          </Badge>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <Check className="size-3.5 text-success" aria-hidden="true" />
                            {granted
                              .map((permission) => permission.split(':')[1])
                              .join(' · ')}
                          </span>
                        )}
                      </TableCell>
                    )
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  )
}
