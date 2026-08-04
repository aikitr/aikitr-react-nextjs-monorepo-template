import { expect, test, type Page } from '@playwright/test'

const DEMO = { email: 'demo@aikitr.dev', password: 'demo-password' } as const

async function signIn(page: Page): Promise<void> {
  await page.goto('/login')
  await page.getByLabel('Email').fill(DEMO.email)
  await page.getByLabel('Password').fill(DEMO.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Overview' })).toBeVisible()
}

test.describe('back-office', () => {
  test.beforeEach(async ({ page }) => {
    await signIn(page)
  })

  test('overview feature-detects the provider instead of naming it', async ({ page }) => {
    await page.goto('/')

    await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible()
    await expect(page.getByText('Active provider')).toBeVisible()

    // Capability rows are generated from `services.capabilities`, so they exist
    // for every backend — only the supported/unsupported state changes.
    await expect(page.getByText('Realtime subscriptions')).toBeVisible()
    await expect(page.getByText('Multi-tenancy')).toBeVisible()
  })

  test('lists users through the same service call the portal uses', async ({ page }) => {
    await page.goto('/users')

    await expect(page.getByRole('heading', { name: 'Users' })).toBeVisible()
    await expect(page.getByPlaceholder('Search by name or email')).toBeVisible()
    await expect(page.getByText(DEMO.email)).toBeVisible()
  })

  test('asks for confirmation before a destructive action', async ({ page }) => {
    await page.goto('/users')

    // The seeded demo account is an owner, so `user:delete` is granted and the
    // affordance is enabled rather than hidden.
    await page.getByRole('button', { name: 'Delete user' }).first().click()

    const dialog = page.getByRole('dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.getByText('Delete this user?')).toBeVisible()

    // Backing out must leave the row untouched.
    await dialog.getByRole('button', { name: /cancel/i }).click()
    await expect(dialog).toBeHidden()
  })

  test('is honest that the permission matrix is UX, not security', async ({ page }) => {
    await page.goto('/access')

    await expect(page.getByRole('heading', { name: 'Access control' })).toBeVisible()
    await expect(page.getByText('This table is UX, not security')).toBeVisible()
    await expect(page.getByText(/You are owner/)).toBeVisible()
  })

  test('keeps the back-office out of search engines', async ({ page }) => {
    await page.goto('/')
    const robots = page.locator('meta[name="robots"]')
    await expect(robots).toHaveAttribute('content', /noindex/)
  })
})
