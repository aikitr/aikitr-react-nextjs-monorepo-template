'use client'

import { useAuth } from '@aikitr/auth'
import {
  Avatar,
  AvatarFallback,
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  initialsFrom,
  cn,
} from '@aikitr/ui'
import { KeyRound, LayoutDashboard, LogOut, Users } from 'lucide-react'
import { useTranslations } from 'next-intl'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import type { ReactNode } from 'react'

const NAV = [
  { href: '/', labelKey: 'nav.overview', icon: LayoutDashboard },
  { href: '/users', labelKey: 'nav.users', icon: Users },
  { href: '/access', labelKey: 'nav.access', icon: KeyRound },
] as const

/**
 * Persistent chrome for the back-office.
 *
 * Deliberately *not* a route group with its own layout: the shell has to render
 * on `/login` too (minus the nav), and one component with a boolean is easier
 * to reason about than two nearly-identical layouts.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const t = useTranslations()
  const pathname = usePathname()
  const router = useRouter()
  const { user, role, isAuthenticated, logout } = useAuth()

  const onLoginRoute = pathname === '/login'

  if (onLoginRoute) {
    return <main className="grid min-h-dvh place-items-center p-6">{children}</main>
  }

  return (
    <div className="flex min-h-dvh">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-border bg-background md:flex">
        <div className="flex h-14 items-center gap-2 border-b border-border px-4">
          <span className="font-semibold tracking-tight">Aikitr Admin</span>
          <Badge variant="outline" className="text-[10px] uppercase">
            {t('shell.internal')}
          </Badge>
        </div>

        <nav className="flex-1 space-y-1 p-3" aria-label={t('shell.primaryNav')}>
          {NAV.map(({ href, labelKey, icon: Icon }) => {
            const active = href === '/' ? pathname === '/' : pathname.startsWith(href)
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors',
                  active
                    ? 'bg-accent font-medium text-accent-foreground'
                    : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground',
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
                {t(labelKey)}
              </Link>
            )
          })}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-end gap-3 border-b border-border bg-background px-4">
          {isAuthenticated && user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="gap-2 px-2">
                  <Avatar className="size-7">
                    <AvatarFallback>{initialsFrom(user.displayName ?? user.email)}</AvatarFallback>
                  </Avatar>
                  <span className="hidden text-sm sm:inline">
                    {user.displayName ?? user.email}
                  </span>
                  {role ? (
                    <Badge variant="secondary" className="hidden text-[10px] sm:inline-flex">
                      {role}
                    </Badge>
                  ) : null}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate font-normal text-muted-foreground">
                  {user.email}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    void logout().then(() => router.push('/login'))
                  }}
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  {t('shell.signOut')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button size="sm" onClick={() => router.push('/login')}>
              {t('shell.signIn')}
            </Button>
          )}
        </header>

        <main className="min-w-0 flex-1 p-6">
          <div className="mx-auto max-w-5xl space-y-6">{children}</div>
        </main>
      </div>
    </div>
  )
}
