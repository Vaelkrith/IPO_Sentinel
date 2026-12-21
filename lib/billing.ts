import { createHmac } from 'node:crypto'
import { z } from 'zod'
import { tx, one, requireThat, type DB } from './db'
import { billing, equal } from './alerts'
export function verified(raw: string, header: string, secret = process.env.RAZORPAY_WEBHOOK_SECRET) {
  return !!secret && equal(createHmac('sha256', secret).update(raw).digest('hex'), header)
}
async function razor(path: string, method = 'GET', data?: unknown) {
  requireThat(
    billing() && process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET,
    'Billing is unavailable',
    503,
  )
  const res = await fetch('https://api.razorpay.com/v1/' + path, {
    method,
    headers: {
      Authorization:
        'Basic ' +
        Buffer.from(process.env.RAZORPAY_KEY_ID + ':' + process.env.RAZORPAY_KEY_SECRET).toString(
          'base64',
        ),
      'Content-Type': 'application/json',
    },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(10000),
  })
  requireThat(
    res.ok,
    'Payment request refused. UPI mandates require cancellation and a new subscription.',
    502,
  )
  return res.json()
}
export async function checkout(c: DB, user: string, input: unknown) {
  const { period, plan } = z
    .object({ period: z.enum(['monthly', 'annual']), plan: z.enum(['Free', 'Pro', 'Premium']) })
    .parse(input)
  const sub = await one(c, 'select * from user_subscriptions where user_id=$1 for update', [user])
  if (plan === 'Free') {
    requireThat(sub && sub.external_id)
    await razor('subscriptions/' + sub.external_id + '/cancel', 'POST', {
      cancel_at_cycle_end: sub.status === 'active' ? 1 : 0,
    })
    await c.query('update user_subscriptions set status=$2,pending=null where user_id=$1', [
      user,
      sub.status === 'active' ? 'cancelling' : 'cancelled',
    ])
    return {}
  }
  const p = await one(c, 'select * from subscription_plans where id=$1', [plan]),
    plan_id = p[period + '_id']
  requireThat(plan_id && /^plan_\w+$/.test(plan_id), 'Configure a Razorpay plan ID first.')
  const product = await razor('plans/' + plan_id)
  requireThat(
    product.item?.currency === 'INR' &&
      product.item.amount === p[period] &&
      product.period === (period === 'annual' ? 'yearly' : 'monthly') &&
      product.interval === 1,
    'Price or interval mismatch.',
  )
  if (sub?.status === 'active') {
    await razor('subscriptions/' + sub.external_id, 'PATCH', {
      plan_id,
      schedule_change_at: 'cycle_end',
    })
    await c.query('update user_subscriptions set pending=$2 where user_id=$1', [
      user,
      plan + ' · ' + period,
    ])
    return {}
  }
  if (sub?.status === 'created' && sub.plan === plan && sub.period === period)
    return { url: sub.checkout }
  requireThat(
    !sub || ['expired', 'cancelled', 'completed'].includes(sub.status),
    'Resolve your pending mandate before subscribing.',
  )
  const r = await razor('subscriptions', 'POST', {
    plan_id,
    total_count: period === 'annual' ? 5 : 60,
    customer_notify: 1,
    notes: { user },
  })
  requireThat(/^https:\/\/(rzp\.io|razorpay\.com)\//.test(r.short_url), 'Invalid checkout link')
  await c.query(
    `insert into user_subscriptions(user_id,plan,external_id,status,period,checkout) values($1,$2,$3,'created',$4,$5) on conflict(user_id) do update set plan=$2,external_id=$3,status='created',period=$4,checkout=$5,expires=null,last_event=0,pending=null`,
    [user, plan, r.id, period, r.short_url],
  )
  return { url: r.short_url }
}
export async function payment(raw: string, signature: string, eventId: string) {
  requireThat(verified(raw, signature) && eventId, 'Invalid signature', 401)
  const event = JSON.parse(raw),
    r = event.payload.subscription?.entity,
    p = event.payload.payment?.entity
  if (!r) return
  return tx(async (c) => {
    if (
      !(await one(c, 'insert into payment_events(id) values($1) on conflict do nothing returning id', [
        eventId,
      ]))
    )
      return
    const sub = await one(c, 'select * from user_subscriptions where external_id=$1 for update', [r.id])
    requireThat(sub, 'Unmatched subscription', 409)
    if (p)
      await c.query(
        `insert into payment_transactions(id,user_id,amount,status,invoice) values($1,$2,$3,$4,$5) on conflict(id) do update set status=$4`,
        [p.id, sub.user_id, p.amount, p.status, p.invoice_id],
      )
    if (event.created_at < Number(sub.last_event)) return
    const plan = await one(c, 'select * from subscription_plans where monthly_id=$1 or annual_id=$1', [
      r.plan_id,
    ])
    requireThat(plan, 'Unknown plan')
    const grace = ['pending', 'halted'].includes(r.status)
    const status = grace ? 'grace' : r.status
    const expires = grace
      ? sub.status === 'grace'
        ? sub.expires
        : new Date(Date.now() + 3 * 86400000)
      : r.current_end
        ? new Date(r.current_end * 1000)
        : null
    await c.query(
      "update user_subscriptions set plan=$2,status=$3,period=$4,expires=$5,last_event=$6,pending=case when plan<>$2 or $3<>'active' then null else pending end where user_id=$1",
      [
        sub.user_id,
        plan.id,
        status,
        r.plan_id === plan.monthly_id ? 'monthly' : 'annual',
        expires,
        event.created_at,
      ],
    )
  })
}
export async function invoice(c: DB, user: string, id: string) {
  requireThat(
    /^inv_\w+$/.test(id) &&
      (await one(c, 'select id from payment_transactions where user_id=$1 and invoice=$2', [user, id])),
  )
  return { url: (await razor('invoices/' + id)).short_url }
}
