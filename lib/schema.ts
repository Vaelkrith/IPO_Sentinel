import { z } from 'zod'
import { groups, conditions } from './model'
const url = z.url({ protocol: /^https$/ }).max(1500)
const text = z.string().trim().min(1).max(200)
const cash = z.int().min(0).max(900000000000000)
const positive = z.int().positive().max(1e9)
const dec = z.number().nonnegative().max(1e8)
const time = z.iso.datetime({ offset: true })
const obs = time.refine((t) => Date.parse(t) <= Date.now() + 60000, 'Observation is in the future')
const strings = z.array(z.string().max(1200)).max(20)
export const profile = z
  .strictObject({
    id: z.string().regex(/^[a-zA-Z0-9_-]{1,90}$/),
    name: text,
    category: z.enum(groups),
    sector: text.optional(),
    industry: text.optional(),
    filingUrl: url.optional(),
    noticeUrl: url.optional(),
    shares: z.int().positive().optional(),
    exchange: text.optional(),
    logo: url.optional(),
    open: time.optional(),
    close: time.optional(),
    allot: time.optional(),
    refund: time.optional(),
    list: time.optional(),
    results: z.boolean().optional(),
    listed: z.boolean().optional(),
    low: positive.optional(),
    high: positive.optional(),
    final: positive.optional(),
    lot: positive.max(1000000).optional(),
    size: cash.optional(),
    fresh: cash.optional(),
    ofs: cash.optional(),
    registrar: text.optional(),
    website: url.optional(),
    about: z.string().max(5000).optional(),
    purpose: z.string().max(3000).optional(),
    income: z.string().max(1200).optional(),
    positives: strings.optional(),
    risks: strings.optional(),
    pe: dec.optional(),
    peer: dec.optional(),
  })
  .refine(
    (p) =>
      (!p.low || !p.high || p.high >= p.low) &&
      (!p.open || !p.close || Date.parse(p.open) < Date.parse(p.close)),
    'Check prices and deadlines',
  )
export const recordSchema = z.strictObject({
  profile,
  at: obs,
  g: z
    .array(
      z.strictObject({ at: obs, gmp: z.int().min(-1e9).max(1e9), disputed: z.boolean().optional() }),
    )
    .max(5000)
    .optional(),
  s: z
    .array(
      z.strictObject({
        at: obs,
        total: dec.optional(),
        retail: dec.optional(),
        nii: dec.optional(),
        qib: dec.optional(),
      }),
    )
    .max(5000)
    .optional(),
  fin: z
    .array(
      z.object({
        at: obs,
        year: z.int().min(1900).max(2200),
        revenue: cash,
        profit: z.int(),
        debt: cash,
        eps: z.int().optional(),
        roe: z.number().optional(),
      }),
    )
    .optional(),
  docs: z
    .array(
      z.object({
        at: obs,
        kind: z.enum(['RHP', 'DRHP', 'Filing', 'News']),
        url,
        excerpt: z.string().max(12000).optional(),
      }),
    )
    .optional(),
  listing: z
    .object({ at: obs, price: positive.optional(), gain: z.number().min(-100).max(1e6).optional() })
    .optional(),
  market: z.object({ at: obs, sentiment: dec.max(100) }).optional(),
})
export type RecordInput = z.infer<typeof recordSchema>
const hour = z.int().min(0).max(23)
export const prefs = z.strictObject({
  category: z.enum(groups),
  mode: z.enum(['Advanced', 'Beginner']),
  theme: z.enum(['dark', 'light']),
  consent: z.boolean(),
  paused: z.boolean(),
  frequency: z.enum(['Instant', 'Daily', 'Weekly']),
  quietStart: hour,
  quietEnd: hour,
  digestHour: hour,
  research: z.boolean(),
})
export const rule = z.strictObject({
  name: text,
  category: z.enum([...groups, 'All']),
  ipo: profile.shape.id.optional(),
  join: z.enum(['AND', 'OR']),
  hysteresis: dec,
  cooldown: z.int().min(0).max(525600),
  conditions: z
    .array(
      z.strictObject({
        field: z.enum(Object.keys(conditions) as [keyof typeof conditions]),
        op: z.enum(['above', 'below']),
        value: z.number().min(-1e9).max(1e9),
        minutes: z.int().min(1).max(10080),
      }),
    )
    .min(1)
    .max(10),
})
export const position = z
  .strictObject({
    ipo: profile.shape.id,
    date: z.iso.date(),
    lots: positive,
    amount: cash,
    status: z.enum(['Pending', 'Allotted', 'Not allotted', 'Withdrawn']),
    shares: cash.max(1000000),
    buy: cash.max(1e9),
    sold: cash.max(1000000),
    sell: cash.max(1e9),
    mark: cash.max(1e9),
    fees: cash.max(1e9),
    tax: dec.max(100),
  })
  .refine(
    (p) => p.sold <= p.shares && (p.status === 'Allotted' ? p.shares > 0 && p.buy > 0 : p.shares === 0),
    'Check allotted and sold quantities',
  )
export const config = z.strictObject({
  weights: z
    .array(z.int().min(0).max(100))
    .length(7)
    .refine((v) => v.reduce((a, b) => a + b, 0) === 100),
  announcement: z.string().max(300),
  research: z.boolean(),
  alerts: z.boolean(),
})
export const plan = z.object({
  id: z.enum(['Free', 'Pro', 'Premium']),
  monthly: cash.max(1e7),
  annual: cash.max(1e8),
  alerts: cash.max(500),
  research: cash.max(2000),
  monthly_id: z.string().max(100).nullish(),
  annual_id: z.string().max(100).nullish(),
})
