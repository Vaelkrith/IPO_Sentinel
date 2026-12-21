import { tx, one, demo } from './db'
import { feeds, poll } from './market'
import { scan, drain } from './alerts'
export async function tick() {
  const start = Date.now()
  try {
    for (const f of feeds()) await poll(f)
    const ran = await tx(async (c) => {
      if (!(await one(c, 'select pg_try_advisory_xact_lock(7264308) as ok')).ok) return false
      await scan(c)
      await c.query(`delete from limits where expires<now();
 delete from sessions where expires<now();
 delete from users where (guest and last_seen<now()-interval '7 days') or (not verified and created<now()-interval '1 day');
 delete from system_jobs where at<now()-interval '30 days';
 delete from provider_health where at<now()-interval '90 days';
 delete from research_cache where at<now()-interval '1 day';
 delete from alert_events where at<now()-interval '90 days';
 delete from notification_deliveries where created<now()-interval '91 days';`)
      return true
    })
    if (ran && (await tx((c) => one(c, 'select data from configuration'))).data.alerts) await drain()
    await tx((c) =>
      c.query('insert into system_jobs(status,details) values($1,$2)', [
        ran ? 'ok' : 'overlap',
        { ms: Date.now() - start, demo },
      ]),
    )
    return { ran }
  } catch (e) {
    await tx((c) =>
      c.query("insert into system_jobs(status,details) values('error',$1)", [
        { type: (e as Error).name },
      ]),
    )
    throw e
  }
}
