import Decimal from 'decimal.js'
export const groups = ['Mainboard', 'SME', 'REIT', 'InvIT'] as const
export type Category = (typeof groups)[number]
export type Profile = {
  id: string
  name: string
  category: Category
  sector?: string
  industry?: string
  filingUrl?: string
  noticeUrl?: string
  shares?: number
  logo?: string
  exchange?: string
  open?: string
  close?: string
  allot?: string
  refund?: string
  list?: string
  results?: boolean
  low?: number
  high?: number
  lot?: number
  size?: number
  fresh?: number
  ofs?: number
  registrar?: string
  website?: string
  about?: string
  income?: string
  purpose?: string
  positives?: string[]
  risks?: string[]
  pe?: number
  peer?: number
  final?: number
  listed?: boolean
}
export type Gmp = { received?: string; at: string; source: string; gmp: number; disputed: boolean }
export type Demand = {
  received?: string
  at: string
  source: string
  total?: number
  qib?: number
  nii?: number
  retail?: number
}
export type Financial = {
  year: number
  revenue: number
  profit: number
  debt: number
  eps?: number
  roe?: number
  source: string
  at: string
}
export type Doc = { kind: string; url: string; excerpt?: string; at: string; source: string }
export type IPO = Profile & {
  preClose?: Profile
  source: string
  observed: string
  first: string
  g: Gmp[]
  displayQuotes?: Gmp[]
  s: Demand[]
  fin: Financial[]
  docs: Doc[]
  listing?: { price?: number; gain?: number; source: string; at: string }
  market?: { sentiment: number; at: string; source: string }
}
export const day = 86400000
export const ist = (d: number | string = Date.now()) =>
  new Date(+new Date(d) + 19800000).toISOString().slice(0, 10)
export const dt = (
  d?: string | number,
  opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' },
) =>
  d ? new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', ...opts }).format(new Date(d)) : '—'
export const stamp = (d?: string | number) =>
  d
    ? dt(d, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }) + ' IST'
    : '—'
export const num = (n?: number, d = 2) =>
  n == null ? '—' : n.toLocaleString('en-IN', { maximumFractionDigits: d })
export const rs = (p?: number) => (p == null ? '—' : (p < 0 ? '−' : '') + '₹' + num(Math.abs(p) / 100))
export const cr = (p?: number) => (p == null ? '—' : '₹' + num(p / 1e9) + ' Cr')
export const pct = (n?: number, sign = true) =>
  n == null ? '—' : (sign && n > 0 ? '+' : '') + num(n, 1) + '%'
export const x = (n?: number) => (n == null ? '—' : num(n) + '×')
export const min = (p: Profile) => (p.lot && p.high ? p.lot * p.high : undefined)
export const premium = (p: Profile, v?: number) =>
  v != null && p.high ? new Decimal(v).mul(100).div(p.high).toDecimalPlaces(4).toNumber() : undefined
export const gain = (i: IPO) =>
  i.listing?.gain ??
  (i.listing?.price && i.final
    ? new Decimal(i.listing.price).div(i.final).minus(1).mul(100).toNumber()
    : undefined)
export const phase = (i: IPO, now = Date.now()) =>
  i.listing || i.listed
    ? 'Listed'
    : !i.open || Date.parse(i.open) > now
      ? 'Upcoming'
      : !i.close || Date.parse(i.close) < now
        ? 'Closed'
        : 'Open'
export const last = (i: IPO) => i.g.at(-1)
export const bids = (i: IPO) => i.s.at(-1)
export const change = (i: IPO, minutes = 1440) => {
  const a = last(i)
  if (!a || !i.high) return
  const b = i.g.find((t) => Date.parse(t.at) >= Date.parse(a.at) - minutes * 60000)
  return b && b !== a ? premium(i, a.gmp - b.gmp) : undefined
}
export const stale = (at?: string, now = Date.now(), minutes = 60) =>
  !at || now - Date.parse(at) > minutes * 60000
