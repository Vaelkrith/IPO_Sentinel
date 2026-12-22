import { afterEach, it, expect, vi } from 'vitest'
import { currentGmp, sourceQuotes } from '../lib/filings'
import { premiumReader } from '../lib/public-premiums'
import type { IPO } from '../lib/model'

const now = Date.now()
const at = (age = 0) => new Date(now - age).toISOString()
const ipo: IPO = {
  id: 'test',
  name: 'Synthetic',
  source: 'Test',
  category: 'Mainboard',
  observed: at(),
  first: at(),
  high: 10000,
  g: [],
  s: [],
  fin: [],
  docs: [],
}
const quote = (source: string, gmp: number, age = 0) => ({ source, gmp, disputed: false, at: at(age) })
const settings = ['A', 'B', 'C'].map((name) => ({
  name,
  url: 'https://' + name + '.example.invalid/latest',
  key: 'private-test-key',
}))
afterEach(() => vi.unstubAllGlobals())

it('compares the newest observation per publisher without averaging or double counting', () => {
  const i = {
    ...ipo,
    g: [
      quote('A', 0),
      quote('b', 100, 100),
      quote('C', -150, 300),
      quote(' D ', 300, 500),
      quote(' B ', 400, 600),
    ],
  }
  expect(sourceQuotes(i, now).map((q) => q.gmp)).toEqual([0, 100, -150])
  expect(currentGmp(i, now)).toBeUndefined()
  expect(sourceQuotes({ ...i, listed: true }, now)).toEqual([])
  expect(sourceQuotes({ ...ipo, g: [quote('A', 10), quote('a', 15)] }, now)).toEqual([])
  expect(
    sourceQuotes({ ...ipo, g: [quote('a', 10, 100), { ...quote('a', 11), disputed: true }] }, now),
  ).toEqual([])
  expect(
    sourceQuotes(
      { ...ipo, g: [quote('IPO Ji', 20), quote('IPO Guru', 19), quote('ipoalerts.in', 25)] },
      now,
    ),
  ).toEqual([])
})
it('makes one request per configured source, isolates failures and never returns credentials or unrelated records', async () => {
  const get = vi.fn(async (url: string, opts: RequestInit) => {
    expect(opts.redirect).toBe('error')
    expect(opts.headers).toEqual({ Authorization: 'Bearer private-test-key' })
    if (url === settings[1].url) return new Response('temporary failure', { status: 503 })
    return Response.json([
      { ipoId: 'other', at: at(), gmpPaise: 4500 },
      { ipoId: 'test', at: at(), gmpPaise: url === settings[0].url ? 0 : -100 },
      { ipoId: 'test', at: at(7200000), gmpPaise: 9400 },
    ])
  })
  vi.stubGlobal('fetch', get)
  const scan = premiumReader()
  const [one, two] = await Promise.all([
    scan([ipo], JSON.stringify(settings)),
    scan([ipo], JSON.stringify(settings)),
  ])
  expect(get).toHaveBeenCalledTimes(3)
  expect(one).toEqual(two)
  expect(one.sources.map((s) => s.ok)).toEqual([true, false, true])
  expect(one.ipos[0].g).toEqual([])
  expect(sourceQuotes(one.ipos[0]).map((q) => q.gmp)).toEqual([0, -100])
  expect(JSON.stringify(one)).not.toMatch(/private-test-key|example.invalid|4500|9400|temporary failure/)
})
it('rejects duplicate sources, non-HTTPS endpoints, malformed payloads and absent configuration', async () => {
  const get = vi.fn(async () => Response.json([{ ipoId: 'test', at: at(), gmpPaise: 'NaN' }]))
  vi.stubGlobal('fetch', get)
  const scan = premiumReader()
  expect((await scan([ipo], '[]')).sources).toEqual([])
  for (const bad of [
    [{ name: 'A', url: 'http://example.invalid' }],
    [settings[0], { ...settings[0], name: 'B' }],
    [settings[0], { ...settings[1], name: ' a' }],
    [{ ...settings[0], name: 'IPO Guru' }],
  ])
    await expect(scan([ipo], JSON.stringify(bad))).rejects.toThrow()
  expect(get).not.toHaveBeenCalled()
  const result = await scan([ipo], JSON.stringify(settings))
  expect(result.sources.every((x) => !x.ok)).toBe(true)
  expect(result.ipos).toEqual([ipo])
})
