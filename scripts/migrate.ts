import { readFile, readdir } from 'node:fs/promises'
import { tx, pool, one } from '../lib/db'
export async function migrate() {
  await tx(async (c) => {
    await c.query('select pg_advisory_xact_lock(319770)')
    for (const file of (await readdir('supabase/migrations')).sort()) {
      const exists = (await one(c, "select to_regclass('sentinel.migrations') as name")).name
      if (
        !exists ||
        !(await one(c, 'select version from migrations where version=$1', [file.split('_')[0]]))
      )
        await c.query(await readFile('supabase/migrations/' + file, 'utf8'))
    }
  })
}
if (process.argv[1]?.endsWith('/migrate.ts')) migrate().finally(() => pool.end())
