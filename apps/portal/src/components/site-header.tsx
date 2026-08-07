'use client'

import { useAuth } from '@aikitr/auth'
import {
  Avatar,
  AvatarFallback,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  initialsFrom,
} from '@aikitr/ui'
import { LogOut, User } from 'lucide-react'
import { useTranslations } from 'next-intl'

import { Link, usePathname, useRouter } from '~/i18n/routing'
import { LocaleSwitcher } from './locale-switcher'

export function SiteHeader() {
  const t = useTranslations('nav')
  const { isAuthenticated, isLoading, user, logout } = useAuth()
  const router = useRouter()
  const pathname = usePathname()

  return (
    <header className="border-b border-border">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-4 px-4">
        <Link href="/" className="font-semibold tracking-tight">
          Aikitr
        </Link>

        <nav className="flex items-center gap-1 text-sm">
          <Button asChild variant={pathname === '/' ? 'secondary' : 'ghost'} size="sm">
            <Link href="/">{t('home')}</Link>
          </Button>
          <Button asChild variant={pathname === '/users' ? 'secondary' : 'ghost'} size="sm">
            <Link href="/users">{t('users')}</Link>
          </Button>
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <LocaleSwitcher />

          {isLoading ? null : isAuthenticated ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label={t('account')}>
                  <Avatar>
                    <AvatarFallback>
                      {initialsFrom(user?.displayName ?? user?.email)}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="truncate font-normal text-muted-foreground">
                  {user?.email}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/profile">
                    <User />
                    {t('profile')}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem
                  variant="destructive"
                  onSelect={() => {
                    void logout().then(() => router.push('/'))
                  }}
                >
                  <LogOut />
                  {t('signOut')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button asChild size="sm">
              <Link href="/login">{t('signIn')}</Link>
            </Button>
          )}
        </div>
      </div>
    </header>
  )
}
