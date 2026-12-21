import { afterAll, beforeAll, it, expect } from 'vitest'
import { cluster } from '../scripts/cluster'
import { createServer } from 'node:http'
import { createHmac } from 'node:crypto'
let server: Awaited<ReturnType<typeof cluster>>, db: typeof import('../lib/db')
beforeAll(async () => {
  server = await cluster(36000 + (process.pid % 18000))
  db = await import('../lib/db')
  await (await import('../scripts/migrate')).migrate()
})
afterAll(async () => {
  await db?.pool.end()
  await server?.stop()
})
it('fetches, retains snapshots, evaluates for two users, leases one retry per event and isolates private data', async () => {
  const { tx, one, rows } = db,
    { market, ingest, poll, fetchFeed } = await import('../lib/market')
  const { drain, scan, unsubscribe } = await import('../lib/alerts')
  const { tick } = await import('../lib/jobs')
  const { act, state } = await import('../lib/service')
  const { defaults } = await import('../lib/model')
  const now = Date.now()
  const snapshot = (v: number, offset: number) => ({
    at: new Date(now - offset).toISOString(),
    profile: {
      name: 'Synthetic test',
      category: 'Mainboard',
      id: 'synthetic',
      open: new Date(now - 86400000).toISOString(),
      close: new Date(now + 86400000).toISOString(),
      high: 10000,
    },
    g: [{ at: new Date(now - offset).toISOString(), gmp: v }],
  })
  const feed = createServer((req, res) => {
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify([snapshot(2100, 20000)]))
  })
  await new Promise<void>((r) => feed.listen(0, '127.0.0.1', r))
  const addr = feed.address() as { port: number }
  try {
    await poll({ name: 'Synthetic', load: () => fetchFeed('http://127.0.0.1:' + addr.port, {}) })
  } finally {
    feed.close()
  }
  const users = await tx(async (c) => {
    const a = await rows(
      c,
      "insert into users(email,verified) values ('demo1@example.invalid',true),('demo2@example.invalid',true) returning id",
    )
    for (const u of a) {
      await c.query('insert into user_preferences(user_id,data) values($1,$2)', [
        u.id,
        { ...defaults, consent: true, frequency: 'Instant', quietStart: 0, quietEnd: 0 },
      ])
      await c.query('insert into alert_rules(user_id,data) values($1,$2)', [
        u.id,
        {
          name: 'Synthetic rule',
          category: 'Mainboard',
          join: 'AND',
          conditions: [{ field: 'gmp', op: 'above', value: 25, minutes: 60 }],
          hysteresis: 1,
          cooldown: 30,
        },
      ])
    }
    await scan(c)
    return a
  })
  const [a, b] = users
  const record = snapshot(3000, 1000)
  await tx(async (c) => {
    await ingest(c, 'Synthetic', record)
    await ingest(c, 'Synthetic', record)
    const [i] = await market(c)
    expect(i.g).toHaveLength(2)
    expect(i.source).toEqual('Synthetic')
    expect(i.observed).toBe(record.at)
    await scan(c)
    await scan(c)
    expect(await rows(c, 'select * from alert_events')).toHaveLength(2)
  })
  const ids = new Set<string>()
  await drain(async (m) => {
    ids.add(m.id)
    throw Error('timeout')
  })
  expect(ids.size).toBe(2)
  await tx((c) => c.query('update notification_deliveries set due=now()'))
  const received: string[] = []
  async function deliver(m: { id: string; email: string }) {
    expect(ids.has(m.id)).toBe(true)
    received.push(m.email)
    return m.id
  }
  await Promise.all([drain(deliver), drain(deliver)])
  expect(received.sort()).toEqual(['demo1@example.invalid', 'demo2@example.invalid'])
  const token = await tx(async (c) => {
    const mails = await rows(c, 'select * from notification_deliveries')
    expect(mails).toHaveLength(1)
    expect(mails[0].attempts).toBe(2)
    expect(await rows(c, 'select * from alert_rules where user_id=$1', [b.id])).toHaveLength(0)
    return mails[0].body.split('?t=')[1]
  }, a.id)
  await tx((c) => unsubscribe(c, token))
  await expect(tx((c) => unsubscribe(c, token + 'x'))).rejects.toThrow()
  await act(a.id, 'user', 'watch', { ipo: 'synthetic', on: true })
  expect((await state(b as any)).watch).toEqual([])
  await expect(act(a.id, 'user', 'admin', {})).rejects.toThrow()
  await expect(act(b.id, 'user', 'position', { id: a.id, data: {} })).rejects.toThrow()
  expect(await tick()).toEqual({ ran: true })
  expect((await tx((c) => one(c, 'select count(*) n from system_jobs'))).n).toBe('1')
})
it('handles signed subscription updates idempotently', async () => {
  const { payment } = await import('../lib/billing'),
    { tx, one } = db
  await tx((c) =>
    c.query(
      "insert into user_subscriptions(user_id,plan,status,external_id) select id,'Pro','created','subscription' from users limit 1; update subscription_plans set monthly_id='plan_pro' where id='Pro'",
    ),
  )
  const body = JSON.stringify({
    created_at: 1234,
    payload: {
      subscription: {
        entity: { id: 'subscription', plan_id: 'plan_pro', status: 'active', current_end: 2000000000 },
      },
      payment: { entity: { id: 'payment', amount: 12900, status: 'captured' } },
    },
  })
  process.env.RAZORPAY_WEBHOOK_SECRET = 'synthetic'
  const h = createHmac('sha256', 'synthetic').update(body).digest('hex')
  await expect(payment(body, 'bad', 'test')).rejects.toThrow()
  await payment(body, h, 'test')
  await payment(body, h, 'test')
  expect(await tx((c) => one(c, 'select count(*) n from payment_transactions'))).toEqual({ n: '1' })
})

