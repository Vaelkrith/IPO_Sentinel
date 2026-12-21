import {
  type IPO,
  type Prefs,
  type Rule,
  type Cond,
  bids,
  last,
  stale,
  change,
  phase,
  describe,
  day,
  premium,
  min,
  gain,
  ist,
  defaults,
  scores,
  stamp,
} from './model'
import { type DB, tx, one, rows, demo, requireThat } from './db'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { digests } from './digests'
import { rule as ruleSchema } from './schema'
import { market } from './market'
export type EvalState = {
  latch: boolean[]
  matched: boolean
  fired?: number
  risk?: number
  sequence: number
}
export function evaluate(
  rule: Rule,
  i: IPO,
  prior?: EvalState,
  now = Date.now(),
  risk?: number,
  created = now,
) {
  const b = bids(i),
    p = last(i),
    hours = (Date.parse(i.close || '') - now) / 3600000
  const gBad = stale(p?.at, now) || p?.disputed,
    sBad = stale(b?.at, now)
  const current = phase(i, now),
    disabled = !!(current === 'Listed' || current === 'Closed')
  const riskChange = risk != null && prior?.risk != null ? Math.abs(risk - prior.risk) : undefined
  const value = (q: Cond): number | boolean | undefined => {
    switch (q.field) {
      case 'new':
        return (
          i.category === 'Mainboard' && Date.parse(i.first) > created && now - Date.parse(i.first) < day
        )
      case 'open':
        return current === 'Open'
      case 'closing':
        return hours >= 0 && hours <= q.value
      case 'allot':
        return !!i.results
      case 'listed':
        return current === 'Listed'
      case 'gain':
        return gain(i)
      case 'stale':
        return !disabled && (gBad || (current === 'Open' && sBad))
      case 'amount':
        return min(i) != null ? min(i)! / 100 : undefined
      case 'remaining':
        return Number.isFinite(hours) && hours >= 0 ? hours : undefined
      case 'risk':
        return gBad || sBad ? undefined : riskChange
      case 'qib':
      case 'total':
      case 'retail':
        return sBad || disabled ? undefined : b?.[q.field]
      default:
        if (gBad || disabled) return
        if (q.field === 'gmp') return premium(i, p?.gmp)
        if (q.field === 'rupees') return p!.gmp / 100
        const d = change(i, q.minutes)
        if (d == null) return
        return q.field === 'rise' ? d : q.field === 'fall' ? -d : Math.abs(d)
    }
  }
  const values = rule.conditions.map(value)
  const latch = values.map((v, k) => {
    const q = rule.conditions[k],
      old = prior?.latch[k] || false
    if (v == null) return old
    if (typeof v === 'boolean') return v
    const h = old ? rule.hysteresis : 0
    return q.op === 'above' ? v > q.value - h : v < q.value + h
  })
  const matched = rule.join === 'AND' ? latch.every(Boolean) : latch.some(Boolean)
  const valid =
    rule.join === 'AND' ? values.every((v) => v != null) : values.some((v, k) => v != null && latch[k])
  const event = rule.conditions.some((q) =>
    ['new', 'open', 'allot', 'listed', 'stale'].includes(q.field),
  )
  const fire =
    matched &&
    valid &&
    !prior?.matched &&
    (!!prior || (event && Date.parse(i.first) > created)) &&
    (!prior?.fired || now - prior.fired >= rule.cooldown * 60000)
  const state: EvalState = {
    latch,
    matched: (matched && valid) || (!valid && !!prior?.matched && matched),
    risk,
    sequence: (prior?.sequence || 0) + Number(fire),
    fired: fire ? now : prior?.fired,
  }
  return { fire, state }
}
export function quiet(p: Prefs, date: number) {
  const h = new Date(date + 19800000).getUTCHours()
  const { quietStart: a, quietEnd: b } = p
  return a === b ? false : a < b ? h >= a && h < b : h >= a || h < b
}
export function due(p: Prefs, now: number) {
  let t = now
  if (p.frequency !== 'Instant') {
    t = Date.parse(ist(now) + 'T' + String(p.digestHour).padStart(2, '0') + ':00:00+05:30')
    if (t <= now) t += day
    if (p.frequency === 'Weekly') while (new Date(t + 19800000).getUTCDay() !== 1) t += day
  }
  while (quiet(p, t)) t += 3600000
  return new Date(t)
}
export const billing = () =>
  (!demo || process.env.NODE_ENV === 'test') && process.env.BILLING_ENABLED === '1'
