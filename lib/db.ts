import { Pool, type PoolClient } from 'pg'
const globalDB = globalThis as typeof globalThis & { ipoPool?: Pool }
export const demo = process.env.SENTINEL_DEMO === '1' && !process.env.VERCEL
export const pool = (globalDB.ipoPool ??= new Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.DB_POOL_SIZE || 5),
  idleTimeoutMillis: 15000,
  connectionTimeoutMillis: 8000,
}))
export type DB = PoolClient
export async function tx<T>(work: (c: DB) => Promise<T>, reader?: string): Promise<T> {
  const c = await pool.connect()
  try {
    await c.query('begin')
    await c.query('set local search_path=sentinel,public')
    if (reader) {
      await c.query('set local role sentinel_reader')
      await c.query("select set_config('sentinel.uid',$1,true)", [reader])
    }
    const result = await work(c)
    await c.query('commit')
    return result
  } catch (e) {
    await c.query('rollback')
    throw e
  } finally {
    c.release()
  }
}
export async function rows(c: DB, sql: string, args: unknown[] = []) {
  return (await c.query(sql, args)).rows
}
export async function one(c: DB, sql: string, args: unknown[] = []) {
  return (await rows(c, sql, args))[0]
}
export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message)
  }
}
export function requireThat(value: unknown, message = 'Invalid request', code = 400): asserts value {
  if (!value) throw new Problem(message, code)
}
export async function limit(c: DB, key: string, n: number, seconds = 60) {
  const r = await one(
    c,
    `insert into limits values($1,1,now()+$2 * interval '1 second') on conflict(key) do update set n=case when limits.expires<=now() then 1 else limits.n+1 end, expires=case when limits.expires<=now() then excluded.expires else limits.expires end returning n`,
    [key, seconds],
  )
  requireThat(r.n <= n, 'Too many requests. Try again later.', 429)
}
