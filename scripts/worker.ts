import { demo, pool } from '../lib/db'
import { tick } from '../lib/jobs'
async function work() {
  do {
    try {
      if (demo) await (await import('./fixture')).seed()
      console.log(JSON.stringify({ job: 'sentinel', time: new Date(), ...(await tick()) }))
    } catch (e) {
      console.error(demo ? e : JSON.stringify({ job: 'sentinel', error: (e as Error).name }))
      if (process.argv.includes('--once')) process.exitCode = 1
    }
    if (process.argv.includes('--once')) break
    await new Promise((r) => setTimeout(r, demo ? 10000 : 60000))
  } while (true)
  await pool.end()
}
work()