export const entitlement = (
  sub?: { plan: string; status: string; expires?: string },
  enabled = billing(),
) =>
  !enabled
    ? 'Premium'
    : sub &&
        ['active', 'grace', 'cancelling'].includes(sub.status) &&
        Date.parse(sub.expires || '') > Date.now()
      ? sub.plan
      : 'Free'
export function signature(t: string) {
  requireThat(
    process.env.UNSUBSCRIBE_SECRET && process.env.UNSUBSCRIBE_SECRET.length >= 32,
    'Missing unsubscribe secret',
    503,
  )
  return createHmac('sha256', process.env.UNSUBSCRIBE_SECRET).update(t).digest('hex')
}
export function equal(a: string, b: string) {
  return Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b))
}
export async function unsubscribe(c: DB, token: string) {
  const [id, v, sig] = token.split('.')
  requireThat(sig && equal(sig, signature(id + '.' + v)), 'Invalid link')
  await c.query(
    `update user_preferences set data=data||'{"consent":false,"paused":true}'::jsonb,unsubscribe_version=unsubscribe_version+1 where user_id=$1 and unsubscribe_version=$2`,
    [id, v],
  )
}
export async function queue(c: DB, user: string, subject: string, message: string) {
  requireThat(
    demo || process.env.APP_ORIGIN?.startsWith('https://'),
    'Set the canonical application URL',
    503,
  )
  const p = await one(c, 'select * from user_preferences where user_id=$1', [user])
  const token = user + '.' + p.unsubscribe_version
  const url =
    (demo ? 'http://localhost:' + (process.env.PORT || 3000) : process.env.APP_ORIGIN) +
    '/api/unsubscribe?t=' +
    token +
    '.' +
    signature(token)
  const body =
    (demo ? 'Synthetic demonstration data\n' : '') +
    message +
    '\n\nGMP is unofficial. This is an observation, not a forecast.\nUnsubscribe: ' +
    url
  return (
    await one(
      c,
      'insert into notification_deliveries(user_id,subject,body) values($1,$2,$3) returning id',
      [user, subject, body],
    )
  ).id
}
export async function scan(c: DB, now = Date.now()) {
  const cfg = (await one(c, 'select data from configuration')).data
  if (!cfg.alerts) return
  const all = await market(c)
  const risk = new Map<string, number>()
  for (const i of all) {
    const score = scores(i, cfg.weights, now)
    if (score.risk != null) risk.set(i.id, score.risk)
    await c.query(
      `insert into ipo_risk_scores(ipo_id,data) select $1,$2 where (select data from ipo_risk_scores where ipo_id=$1 order by at desc limit 1) is distinct from $2`,
      [i.id, { ...score, weights: cfg.weights }],
    )
  }
  let cursor = '00000000-0000-0000-0000-000000000000'
  for (;;) {
    const batch = await rows(
      c,
      `select r.*,p.data prefs, to_jsonb(s) sub,pl.alerts from (select *,row_number() over(partition by user_id order by created,id) as n from alert_rules where enabled) r join user_preferences p using(user_id) join users u on u.id=r.user_id left join user_subscriptions s using(user_id) join subscription_plans pl on pl.id=case when $2=false then 'Premium' when s.status in ('active','grace','cancelling') and s.expires>now() then s.plan else 'Free' end where r.id>$1 and u.verified and r.n<=pl.alerts order by r.id limit 200`,
      [cursor, billing()],
    )
    if (!batch.length) break
    const prior = new Map(
      (
        await rows(c, 'select * from alert_evaluation_state where rule_id=any($1)', [
          batch.map((r) => r.id),
        ])
      ).map((s) => [s.rule_id + s.ipo_id, s.state]),
    )
    const states = []
    for (const r of batch) {
      const checked = ruleSchema.safeParse(r.data)
      if (!checked.success) continue
      const rule = checked.data,
        p: Prefs = { ...defaults, ...r.prefs }
      if (entitlement(r.sub) === 'Free') {
        p.frequency = 'Daily'
        if (rule.conditions.length > 1) continue
      }
      for (const i of all) {
        if (rule.ipo ? i.id !== rule.ipo : rule.category !== 'All' && i.category !== rule.category)
          continue
        const old = prior.get(r.id + i.id)
        const { state, fire } = evaluate(rule, i, old, now, risk.get(i.id), +r.created)
        if (JSON.stringify(state) !== JSON.stringify(old))
          states.push({ rule_id: r.id, ipo_id: i.id, state })
        if (!fire || !p.consent || p.paused) continue
        const text =
          i.name +
          ' · ' +
          rule.name +
          '\n' +
          rule.conditions.map(describe).join(' ' + rule.join + ' ') +
          '\nObserved ' +
          stamp(now) +
          ' · ' +
          [...new Set([i.source, last(i)?.source, bids(i)?.source].filter(Boolean))].join(', ')
        await c.query(
          'insert into alert_events(user_id,rule_id,ipo_id,due,message,dedup) values($1,$2,$3,$4,$5,$6) on conflict do nothing',
          [
            r.user_id,
            r.id,
            i.id,
            due(p, now),
            text,
            [r.id, i.id, r.created.toISOString(), state.sequence].join(':'),
          ],
        )
      }
    }
    if (states.length)
      await c.query(
        'insert into alert_evaluation_state select * from jsonb_to_recordset($1) as x(rule_id uuid,ipo_id text,state jsonb) on conflict(rule_id,ipo_id) do update set state=excluded.state where alert_evaluation_state.state is distinct from excluded.state',
        [JSON.stringify(states)],
      )
    cursor = batch.at(-1)!.id
  }
  await digests(c, all, now)
  const ready = await rows(
    c,
    `select distinct user_id from alert_events where delivery_id is null and due<=clock_timestamp() limit 500`,
  )
  for (const { user_id } of ready) {
    const events = await rows(
      c,
      'select * from alert_events where user_id=$1 and delivery_id is null and due<=clock_timestamp() order by at limit 50 for update skip locked',
      [user_id],
    )
    if (!events.length) continue
    const id = await queue(
      c,
      user_id,
      'IPO Sentinel · ' + events.length + ' alert' + (events.length === 1 ? '' : 's'),
      events.map((e) => e.message).join('\n\n'),
    )
    await c.query('update alert_events set delivery_id=$1 where id=any($2)', [
      id,
      events.map((e) => e.id),
    ])
  }
}
type Mail = { id: string; email: string; subject: string; body: string }
export async function send(m: Mail) {
  if (demo) return 'local-' + m.id
  requireThat(process.env.RESEND_KEY && process.env.MAIL_FROM, 'Mail unavailable', 503)
  const url = m.body.split('Unsubscribe: ').at(-1)!
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.RESEND_KEY,
      'Content-Type': 'application/json',
      'Idempotency-Key': 'sentinel/' + m.id,
    },
    body: JSON.stringify({
      from: process.env.MAIL_FROM,
      to: m.email,
      subject: m.subject,
      text: m.body,
      headers: {
        'List-Unsubscribe': '<' + url + '>',
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      },
    }),
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw new Error('Email provider rejected request')
  return (await res.json()).id as string
}
export async function drain(sender = send, max = 50) {
  for (let n = 0; n < max; n++) {
    const mail = await tx(async (c) => {
      const m = await one(
        c,
        `select d.*,u.email,p.data from notification_deliveries d join users u on u.id=d.user_id join user_preferences p using(user_id) where status in ('queued','retry','sending') and due<=clock_timestamp() order by due limit 1 for update of d skip locked`,
      )
      if (!m) return null
      const pref = { ...defaults, ...m.data }
      let status = 'sending'
      if (!pref.consent || pref.paused) status = 'suppressed'
      else if (Date.now() - m.created > 23 * 3600000 || m.attempts >= 6) status = 'failed'
      else if (
        (quiet(pref, Date.now()) && m.subject !== 'Test email') ||
        Number(
          (
            await one(
              c,
              "select count(*) n from notification_deliveries where user_id=$1 and status in ('sent','sending','captured') and created>now()-interval '1 hour'",
              [m.user_id],
            )
          ).n,
        ) >= 10
      )
        status = 'queued'
      await c.query(
        "update notification_deliveries set status=$2,due=now()+interval '5 minutes',attempts=attempts+$3 where id=$1",
        [m.id, status, Number(status === 'sending')],
      )
      return status === 'sending' ? m : false
    })
    if (mail === null) break
    if (!mail) continue
    try {
      const receipt = await sender(mail as Mail)
      await tx((c) =>
        c.query('update notification_deliveries set status=$2,receipt=$3,error=null where id=$1', [
          mail.id,
          demo ? 'captured' : 'sent',
          receipt,
        ]),
      )
    } catch {
      await tx((c) =>
        c.query(
          "update notification_deliveries set status=case when attempts>=6 then 'failed' else 'retry' end,error='Transport failure',due=now()+power(2,attempts)*interval '1 minute' where id=$1 and status='sending'",
          [mail.id],
        ),
      )
    }
    if (!demo) await new Promise((r) => setTimeout(r, 150))
  }
}
