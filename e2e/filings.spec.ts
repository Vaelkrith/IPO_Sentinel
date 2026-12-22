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
  await gmp.scrollIntoViewIfNeeded()
  await expect(gmp).toBeInViewport({ ratio: 1 })
  await expect(table.locator('.gmp-quote').first()).toBeVisible()
  await expect(table.locator('tbody tr').first()).toContainText('Closed')
  await expect(table.getByText('Krishna Buildspace')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await table.getByText('Krishna Buildspace').click()
  await expect(page.getByText('₹14,960')).toBeVisible()
  await expect(page.locator('.premium-detail')).toContainText('Unavailable')
  await expect(page.locator('.premium-detail .feed-check')).toHaveCount(3)
  await expect(page.getByRole('link', { name: /Red herring prospectus/ })).toHaveAttribute(
    'href',
    /www\.sebi\.gov\.in\/filings\//,
  )
  await expect(page.getByRole('link', { name: /Price band notice/ })).toHaveAttribute(
    'href',
    /krishna\.build\//,
  )
})

test('separate provider amounts, timestamps and disclosure on a synthetic filing', async ({ page }) => {
  const time = '2026-12-21T11:30:00Z'
  await page.clock.setFixedTime(new Date(time))
  const fixture = await (await page.request.get('/api/state')).json()
  const sample = publicIssue({
    id: 'test',
    name: 'Example Industries',
    category: 'Mainboard',
    sector: 'Synthetic test',
    high: 10000,
    low: 9500,
    open: '2026-12-21T04:30:00Z',
    close: '2026-12-23T11:30:00Z',
    filingUrl: 'https://example.invalid/filing',
    observed: time,
    first: time,
    source: 'Approved public summary',
    g: [],
    s: [],
    fin: [],
    docs: [],
    displayQuotes: [1200, 1550, 0].map((gmp, n) => ({
      source: 'Test source ' + (n + 1),
      at: new Date(Date.parse(time) - 60000 * n).toISOString(),
      gmp,
      disputed: false,
    })),
  })
  await page.route('**/api/state', (route) =>
    route.fulfill({ json: { ...fixture, limited: true, demo: true, ipos: [sample] } }),
  )
  await page.goto('/')
  const board = page.locator('.tracker')
  await expect(board.locator('.gmp-quote b')).toHaveText(['₹12', '₹15.5', '₹0'])
  await board.getByRole('button', { name: /View GMP sources for Example Industries/ }).click()
  const panel = page.locator('.premium-detail')
  await expect(panel.locator('.quote-line')).toHaveCount(3)
  await expect(panel.locator('.quote-line').nth(1)).toContainText('Test source 2')
  await expect(panel.locator('.quote-line').nth(1)).toContainText('16:59 IST')
  await expect(panel.locator('.quote-line').nth(1)).toContainText('+15.5%')
  await expect(panel).toContainText('Quotes differ by ₹15.5')
  await expect(panel).toContainText('IPO Sentinel does not verify')
  await page.setViewportSize({ width: 375, height: 850 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375)
  await page.goto('/calculators?ipo=test')
  await expect(page.getByText(/GMP quotes differ/)).toBeVisible()
  const change = page.getByLabel(/Assumed price change/)
  await expect(change).toHaveValue('')
  await expect(page.getByText('Listing scenarios')).toHaveCount(0)
  await change.fill('0')
  await expect(page.getByText('Listing scenarios')).toBeVisible()
})
