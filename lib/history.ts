import { type IPO, premium, gain, day, rs } from './model'
import Decimal from 'decimal.js'
export type Past = {
  id: string
  sector: string
  at: string
  gmp: number
  actual: number
  qib?: number
  total?: number
  decline: boolean | null
  price: number
  lot?: number
  source: string
}
export function eligible(i: IPO): Past | undefined {
  const a = gain(i)
  const end = Date.parse(i.close || '')
  if (!i.preClose || a == null || !end || !i.preClose.high) return
  const history = i.g.filter(
    (p) => Date.parse(p.at) <= end && Date.parse(p.received || p.at) <= end && !p.disputed,
  )
  const p = history.at(-1)
  if (!p || Date.parse(p.at) < end - day) return
  const b = i.s.filter((b) => Date.parse(b.at) <= end && Date.parse(b.received || b.at) <= end).at(-1)
  const after = i.g.findLast((p) => Date.parse(p.at) < Date.parse(i.list || '') && !p.disputed)
  return {
    id: i.id,
    sector: i.preClose.sector || 'Unclassified',
    at: p.at,
    gmp: premium(i.preClose, p.gmp)!,
    actual: a,
    qib: b?.qib,
    total: b?.total,
    decline: after && Date.parse(after.at) > end ? after.gmp < p.gmp : null,
    price: i.preClose.high,
    lot: i.preClose.lot,
    source: p.source,
  }
}
export function cohort(rows: Past[], threshold: number, cost: number, odds: number) {
  const hits = rows.filter((t) => t.gmp > threshold)
  const priced = hits.filter((t) => t.lot)
  const capital = priced.reduce((s, r) => s + r.lot! * r.price, 0)
  const result = priced
    .reduce(
      (s, r) =>
        s.plus(new Decimal(r.actual).mul(r.lot!).mul(r.price).div(100).minus(cost).mul(odds).div(100)),
      new Decimal(0),
    )
    .round()
    .toNumber()
  return {
    n: hits.length,
    positive: hits.filter((t) => t.actual > 0).length,
    capital,
    result,
    priced: priced.length,
  }
}
export function correlation(rows: Past[]) {
  const p = rows.filter((t) => t.qib != null)
  const mean = (a: number[]) => a.reduce((u, v) => u + v, 0) / a.length
  const m = mean(p.map((t) => t.qib!)),
    n = mean(p.map((t) => t.actual))
  const sum = (fn: (t: Past) => number) => p.reduce((s, t) => s + fn(t), 0)
  const den = Math.sqrt(sum((t) => (t.qib! - m) ** 2) * sum((t) => (t.actual - n) ** 2))
  return den && p.length >= 3 ? sum((t) => (t.qib! - m) * (t.actual - n)) / den : undefined
}
