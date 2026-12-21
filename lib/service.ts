import { z } from 'zod'
import { tx, one, rows, requireThat, demo, type DB, Problem } from './db'
import { prefs, rule, position, plan, config } from './schema'
import { defaults, phase, type IPO, type State } from './model'
import { entitlement, billing, queue, drain } from './alerts'
import { current, ingest, invalidate } from './market'
import { checkout, invoice } from './billing'
import { removeAccount } from './auth'
import { research } from './research'

async function context(user?: string) {
  return tx(async (c) => {
    const config = (await one(c, 'select data from configuration')).data
    const plans = await rows(c, 'select * from subscription_plans order by monthly')
    const sub = user
      ? await one(
          c,
          'select plan,status,period,expires,pending,checkout from user_subscriptions where user_id=$1',
          [user],
        )
      : undefined
    const plan = plans.find((p) => p.id === entitlement(sub))!
    return { config, plans, sub, plan }
  })
}
export async function state(u?: { id: string; email: string; guest: boolean; role: string }) {
  const { config, plans, sub, plan } = await context(u?.id)
  const all = await current()
  const paid = plan.id !== 'Free'
  const ipos = all.map((i) => ({
    ...i,
    preClose: paid ? i.preClose : undefined,
    g: i.g.slice(paid ? -5000 : -64),
    s: i.s.slice(paid ? -5000 : -1),
    fin: paid ? i.fin : [],
    docs: i.docs.map(({ excerpt, ...d }) => d),
  }))
  const common = {
    ipos,
    config,
    plans: plans.map(({ id, monthly, annual, alerts, research }) => ({
      id,
      monthly,
      annual,
      alerts,
      research,
    })),
    plan: plans
      .map(({ id, monthly, annual, alerts, research }) => ({ id, monthly, annual, alerts, research }))
      .find((p) => p.id === plan.id),
    sub,
    billing: billing(),
    admin: u?.role === 'admin',
    demo,
    email: u && !u.guest ? u.email : undefined,
    google: !demo && process.env.GOOGLE_ENABLED === '1',
  }
  if (!u)
    return {
      ...common,
      prefs: defaults,
      watch: demo ? ['demo-01', 'demo-04'] : [],
      rules: [],
      history: [],
      mail: [],
      positions: [],
      payments: [],
    }
  return tx(
    async (c) => ({
      ...common,
      prefs: { ...defaults, ...(await one(c, 'select data from user_preferences'))?.data },
      watch: (await rows(c, 'select ipo_id from watchlists')).map((r) => r.ipo_id),
      rules: (await rows(c, 'select id,enabled,data from alert_rules order by created desc')).map(
        (r) => ({ ...r.data, id: r.id, enabled: r.enabled }),
      ),
      history: await rows(
        c,
        "select e.at,message,coalesce(d.status,'scheduled') status from alert_events e left join notification_deliveries d on d.id=e.delivery_id order by e.at desc limit 100",
      ),
      mail: await rows(
        c,
        'select id,subject,body,created,status from notification_deliveries order by created desc limit 20',
      ),
      positions: paid
        ? (await rows(c, 'select id,data from portfolio_applications order by created desc')).map(
            (r) => ({ ...r.data, id: r.id }),
          )
        : [],
      payments: await rows(
        c,
        'select at,amount,status,invoice from payment_transactions order by at desc',
      ),
    }),
    u.id,
  )
}
export async function report(c: DB) {
  return {
    users: await rows(
      c,
      'select id,email,created,last_seen,verified from users where not guest order by last_seen desc limit 200',
    ),
    providers: await rows(c, 'select * from data_providers'),
    health: await rows(c, 'select * from provider_health order by at desc limit 50'),
    jobs: await rows(c, 'select * from system_jobs order by at desc limit 30'),
    audit: await rows(c, 'select id,user_id,action,at from audit_logs order by at desc limit 50'),
    deliveries: await rows(c, 'select status,count(*) from notification_deliveries group by status'),
    usage: await one(
      c,
      "select pg_database_size(current_database()) as bytes,(select count(*) from users) as users,(select count(*) from users where last_seen>now()-interval '30 days') as active",
    ),
    plans: await rows(c, 'select * from subscription_plans order by monthly'),
  }
}
export async function act(user: string, role: string, a: string, b: Record<string, unknown>) {
  const { config: cfg, plan: access, sub } = await context(user)
  const free = access.id === 'Free'
  if (a === 'export')
    return tx(
      async (c) => ({
        preferences: await rows(c, 'select data from user_preferences'),
        applications: await rows(c, 'select * from portfolio_applications'),
        transactions: await rows(c, 'select * from portfolio_transactions'),
        watch: await rows(c, 'select * from watchlists'),
        rules: await rows(c, 'select * from alert_rules'),
        events: await rows(c, 'select * from alert_events'),
        payments: await rows(c, 'select * from payment_transactions'),
        subscriptions: await rows(c, 'select * from user_subscriptions'),
        usage: await rows(c, 'select * from ai_usage'),
        mail: await rows(c, 'select * from notification_deliveries'),
      }),
      user,
    )
  if (a === 'deleteAccount') {
    requireThat(
      b.confirm === 'DELETE' && (!sub || ['expired', 'cancelled', 'completed'].includes(sub.status)),
      'Cancel any running subscription first and type DELETE.',
    )
    await removeAccount(user)
    return {}
  }
  if (a === 'research') {
    requireThat(cfg.research, 'Research paused')
    const all = await current(),
      i = all.find((t) => t.id === b.ipo)
    requireThat(i)
    requireThat(!free || !b.other, 'Pro required', 403)
    return research(
      user,
      access.research,
      i,
      z.string().trim().min(2).max(400).parse(b.question),
      all.find((t) => t.id === b.other),
    )
  }
  if (a === 'admin') {
    requireThat(role === 'admin', 'Admin access required', 403)
    return tx(report)
  }
  const result = await tx(async (c) => {
    const pref = await one(c, 'select * from user_preferences where user_id=$1 for update', [user])
    const id = b.id ? z.uuid().parse(b.id) : undefined
    switch (a) {
      case 'watch': {
        const ipo = z.string().max(100).parse(b.ipo)
        requireThat(await one(c, 'select id from ipos where id=$1 and not archived', [ipo]))
        if (b.on === true)
          await c.query('insert into watchlists values($1,$2) on conflict do nothing', [user, ipo])
        else await c.query('delete from watchlists where user_id=$1 and ipo_id=$2', [user, ipo])
        break
      }
      case 'prefs': {
        const p = prefs.parse(b.data)
        requireThat(
          !free || (p.frequency === 'Daily' && !p.research),
          'Upgrade to change frequency',
          403,
        )
        requireThat(access.id === 'Premium' || !p.research, 'Premium required', 403)
        await c.query(
          'update user_preferences set data=$2,unsubscribe_version=unsubscribe_version+$3 where user_id=$1',
          [user, p, Number(p.consent !== !!pref.data.consent)],
        )
        if (!p.consent || p.paused) {
          await c.query(
            "update notification_deliveries set status='suppressed' where user_id=$1 and status in ('queued','retry')",
            [user],
          )
          await c.query('delete from alert_events where user_id=$1 and delivery_id is null', [user])
        }
        break
      }
      case 'test':
        requireThat(
          pref.data.consent && !pref.data.paused && cfg.alerts,
          'Enable email consent and resume alerts first.',
        )
        await queue(c, user, 'Test email', 'Your IPO Sentinel email settings are working.')
        break
      case 'removeRule':
        await c.query('delete from alert_rules where user_id=$1 and id=$2', [user, id])
        break
      case 'rule': {
        requireThat(cfg.alerts, 'Alerts are paused by the administrator.')
        const v = rule.parse(b.data),
          enabled = z.boolean().parse(b.enabled)
        if (enabled) {
          requireThat(!free || v.conditions.length === 1, 'Multi-condition alerts require Pro', 403)
          if (!pref.data.consent && b.consent === true)
            await c.query(
              `update user_preferences set data=data||'{"consent":true}'::jsonb where user_id=$1`,
              [user],
            )
          requireThat(pref.data.consent || b.consent === true, 'Email consent required')
          const count = Number(
            (
              await one(
                c,
                'select count(*) n from alert_rules where user_id=$1 and enabled and id is distinct from $2',
                [user, id],
              )
            ).n,
          )
          requireThat(count < access.alerts, 'Your active rule limit has been reached', 403)
        }
        if (id) {
          requireThat(
            await one(
              c,
              'update alert_rules set data=$3,enabled=$4,ipo_id=$5,created=now() where id=$1 and user_id=$2 returning id',
              [id, user, v, enabled, v.ipo],
            ),
            'Rule unavailable',
            404,
          )
          await c.query('delete from alert_evaluation_state where rule_id=$1', [id])
        } else
          await c.query('insert into alert_rules(user_id,ipo_id,data,enabled) values($1,$2,$3,$4)', [
            user,
            v.ipo,
            v,
            enabled,
          ])
        break
      }
      case 'position': {
        requireThat(!free, 'Pro required', 403)
        const v = position.parse(b.data)
        const r = id
          ? await one(
              c,
              'update portfolio_applications set data=$1,ipo_id=$2 where user_id=$3 and id=$4 returning id',
              [v, v.ipo, user, id],
            )
          : await one(
              c,
              'insert into portfolio_applications(data,ipo_id,user_id) values($1,$2,$3) returning id',
              [v, v.ipo, user],
            )
        requireThat(r, 'Application unavailable', 404)
        await c.query(
          'insert into portfolio_transactions(user_id,application_id,data) values ($1,$2,$3)',
          [user, r.id, v],
        )
        break
      }
      case 'removePosition':
        await c.query('delete from portfolio_applications where user_id=$1 and id=$2', [user, id])
        break
      case 'checkout':
        return checkout(c, user, b)
      case 'invoice':
        return invoice(c, user, z.string().parse(b.invoice))
      default: {
        requireThat(role === 'admin', 'Admin access required', 403)
        if (a === 'config') await c.query('update configuration set data=$1', [config.parse(b.data)])
        else if (a === 'correct') {
          await ingest(c, 'Admin correction', b.data, true)
          invalidate()
        } else if (a === 'archive' || a === 'unlock') {
          await c.query(
            a === 'archive'
              ? 'update ipos set archived=$2 where id=$1'
              : 'update ipos set locked=$2 where id=$1',
            [z.string().parse(b.ipo), a === 'archive' ? z.boolean().parse(b.on) : false],
          )
          invalidate()
        } else if (a === 'plan') {
          const p = plan.parse(b.data)
          await c.query(
            'update subscription_plans set monthly=$2,annual=$3,alerts=$4,research=$5,monthly_id=$6,annual_id=$7 where id=$1',
            [p.id, p.monthly, p.annual, p.alerts, p.research, p.monthly_id || null, p.annual_id || null],
          )
        } else throw new Problem('Unknown action')
        await c.query('insert into audit_logs(user_id,action,details) values ($1,$2,$3)', [user, a, b])
      }
    }
    return {}
  })
  if (a === 'test') await drain()
  return result
}
