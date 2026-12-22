import { expect, test } from '@playwright/test'
import { publicIssue } from '../lib/filings'
import filings from '../supabase/filings.json'

test('filings remain visible at the end of bidding, including on mobile', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-21T13:45:00Z'))
  const fixture = await (await page.request.get('/api/state')).json()
  const ipos = filings
    .filter((r) => r.profile.open.startsWith('2026-12-'))
    .slice(0, 10)
    .map(({ at, profile }) =>
      publicIssue({
        ...profile,
        category: 'Mainboard',
        source: 'Approved public summary',
        observed: at,
        first: at,
        g: [],
        s: [],
        docs: [],
        fin: [],
      }),
    )
  await page.route('**/api/state', (route) =>
    route.fulfill({ json: { ...fixture, ipos, limited: true, demo: false } }),
  )
  await page.goto('/')
  const table = page.locator('.tracker')
  const gmp = table.getByRole('columnheader', { name: /GMP/ })
  await expect(gmp).toBeVisible()
  await expect(table.locator('.gmp-quote').first()).toHaveText('—')
  await expect(table.getByRole('link', { name: /SEBI advisory/ })).toHaveAttribute(
    'href',
    /sebi.gov.in.*106308.html/,
  )
  await expect(table.locator('tbody tr').first()).toContainText('Anjali LabTech')
  await expect(table.getByRole('button', { name: /^All 10/ })).toBeVisible()
  await expect(table.getByText('Krishna Buildspace')).toBeVisible()
  await page.clock.setFixedTime(new Date('2026-12-21T09:00:00Z'))
  await page.reload()
  await expect(table.locator('tr').filter({ hasText: 'Carlsberg India' })).toContainText('Open')
  await page.clock.setFixedTime(new Date('2026-12-25T13:00:00Z'))
  await page.reload()
  await expect(table.locator('tbody tr')).toHaveCount(7)
  await table.getByRole('button', { name: 'Open', exact: true }).click()
  await table.getByText('Show all 10 IPOs').click()
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(gmp).toBeInViewport({ ratio: 1 })
  await expect(table.locator('.gmp-quote').first()).toBeVisible()
  await expect(table.locator('tbody tr').first()).toContainText('Closed')
  await expect(table.getByText('Krishna Buildspace')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await table.getByText('Krishna Buildspace').click()
  await expect(page.getByText('₹14,960')).toBeVisible()
  await expect(page.locator('.premium-detail')).toContainText('Unavailable')
  await expect(page.getByRole('link', { name: /Red herring prospectus/ })).toHaveAttribute(
    'href',
    /www\.sebi\.gov\.in\/filings\//,
  )
  await expect(page.getByRole('link', { name: /Price band notice/ })).toHaveAttribute(
    'href',
    /krishna\.build\//,
  )
})
