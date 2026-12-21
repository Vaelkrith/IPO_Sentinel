import { one, rows, type DB } from './db'
import { type IPO, type Prefs, defaults, stale, stamp, ist, x, bids, last, rs, phase } from './model'
import { queue, quiet, billing, entitlement } from './alerts'
export async function digests(c: DB, all: IPO[], now: number) {
  const users = await rows(
    c,
    `select p.user_id,p.data,to_jsonb(s) sub,array_agg(w.ipo_id) watched
 from user_preferences p join watchlists w using(user_id) left join user_subscriptions s using(user_id)
 left join digest_state ds using(user_id)
 where p.data @> '{"research":true,"consent":true,"paused":false}'::jsonb and (ds.last_day is null or ds.last_day<$1)
 group by p.user_id,s.user_id order by p.user_id limit 500`,
    [ist(now)],
  )
  for (const u of users) {
    const p: Prefs = { ...defaults, ...u.data }
    if (
      entitlement(u.sub, billing()) !== 'Premium' ||
      quiet(p, now) ||
      new Date(now + 19800000).getUTCHours() < p.digestHour
    )
      continue
    const articles = all
      .filter((i) => u.watched.includes(i.id))
      .slice(0, 25)
      .map((i) => {
        const g = last(i),
          s = bids(i)
        return [
          i.name + ' · ' + phase(i, now),
          'GMP ' +
            (!g || g.disputed || stale(g.at, now)
              ? 'unavailable or stale'
              : rs(g.gmp) + ' · ' + g.source + ' · ' + stamp(g.at)),
          'Demand ' +
            (!s || stale(s.at, now)
              ? 'unavailable or stale'
              : x(s.total) + ' · ' + s.source + ' · ' + stamp(s.at)),
          i.risks?.[0] || 'No issuer risk summary supplied.',
          i.source + ' · ' + stamp(i.observed),
        ].join('\n')
      })
    if (
      articles.length &&
      (await one(
        c,
        `insert into digest_state values($1,$2) on conflict(user_id) do update set last_day=$2 where digest_state.last_day<$2 returning user_id`,
        [u.user_id, ist(now)],
      ))
    ) {
      await queue(c, u.user_id, 'IPO Sentinel · Watchlist research', articles.join('\n\n'))
    }
  }
}