export const names = [
  'GMP strength',
  'Momentum & stability',
  'Institutional demand',
  'Overall demand',
  'Financial strength',
  'Valuation',
  'Market sentiment',
]
export const formulas = [
  '2 points per 1% unofficial premium',
  '50 + 3 × daily change in points − twice the spread in points',
  '5 points per multiple of QIB demand',
  '4 points per multiple subscribed',
  '50 + profit growth % − 50 × debt / sales',
  '50 × sector P/E ÷ offer P/E',
  'The source’s 0–100 market reading',
]
export const weights = [20, 15, 20, 10, 15, 10, 10]
export const clamp = (n: number) => Math.round(Math.min(100, Math.max(0, n)))
export function scores(i: IPO, w = weights, now = Date.now()) {
  const p = last(i),
    b = bids(i),
    f = i.fin.at(-1),
    old = i.fin.at(-2),
    g = premium(i, p?.gmp),
    delta = change(i)
  const range = i.g
    .filter((t) => p && Date.parse(p.at) - Date.parse(t.at) <= day)
    .map((t) => premium(i, t.gmp) ?? 0)
  const spread = Math.max(...range) - Math.min(...range)
  const values = [
    g != null ? 2 * g : null,
    delta != null ? 50 + 3 * delta - 2 * spread : null,
    b?.qib != null ? b.qib * 5 : null,
    b?.total != null ? b.total * 4 : null,
    f && old && old.profit > 0 && f.revenue > 0
      ? 50 + (100 * (f.profit - old.profit)) / old.profit - (50 * f.debt) / f.revenue
      : null,
    i.peer && i.pe && i.pe > 0 ? (50 * i.peer) / i.pe : null,
    i.market?.sentiment ?? null,
  ].map((v) => (v == null ? null : clamp(v)))
  const active = ['Open', 'Upcoming'].includes(phase(i, now))
  const conf = clamp(
    (values.filter((v) => v != null).length / 7) * 100 -
      (p?.disputed ? 55 : 0) -
      (active && stale(p?.at, now) ? 30 : 0) -
      (phase(i, now) === 'Open' && stale(b?.at, now) ? 25 : 0),
  )
  const coverage = w.reduce((a, v, k) => a + (values[k] == null ? 0 : v), 0)
  const opportunity =
    conf >= 60 && coverage >= 60
      ? clamp(values.reduce<number>((s, v, k) => s + (v ?? 0) * w[k], 0) / coverage)
      : null
  const risk =
    opportunity == null
      ? null
      : clamp(100 - opportunity * 0.7 - conf * 0.3 + Math.min(20, Math.max(0, spread || 0)))
  const label =
    opportunity == null
      ? 'Insufficient data'
      : risk! >= 60
        ? 'Elevated risk'
        : opportunity >= 75
          ? 'Strong indicators'
          : opportunity >= 55
            ? 'Promising but needs confirmation'
            : 'Mixed indicators'
  return { values, conf, opportunity, risk, label, coverage }
}
export type Position = {
  ipo: string
  date: string
  lots: number
  amount: number
  status: 'Pending' | 'Allotted' | 'Not allotted' | 'Withdrawn'
  shares: number
  buy: number
  sold: number
  sell: number
  mark: number
  fees: number
  tax: number
}
export function metrics(a: Position) {
  const deployed = a.buy * a.shares,
    blocked = a.status === 'Pending' ? a.amount : 0,
    held = a.shares - a.sold
  const realized = (a.sell - a.buy) * a.sold - a.fees,
    unrealized = (a.mark - a.buy) * held
  const liability = new Decimal(Math.max(realized, 0)).mul(a.tax).div(100).round().toNumber()
  return { deployed, blocked, held, realized, unrealized, liability, net: realized - liability }
}
export type Prefs = {
  category: Category
  theme: 'dark' | 'light'
  mode: 'Advanced' | 'Beginner'
  consent: boolean
  paused: boolean
  frequency: 'Instant' | 'Daily' | 'Weekly'
  quietStart: number
  quietEnd: number
  digestHour: number
  research: boolean
}
export const defaults: Prefs = {
  category: 'Mainboard',
  theme: 'dark',
  mode: 'Advanced',
  consent: false,
  paused: false,
  frequency: 'Daily',
  quietStart: 22,
  quietEnd: 8,
  digestHour: 9,
  research: false,
}
export const conditions = {
  gmp: 'GMP (%)',
  rupees: 'GMP (₹)',
  rise: 'GMP rise (pp)',
  fall: 'GMP fall (pp)',
  rapid: 'Absolute GMP move (pp)',
  total: 'Total subscription (×)',
  qib: 'QIB subscription (×)',
  retail: 'Retail subscription (×)',
  amount: 'Minimum investment (₹)',
  remaining: 'Hours left',
  new: 'New mainboard issue',
  open: 'Opens',
  closing: 'Closes within (hours)',
  allot: 'Allotment published',
  listed: 'Lists',
  gain: 'Actual gain (%)',
  risk: 'Risk change (points)',
  stale: 'Data unreliable',
}
export type Cond = {
  field: keyof typeof conditions
  op: 'above' | 'below'
  value: number
  minutes: number
}
export type Rule = {
  name: string
  ipo?: string
  category: Category | 'All'
  join: 'AND' | 'OR'
  conditions: Cond[]
  hysteresis: number
  cooldown: number
}
export const events = ['new', 'open', 'allot', 'listed', 'stale']
export const fixed = [...events, 'closing', 'rise', 'fall', 'rapid', 'risk']
export const describe = (q: Cond) =>
  conditions[q.field] +
  (events.includes(q.field)
    ? ''
    : (fixed.includes(q.field) ? ' ' : ' ' + q.op + ' ') +
      q.value +
      (['rapid', 'rise', 'fall'].includes(q.field) ? ' in ' + q.minutes + ' min' : ''))
export type Plan = {
  id: string
  monthly: number
  annual: number
  alerts: number
  research: number
  monthly_id?: string
  annual_id?: string
}
export type Settings = { weights: number[]; announcement: string; research: boolean; alerts: boolean }
export type State = {
  limited?: boolean
  quoteSources?: { name: string; ok: boolean; checkedAt: string }[]
  quoteConfigError?: boolean
  ipos: IPO[]
  prefs: Prefs
  admin: boolean
  demo: boolean
  email?: string
  watch: string[]
  rules: (Rule & { id: string; enabled: boolean })[]
  history: { at: string; message: string; status: string }[]
  mail: { id: string; status: string; body: string; created: string; subject: string }[]
  positions: (Position & { id: string })[]
  plan: Plan
  plans: Plan[]
  billing: boolean
  config: Settings
  sub?: { status: string; period: string; expires: string; checkout?: string; pending?: string }
  payments: { status: string; amount: number; at: string; invoice?: string }[]
  google: boolean
}
