import { day, ist } from '../lib/model'
import { demo, tx, requireThat, one } from '../lib/db'
import { ingest } from '../lib/market'
import type { RecordInput } from '../lib/schema'
const examples = [
  [
    'Aether Renewables',
    'Energy',
    325,
    46,
    112,
    18.42,
    1,
    'builds solar farms',
    'power supply agreements and equipment sales',
    'fund the next solar park',
    'Project delays could raise financing costs.',
  ],
  [
    'NovaPay Technologies',
    'Fintech',
    480,
    31,
    120,
    12.68,
    2,
    'operates a merchant payments platform',
    'processing fees and software subscriptions',
    'expand merchant services',
    'Larger rivals may undercut processing fees.',
  ],
  [
    'Meridian Pharma',
    'Healthcare',
    245,
    60,
    38,
    8.36,
    0,
    'makes generic medicines',
    'sales to hospitals and pharmacies',
    'upgrade a manufacturing site',
    'Delayed regulatory approvals could reduce sales.',
  ],
  [
    'Orbit Logistics',
    'Logistics',
    185,
    80,
    42,
    6.52,
    3,
    'runs regional freight hubs',
    'transport and warehousing contracts',
    'add two new distribution centres',
    'Fuel costs can reduce profit margins.',
  ],
  [
    'Terra Consumer',
    'Consumer goods',
    610,
    24,
    52,
    4.15,
    1,
    'makes packaged foods',
    'retail and direct sales',
    'repay working capital loans',
    'Higher ingredient prices may squeeze margins.',
  ],
  [
    'Vertex Infra',
    'Infrastructure',
    162,
    90,
    12,
    2.84,
    0,
    'builds bridges and public roads',
    'construction contracts',
    'purchase construction equipment',
    'Late payments can strain cash flow.',
  ],
] as const
const other = [
  'Helio Systems',
  'Crestline Foods',
  'Veda Diagnostics',
  'Brio Mobility',
  'Solace Finance',
  'Zephyr Networks',
  'Riva Textiles',
  'Aranya Power',
  'Kite Robotics',
  'Bloom Retail',
  'Monarch Steel',
  'Purva Motors',
  'Pine Health',
  'Mint Foods',
  'Nimbus Power',
  'Kora Freight',
  'Mira Capital',
  'Kaveri Labs',
  'Acorn Infra',
  'Aroha Retail',
  'Volt Storage',
  'Opal Digital',
  'Elara Motors',
  'Everline Cables',
  'Clarity Health',
  'Agni Power',
  'River Warehousing',
  'Urban Square Trust',
  'Coastal Roads Trust',
]
export function fixtures(now = Date.now()) {
  const iso = (d: number) => new Date(d).toISOString()
  const t = (d: number, h = '10:00') => ist(now + d * day) + 'T' + h + ':00+05:30'
  return Array.from({ length: examples.length + other.length }, (_, n): RecordInput => {
    const [name, sector, price, lot, premium, total, days, about, income, purpose, risk] =
      examples[n % 6]
    const listed = n >= 16 && n < 31,
      upcoming = n >= 6 && n < 12,
      closed = n >= 12 && n < 16
    const end = listed ? -8 - (n - 16) * 8 : upcoming ? n - 1 : closed ? 11 - n : days
    const start = upcoming ? end - 4 : end - 4
    const close = t(end, end === 0 ? '23:59' : '17:00')
    const list = t(end + 5),
      high = price * 100,
      amt = n < 6 ? premium : (price * (((n * 17) % 66) - 5)) / 100
    const latest = listed ? Date.parse(close) - 1200000 : now
    const first = Date.parse(t(start))
    const g = Array.from({ length: 57 }, (_, k) => {
      const d = 56 - k,
        down = n === 2 || n === 4 || n === 9
      const wave =
        Math.sin(k * 1.2 + n) * 0.025 +
        Math.sin(k * 0.46 + n * 3) * 0.055 +
        Math.sin(k * 4.75 + n) * 0.028 +
        Math.cos(k * 0.27 + n) * 0.045
      return {
        at: iso(latest - (d * day) / 8),
        gmp: Math.round(
          amt * 100 * (d === 0 ? 1 : 1 + (down ? 1 : -1) * d * 0.009 + wave * (down ? -1 : 1)),
        ),
      }
    })
    const s = upcoming
      ? []
      : Array.from({ length: 23 }, (_, k) => {
          const a = Math.min(Date.parse(close), latest)
          const u = (k + 1) / 23
          return {
            at: iso(first + (a - first) * u),
            total: total * u,
            retail: total * 0.8 * u,
            qib: total * 1.4 * u * u,
            nii: total * 1.22 * u,
          }
        })
    const at = iso(now),
      finAt = iso(latest - 8 * day),
      size = (1250 + 173 * n) * 1e9
    const actual = [42, -6, 13, 63, 4, -11, 27, 14, 22, -3, 64, 35, 17, -8, 2][n - 16]
    return {
      profile: {
        id: 'demo-' + String(n + 1).padStart(2, '0'),
        name: n < 6 ? name : other[n - 6],
        industry: sector,
        sector,
        category: n === 34 ? 'InvIT' : n === 33 ? 'REIT' : n > 30 ? 'SME' : 'Mainboard',
        exchange: 'NSE, BSE',
        open: t(start),
        close,
        allot: t(end + 2, '18:00'),
        results: listed || n === 15,
        refund: t(end + 3),
        list,
        lot,
        low: Math.floor(price * 0.95) * 100,
        high,
        final: listed ? high : undefined,
        size,
        fresh: Math.round(size * 0.6),
        ofs: Math.round(size * 0.4),
        registrar: 'Demo Registry Services',
        about: 'The company ' + about + '.',
        income: 'It earns revenue from ' + income + '.',
        purpose: 'It plans to ' + purpose + '.',
        positives: [
          'Sales grew in the latest financial year.',
          'The issue includes new capital for the business.',
        ],
        risks: [risk, 'Selling shareholders receive the offer-for-sale proceeds.'],
        pe: 24 + (n % 6) * 4,
        peer: 31,
      },
      at,
      g,
      s,
      fin: [0, 1, 2].map((k) => ({
        year: new Date(now).getUTCFullYear() - 3 + k,
        revenue: (450 + 75 * k + n * 10) * 1e9,
        profit: (30 + 10 * k + n) * 1e9,
        debt: (70 + n * 4) * 1e9,
        roe: 13 + k,
        eps: 920 + k * 95,
        at: finAt,
      })),
      market: { sentiment: 74, at },
      listing: listed
        ? { price: Math.round(high * (1 + actual / 100)), gain: actual, at: list }
        : undefined,
    }
  })
}
export async function seed() {
  requireThat(
    demo && process.env.DATABASE_URL?.includes('@127.0.0.1:'),
    'Only seed in the isolated demo database',
  )
  const now = Math.floor(Date.now() / 600000) * 600000
  await tx(async (c) => {
    const prev = await one(c, 'select max(observed) t from ipos')
    if (prev.t && +prev.t === now) return
    for (const r of fixtures(now)) {
      if (prev.t && ist(+prev.t) === ist(now)) {
        if (
          r.listing &&
          (await one(c, 'select 1 from ipo_terms_history where ipo_id=$1', [r.profile.id]))
        )
          continue
        r.fin = []
        r.g = r.g?.slice(-1)
        r.s = r.s?.slice(-1)
      }
      await ingest(c, 'Synthetic demo', r)
    }
  })
}
