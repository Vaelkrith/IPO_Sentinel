// Generate SQL to review and apply in the Supabase SQL editor. No database credentials needed.
import { z } from 'zod'
import { recordSchema } from '../lib/schema'
import filings from '../supabase/filings.json'

const rows = z
  .array(recordSchema.pick({ at: true, profile: true }))
  .min(1)
  .parse(filings)
const ids = new Set<string>()
for (const { profile: p } of rows) {
  if (
    !p.open ||
    !p.close ||
    !p.filingUrl?.startsWith('https://www.sebi.gov.in/filings/public-issues/') ||
    !p.filingUrl.endsWith('_' + p.id.replace(/^sebi-/, '') + '.html') ||
    !/^sebi-\d+$/.test(p.id) ||
    ids.has(p.id)
  )
    throw Error('Check issuer and SEBI reference for ' + p.id)
  if ((p.low || p.high || p.lot) && !(p.noticeUrl && p.low && p.high && p.lot))
    throw Error('Incomplete bid terms or missing price source for ' + p.id)
  if (p.fresh != null && p.ofs != null && p.fresh + p.ofs !== p.size)
    throw Error('Inconsistent offer size for ' + p.id)
  ids.add(p.id)
}
const data = JSON.stringify(rows)
if (data.includes('$filings$')) throw Error('Invalid SQL delimiter in record')
console.log(`
begin;
insert into sentinel.data_providers(name) values ('Approved public summary') on conflict do nothing;
with changed as (
  insert into sentinel.ipos as i (id, profile, source, observed)
  select profile->>'id',profile,'Approved public summary',at
  from jsonb_to_recordset($filings$${data}$filings$::jsonb) as row_data(profile jsonb, at timestamptz)
  on conflict(id) do update set profile=excluded.profile, observed=excluded.observed, updated=now()
    where not i.locked and not i.archived and i.source=excluded.source and i.observed<excluded.observed
  returning id, observed, source, profile
), history as (
  insert into sentinel.ipo_terms_history (ipo_id,at,source,profile)
  select id,observed,source,profile from changed returning ipo_id
)
insert into sentinel.audit_logs(action,details)
select 'reviewed issuer filing',jsonb_build_object('ipo',ipo_id) from history;
commit;`)
