import EmbeddedPostgres from 'embedded-postgres'
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { resolve } from 'node:path'
export async function cluster(port = 55439) {
  const dir = resolve('.local/' + port)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const secret = dir + '/secret'
  if (!existsSync(secret)) writeFileSync(secret, randomBytes(32).toString('hex'), { mode: 0o600 })
  const password = readFileSync(secret, 'utf8'),
    databaseDir = dir + '/postgres'
  const pg = new EmbeddedPostgres({
    port,
    databaseDir,
    user: 'sentinel',
    password,
    persistent: true,
    autoRehydrateSymlinks: true,
    authMethod: 'scram-sha-256',
    postgresFlags: ['-h', '127.0.0.1', '-k', dir],
    onLog: () => {},
  })
  if (!existsSync(databaseDir + '/PG_VERSION')) await pg.initialise()
  await pg.start()
  process.env.DATABASE_URL = 'postgres://sentinel:' + password + '@127.0.0.1:' + port + '/postgres'
  process.env.SENTINEL_DEMO = '1'
  process.env.UNSUBSCRIBE_SECRET = password
  process.env.BILLING_ENABLED = '0'
  return pg
}
