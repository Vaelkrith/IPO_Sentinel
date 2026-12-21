import { test, expect } from '@playwright/test'
test('account, verification, sign-in, alerts, delivery and isolation', async ({ page }) => {
  const email = 'sentinel' + Date.now() + '@example.invalid',
    password = 'synthetic-password'
  await page.goto('/settings')
  await page.getByText('Sign in or register').click()
  await page.getByText('Create an account').click()
  const fill = async () => {
    await page.getByLabel('Email address').fill(email)
    await page.getByLabel('Password', { exact: true }).fill(password)
  }
  await fill()
  await page.getByRole('button', { name: 'Create account', exact: true }).click()
  const code = await page.getByTestId('code').innerText()
  await page.getByLabel('Verification code').fill(code)
  await page.getByRole('button', { name: 'Verify email' }).click()
  await expect(page.getByText('Sign out')).toBeVisible()
  await page.getByText('Sign out').click()
  await page.getByText('Sign in or register').click()
  await fill()
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByText('Sign out')).toBeVisible()
  await page.getByRole('navigation').getByText('Alerts').click()
  await page.getByText('Create alert').click()
  await page.getByLabel('Alert name').fill('Strong bids')
  await page.getByText('Add condition').click()
  await page.getByText('Enable emails in the local demo inbox').click()
  await page.getByText('Save alert').click()
  await expect(page.getByText('Strong bids')).toBeVisible()
  await page.getByText('Disable', { exact: true }).click()
  await expect(page.getByText('Enable', { exact: true })).toBeVisible()
  await page.getByText('Test email', { exact: true }).click()
  await expect(page.locator('summary')).toContainText('captured')
  await page.reload()
  await expect(page.getByText('Strong bids')).toBeVisible()
  await page.goto('/settings')
  await page.getByText('Sign out').click()
  await expect(page.getByText('Sign in or register')).toBeVisible()
  await page.goto('/alerts')
  await expect(page.getByText('My alerts')).toBeVisible()
  await expect(page.getByText('Strong bids')).toHaveCount(0)
})
test('dashboard, watchlist and navigation', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByText(/Demo data ·/).first()).toBeVisible()
  await page.getByRole('button', { name: 'Watch NovaPay Technologies' }).click()
  await expect(page.getByRole('button', { name: 'Remove NovaPay Technologies' })).toBeVisible()
  await page.getByRole('navigation').getByText('Watchlist').click()
  await expect(page.getByText('NovaPay Technologies')).toBeVisible()
  await page.getByText('NovaPay Technologies').click()
  await expect(page.getByText('Issue details')).toBeVisible()
  await page.getByLabel('Metric', { exact: true }).selectOption('Demand')
  await page.getByText('Ask', { exact: true }).click()
  await expect(page.getByText(/Local evidence search/)).toBeVisible()
  await page.getByText('Calculate returns').click()
  await expect(page.getByText('Listing scenarios')).toBeVisible()
  await page.getByLabel('Number of lots').fill('2')
  await expect(page.getByText('₹29,760')).toBeVisible()
})
test('application editing, theme, histories and mobile views', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/portfolio')
  await page.getByText('Add application').click()
  await page.getByText('Save application').click()
  await expect(page.getByText('Pending')).toBeVisible()
  await page.getByLabel('Edit application').click()
  await page.getByLabel('Allotment', { exact: true }).selectOption('Allotted')
  await page.getByLabel('Shares allotted').fill('46')
  await page.getByLabel('Shares sold').fill('20')
  await page.getByLabel('Selling price ₹').fill('400')
  await page.getByText('Save application').click()
  await expect(page.getByText('₹1,500').first()).toBeVisible()
  await page.getByLabel('Switch theme').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.setViewportSize({ width: 375, height: 810 })
  for (const path of [
    '/',
    '/ipos',
    '/calendar',
    '/watchlist',
    '/alerts',
    '/ipo/demo-01',
    '/learn',
    '/settings',
    '/analytics',
    '/compare',
    '/portfolio',
    '/pricing',
    '/calculators',
    '/about',
  ]) {
    await page.goto(path)
    await expect(page.locator('h1').first()).toBeVisible()
    expect(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth), path).toBe(true)
  }
  expect(errors).toEqual([])
})
test('CSRF and restricted routes fail closed', async ({ request }) => {
  expect((await request.post('/api/guest', { data: {} })).status()).toBe(403)
  expect((await request.get('/api/cron')).status()).toBe(401)
  expect(
    (
      await request.post('/api/admin', {
        headers: { Origin: 'http://localhost:3400', 'X-Sentinel': '1' },
        data: {},
      })
    ).status(),
  ).toBe(401)
})