it('checks hosted RPC ownership under authenticated and anonymous roles', async () => {
  const fs = await import('node:fs/promises')
  const { tx, one } = db
  await tx(async (c) => {
    await c.query(`create role anon nologin;create role authenticated nologin;create schema auth;
 create function auth.uid() returns uuid language sql stable as $$ select current_setting('test.user_id')::uuid $$;
 create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('email',auth.uid()::text||'@example.invalid') $$;
 grant usage on schema auth to authenticated;`)
    await c.query(await fs.readFile('supabase/hosted.sql', 'utf8'))
    await c.query('set local role anon')
    expect((await one(c, 'select public.sentinel_board() as board')).board.ipos).toEqual([])
    expect(
      (
        await one(
          c,
          "select has_function_privilege(current_user,'public.sentinel_account(text,jsonb)','execute') as access",
        )
      ).access,
    ).toBe(false)
    await c.query(
      "reset role;set local role authenticated;set local test.user_id='10000000-0000-0000-0000-000000000001'",
    )
    await c.query("select public.sentinel_account('prefs',$1)", [{ data: { theme: 'light' } }])
    const data = await one(c, "select public.sentinel_account('state','{}') as me")
    expect(data.me.prefs.theme).toBe('light')
    await c.query("set local test.user_id='10000000-0000-0000-0000-000000000002'")
    expect((await one(c, "select public.sentinel_account('state','{}') as me")).me.prefs).toEqual({})
  })
})

it('enforces paid portfolio and active alert counts inside server mutations', async () => {
  const { act } = await import('../lib/service')
  const { tx, one } = db
  const u = await tx((c) => one(c, "select id from users where email='demo2@example.invalid'"))
  await tx((c) => c.query('delete from user_subscriptions where user_id=$1', [u.id]))
  process.env.BILLING_ENABLED = '1'
  try {
    await expect(act(u.id, 'user', 'position', {})).rejects.toMatchObject({ status: 403 })
    const q = { field: 'total', minutes: 60, op: 'above', value: 2 }
    const data = {
      name: 'test',
      join: 'AND',
      category: 'All',
      conditions: [q],
      cooldown: 5,
      hysteresis: 1,
    }
    await expect(
      act(u.id, 'user', 'rule', { enabled: true, data: { ...data, conditions: [q, q] } }),
    ).rejects.toMatchObject({ status: 403 })
    for (let n = 0; n < 2; n++) await act(u.id, 'user', 'rule', { enabled: true, data })
    await expect(act(u.id, 'user', 'rule', { enabled: true, data })).rejects.toMatchObject({
      status: 403,
    })
  } finally {
    process.env.BILLING_ENABLED = '0'
  }
})
