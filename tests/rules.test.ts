import { it, expect } from 'vitest'
import { evaluate, due, quiet, entitlement } from '../lib/alerts'
import { metrics, defaults, premium, day, scores, type IPO, type Rule } from '../lib/model'
import { eligible, cohort } from '../lib/history'
import { verified } from '../lib/billing'
import { currentGmp } from '../lib/filings'
import { adapt } from '../lib/market'
import { createHmac } from 'node:crypto'
const now = Date.now(),
  at = new Date(now).toISOString()
const issue = (gmp: number, age = 0): IPO => ({
  id: 'test',
  name: 'Synthetic',
  category: 'Mainboard',
  source: 'Test',
  observed: at,
  first: at,
  open: new Date(now - day).toISOString(),
  close: new Date(now + day).toISOString(),
  high: 10000,
  g: [{ at: new Date(now - age).toISOString(), source: 'Test', gmp, disputed: false }],
  s: [],
  fin: [],
  docs: [],
})
const rule: Rule = {
  name: 'Threshold',
  join: 'AND',
  category: 'All',
  hysteresis: 2,
  cooldown: 15,
  conditions: [{ field: 'gmp', op: 'above', minutes: 60, value: 25 }],
}
it('suppresses initial matches, stale and disputed data, jitter and duplicates', () => {
  let state = evaluate(rule, issue(2600)).state
  for (const [g, fire, age] of [
    [2400, false, 0],
    [2800, false, 0],
    [2100, false, 0],
    [2600, false, day],
    [2600, true, 0],
    [2800, false, 0],
    [2000, false, 0],
    [2800, false, 0],
  ] as const) {
    const e = evaluate(rule, issue(g, age), state, now)
    expect(e.fire).toBe(fire)
    state = e.state
  }
  const i = issue(3000)
  i.g[0].disputed = true
  expect(evaluate(rule, i, evaluate(rule, issue(1000)).state).fire).toBe(false)
})
it('checks the whole AND condition and OR branches', () => {
  const r: Rule = {
    ...rule,
    conditions: [...rule.conditions, { field: 'qib', value: 5, minutes: 30, op: 'above' }],
  }
  const i = issue(2900),
    prior = evaluate(r, issue(1500)).state
  expect(evaluate(r, i, prior).fire).toBe(false)
  expect(evaluate({ ...r, join: 'OR' }, i, prior).fire).toBe(true)
  i.s = [{ source: 'Test', at, qib: 6 }]
  expect(evaluate(r, i, prior).fire).toBe(true)
})
it('rolls digests to Monday in IST and respects overnight quiet hours', () => {
  const t = Date.parse('2026-07-04T23:00:00+05:30')
  expect(quiet(defaults, t)).toBe(true)
  expect(due({ ...defaults, frequency: 'Weekly' }, t).toISOString()).toBe('2026-07-06T03:30:00.000Z')
})
it('checks signatures on original bytes and refuses expired access', () => {
  const msg = '{"test":1}',
    sig = createHmac('sha256', 'test').update(msg).digest('hex')
  expect(verified(msg, sig, 'test')).toBe(true)
  expect(verified(msg + ' ', sig, 'test')).toBe(false)
  expect(verified(msg, '', 'test')).toBe(false)
  expect(entitlement({ status: 'active', plan: 'Pro', expires: '2010-01-01' }, true)).toBe('Free')
  expect(entitlement({ status: 'created', plan: 'Pro', expires: '2090-01-01' }, true)).toBe('Free')
})
it('calculates in paise and rounds taxes once', () => {
  expect(
    metrics({
      ipo: 'x',
      lots: 1,
      date: at,
      amount: 100000,
      status: 'Allotted',
      shares: 10,
      buy: 10000,
      sell: 11500,
      sold: 6,
      mark: 9000,
      fees: 125,
      tax: 20,
    }),
  ).toEqual({
    held: 4,
    deployed: 100000,
    blocked: 0,
    realized: 8875,
    unrealized: -4000,
    liability: 1775,
    net: 7100,
  })
  expect(premium({ high: 300 } as IPO, 100)).toBe(33.3333)
  expect(scores(issue(1500)).opportunity).toBeNull()
})
it('ignores revised terms and late receipts when testing a strategy', () => {
  const i = issue(3000)
  i.listing = { at, source: 'Test', gain: 20 }
  i.preClose = { ...i, lot: 10, high: 15000 }
  i.g.push({ ...i.g[0], gmp: 7000, received: new Date(now + day * 2).toISOString() })
  const p = eligible(i)!
  expect(p.gmp).toEqual(20)
  expect(cohort([p], 19, 100, 10).result).toEqual(2990)
  expect(cohort([p], 25, 100, 10).n).toBe(0)
})
it('validates the vendor contract without publishing discontinued ipoalerts quotes', () => {
  const v = adapt({
    id: 'demo',
    name: 'Synthetic',
    type: 'EQ',
    status: 'open',
    startDate: '2025-01-01',
    priceRange: '₹95-100',
    issueSize: '192cr',
    gmp: { lastUpdatedAt: at, aggregations: { min: 10, max: 22, median: 16 } },
  })
  expect(v.profile.size).toBe(192000000000)
  expect(v.g).toEqual([])
  expect(() => adapt({ unexpected: true })).toThrow()
})

it('distinguishes zero and negative GMP from missing or unreliable quotes', () => {
  expect(currentGmp(issue(0), now)?.gmp).toBe(0)
  expect(currentGmp(issue(-600), now)?.gmp).toBe(-600)
  expect(currentGmp({ ...issue(0), g: [] }, now)).toBeUndefined()
  expect(currentGmp(issue(200, 3600001), now)).toBeUndefined()
  expect(currentGmp(issue(200, -1000), now)).toBeUndefined()
  for (const patch of [
    { at: 'bad' },
    { source: '' },
    { disputed: true },
    { source: 'ipoalerts.in · open' },
  ]) {
    const i = issue(200)
    Object.assign(i.g[0], patch)
    expect(currentGmp(i, now)).toBeUndefined()
  }
})
