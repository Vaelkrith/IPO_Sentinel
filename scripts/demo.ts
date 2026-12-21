import { cluster } from './cluster'
import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
async function run() {
  const port = Number(process.env.PORT || 3000)
  const db = await cluster(port === 3000 ? 55439 : 55440)
  const { migrate } = await import('./migrate')
  await migrate()
  const { seed } = await import('./fixture')
  await seed()
  console.log('Synthetic PostgreSQL demo ready')
  if (process.argv.includes('--check')) {
    await (await import('../lib/db')).pool.end()
    await db.stop()
    return
  }
  const worker = spawn(process.execPath, ['--import', 'tsx', 'scripts/worker.ts'], { stdio: 'inherit' })
  const server = spawn(
    process.execPath,
    [
      resolve('node_modules/next/dist/bin/next'),
      ...(process.argv.includes('--dev') ? ['dev', '--webpack'] : ['start']),
      '-p',
      String(port),
      '-H',
      '0.0.0.0',
    ],
    { stdio: 'inherit' },
  )
  let closed = false
  async function close() {
    if (closed) return
    closed = true
    server.kill()
    worker.kill()
    await db.stop()
    process.exit()
  }
  process.on('SIGTERM', close)
  process.on('SIGINT', close)
  server.on('exit', close)
}
run().catch((e) => {
  console.error(e)
  process.exit(1)
})
