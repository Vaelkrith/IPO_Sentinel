import { type DB, one, rows, tx, requireThat, demo } from './db'
import { type IPO, day } from './model'
import { recordSchema } from './schema'
import { publicIssue } from './filings'
import Decimal from 'decimal.js'
import { z } from 'zod'

export async function ingest(c: DB, source: string, input: unknown, manual = false) {
  const v = recordSchema.parse(input),
    p = v.profile,
    id = p.id
  await c.query('insert into data_providers(name,demo) values($1,$2) on conflict do nothing', [
    source,
    demo,
  ])
  await c.query(
    `insert into ipos(id,profile,source,observed,locked) values($1,$2,$3,$4,$5) on conflict(id) do update set profile=excluded.profile,source=excluded.source,observed=excluded.observed,updated=now(),locked=excluded.locked where (not ipos.locked and ipos.observed<=excluded.observed) or excluded.locked`,
    [id, p, source, v.at, manual],
  )
  await c.query(
    `insert into ipo_terms_history(ipo_id,source,at,received,profile)
 select $1,$2,$3,case when $5 then $3::timestamptz else now() end,$4 where (select profile from ipo_terms_history where ipo_id=$1 and source=$2 order by at desc limit 1) is distinct from $4::jsonb on conflict do nothing`,
    [id, source, demo && p.close && Date.parse(p.close) < Date.now() ? p.open : v.at, p, demo],
  )
  if (v.g?.length)
    await c.query(
      `insert into ipo_gmp_snapshots(ipo_id,source,at,paise,disputed,received)
 select $1,$2,at,gmp,coalesce(disputed,false),case when $4 then at else now() end from jsonb_to_recordset($3) as t(at timestamptz,gmp bigint,disputed boolean) on conflict do nothing`,
      [id, source, JSON.stringify(v.g), demo],
    )
  if (v.s?.length)
    await c.query(
      `insert into ipo_subscription_snapshots(ipo_id,source,at,total,retail,qib,nii,received) select $1,$2,at,total,retail,qib,nii,case when $4 then at else now() end from jsonb_to_recordset($3) as t(at timestamptz,total numeric,retail numeric,qib numeric,nii numeric) on conflict do nothing`,
      [id, source, JSON.stringify(v.s), demo],
    )
  for (const f of v.fin || [])
    await c.query('insert into ipo_financials values ($1,$2,$3,$4,$5) on conflict do nothing', [
      id,
      source,
      f.at,
      f.year,
      f,
    ])
  for (const d of v.docs || [])
    await c.query('insert into ipo_documents values ($1,$2,$3,$4,$5,$6) on conflict do nothing', [
      id,
      source,
      d.at,
      d.kind,
      d.url,
      d.excerpt,
    ])
  if (v.listing)
    await c.query(
      `insert into ipo_listing_performance values ($1,$2,$3,$4,$5) on conflict(ipo_id) do update set source=$2,at=$3,paise=$4,gain=$5 where ipo_listing_performance.at<=$3`,
      [id, source, v.listing.at, v.listing.price, v.listing.gain],
    )
  if (v.market)
    await c.query('insert into market_snapshots values ($1,$2,$3) on conflict do nothing', [
      source,
      v.market.at,
      v.market.sentiment,
    ])
}
export async function market(c: DB): Promise<IPO[]> {
  const data = await rows(
    c,
    `select i.*,(select profile from ipo_terms_history where ipo_id=i.id and at<=(i.profile->>'close')::timestamptz and received<=(i.profile->>'close')::timestamptz order by at desc limit 1) as before,jsonb_strip_nulls(jsonb_build_object('at',l.at,'source',l.source,'price',l.paise,'gain',l.gain)) as listing,
 (select to_jsonb(m) from market_snapshots m where m.at<=now() order by at desc limit 1) as market,
 (select jsonb_agg(t order by at) from (select at,received,source,paise as gmp,disputed from ipo_gmp_snapshots where ipo_id=i.id order by at desc limit 5000)t) as g,
 (select jsonb_agg(jsonb_strip_nulls(to_jsonb(t)) order by at) from (select at,received,source,total,retail,qib,nii from ipo_subscription_snapshots where ipo_id=i.id order by at desc limit 5000)t) as s,
 (select jsonb_agg(t.data||jsonb_build_object('source',source,'at',at) order by year) from (select distinct on(year) * from ipo_financials where ipo_id=i.id order by year,at desc)t) as fin,
 (select jsonb_agg(t) from (select distinct on(kind,url) kind,url,excerpt,at,source from ipo_documents where ipo_id=i.id order by kind,url,at desc)t) as docs
 from ipos i join data_providers dp on i.source=dp.name left join ipo_listing_performance l on l.ipo_id=i.id where not archived and dp.demo=$1 order by i.id`,
    [demo],
  )
  return data.map((r) => {
    const i: IPO = {
      ...r.profile,
      preClose: r.before,
      source: r.source,
      first: r.first_seen.toISOString(),
      observed: r.observed.toISOString(),
      g: r.g || [],
      s: r.s || [],
      fin: r.fin || [],
      docs: r.docs || [],
      listing: r.listing.at ? r.listing : undefined,
      market: r.market || undefined,
    }
    const last = i.g.at(-1)
    if (last && i.high)
      last.disputed ||= i.g.some(
        (p) =>
          p.source !== last.source &&
          Date.parse(last.at) - Date.parse(p.at) < 1800000 &&
          Math.abs(p.gmp - last.gmp) > i.high! * 0.05,
      )
    return publicIssue(i)
  })
}
let cache: { time: number; data: IPO[] } | undefined
export function invalidate() {
  cache = undefined
}
export async function current() {
  if (!cache || Date.now() - cache.time > 30000) cache = { time: Date.now(), data: await tx(market) }
  return cache.data
}
const rupees = (v: number | string) => new Decimal(v).mul(100).round().toNumber()
const date = (s: string | undefined, h = '10:00') => (s ? s + 'T' + h + ':00+05:30' : undefined)
const vendor = z.looseObject({
  id: z.string(),
  type: z.string(),
  name: z.string(),
  status: z.string(),
  priceRange: z.string().nullish(),
  issueSize: z.string().nullish(),
  minQty: z.number().nullish(),
  listingGain: z.string().nullish(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  listingDate: z.string().optional(),
  schedule: z.array(z.object({ event: z.string(), date: z.string() })).optional(),
  logo: z.string().nullish(),
  prospectusUrl: z.string().nullish(),
  about: z.string().nullish(),
  strengths: z.array(z.string()).nullish(),
  risks: z.array(z.string()).nullish(),
  gmp: z
    .object({
      lastUpdatedAt: z.string(),
      aggregations: z.object({ median: z.number(), min: z.number(), max: z.number() }),
    })
    .nullish(),
  subscription: z.object({ updatedAt: z.string(), timesSubscribed: z.number() }).nullish(),
})
export function adapt(input: unknown, at = new Date().toISOString()) {
  const a = vendor.parse(input),
    g = a.gmp?.aggregations
  requireThat(['EQ', 'SME'].includes(a.type), 'Unsupported issue type')
  const price = a.priceRange?.replace(/[₹ ,]/g, '').match(/^(\d+(?:\.\d+)?)(?:[-–](\d+(?:\.\d+)?))?$/)
  const cr = a.issueSize?.replace(/[, ₹]/g, '').match(/^([\d.]+)cr\.?$/i)
  const find = (event: string) => date(a.schedule?.find((s) => s.event === event)?.date)
  const gain = a.listingGain?.replace('%', '').trim()
  return recordSchema.parse({
    at,
    profile: {
      id: 'ia-' + a.id,
      name: a.name,
      category: a.type === 'EQ' ? 'Mainboard' : 'SME',
      logo: a.logo || undefined,
      open: date(a.startDate),
      close: date(a.endDate, '17:00'),
      list: date(a.listingDate),
      allot: find('Allotment finalization'),
      refund: find('Refund initiation'),
      lot: a.minQty || undefined,
      low: price ? rupees(price[1]) : undefined,
      high: price ? rupees(price[2] || price[1]) : undefined,
      size: cr ? new Decimal(cr[1]).mul(1e9).toNumber() : undefined,
      about: a.about || undefined,
      positives: a.strengths || undefined,
      risks: a.risks || undefined,
      listed: a.status === 'listed',
    },
    g: g
      ? [
          {
            at: a.gmp!.lastUpdatedAt,
            gmp: rupees(g.median),
            disputed: !price || rupees(g.max - g.min) > rupees(price[2] || price[1]) * 0.05,
          },
        ]
      : [],
    s: a.subscription ? [{ at: a.subscription.updatedAt, total: a.subscription.timesSubscribed }] : [],
    listing: gain && a.status === 'listed' ? { at, gain: Number(gain) } : undefined,
    docs: a.prospectusUrl ? [{ kind: 'RHP', url: a.prospectusUrl, at }] : [],
  })
}
type Feed = { name: string; load: () => Promise<unknown[]> }
export async function fetchFeed(url: string, headers: Record<string, string>) {
  const u = new URL(url)
  requireThat(u.protocol === 'https:' || (demo && u.hostname === '127.0.0.1'))
  const r = await fetch(u, {
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(9000),
    cache: 'no-store',
  })
  requireThat(r.ok, 'Feed HTTP ' + r.status)
  return r.json()
}
export function feeds() {
  const env = process.env,
    list: Feed[] = []
  if (demo) return list
  if (env.IPOALERTS_KEY)
    for (const status of ['open', 'upcoming', 'announced', 'listed', 'closed'])
      list.push({
        name: 'ipoalerts.in · ' + status,
        load: async () => {
          const out = []
          for (let page = 1; page <= Number(env.IPOALERTS_PAGES || 1); page++) {
            const json = await fetchFeed(
              'https://api.ipoalerts.in/ipos?status=' +
                status +
                '&type=EQ,SME&limit=3&page=' +
                page +
                (env.IPOALERTS_GMP === '1' ? '&includeGmp=true' : ''),
              { 'x-api-key': env.IPOALERTS_KEY! },
            )
            const res = z
              .object({
                ipos: z.array(z.unknown()),
                meta: z.object({ totalPages: z.number(), info: z.string().optional() }),
              })
              .parse(json)
            requireThat(!res.meta.info, 'API returned partial results')
            out.push(...res.ipos.map((v) => adapt(v)))
            if (page >= res.meta.totalPages) break
            await new Promise((r) => setTimeout(r, 1100))
          }
          return out
        },
      })
  for (const f of z
    .array(z.object({ name: z.string().min(1), url: z.url(), key: z.string().optional() }))
    .parse(JSON.parse(env.AUTHORISED_FEEDS || '[]')))
    list.push({
      name: f.name,
      load: async () =>
        z
          .array(recordSchema)
          .parse(await fetchFeed(f.url, f.key ? { Authorization: 'Bearer ' + f.key } : {})),
    })
  return list
}
export async function poll(feed: Feed) {
  const wait = Math.max(5, Number(process.env.INGEST_MINUTES || 10))
  const claim = await tx(async (c) =>
    one(
      c,
      `insert into data_providers(name,last_attempt,retry_at,demo) values($1,now(),now()+$2*interval '1 minute',$3)
 on conflict(name) do update set last_attempt=now(),retry_at=excluded.retry_at where data_providers.enabled and coalesce(data_providers.retry_at,now())<=now() returning fails`,
      [feed.name, wait, demo],
    ),
  )
  if (!claim) return
  try {
    const records = await feed.load()
    await tx(async (c) => {
      for (const r of records) await ingest(c, feed.name, r)
      await c.query('update data_providers set fails=0 where name=$1', [feed.name])
      await c.query('insert into provider_health(provider,ok,detail) values($1,true,$2)', [
        feed.name,
        records.length + ' records',
      ])
    })
    invalidate()
  } catch (e) {
    const detail =
      e instanceof z.ZodError
        ? 'Schema change at ' + e.issues[0].path.join('.')
        : e instanceof Error && e.message.startsWith('Feed HTTP')
          ? e.message
          : 'Provider unavailable or partial response'
    await tx(async (c) => {
      await c.query(
        "update data_providers set fails=fails+1,retry_at=now()+$2*interval '1 minute' where name=$1",
        [feed.name, Math.min(360, wait * 2 ** Math.min(6, claim.fails + 1))],
      )
      await c.query('insert into provider_health(provider,ok,detail) values($1,false,$2)', [
        feed.name,
        detail,
      ])
    })
  }
}
