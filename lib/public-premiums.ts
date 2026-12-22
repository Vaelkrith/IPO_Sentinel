// Server only. Configure feeds only for data cleared for public, per-issuer display.
import { z } from 'zod'
import type { Gmp, IPO } from './model'
import { sourceId, retiredSource, sourceQuotes } from './filings'

const config = z
  .array(
    z.strictObject({
      name: z.string().trim().min(1).max(64),
      url: z.url({ protocol: /^https$/ }).refine((value) => {
        const u = new URL(value)
        return !u.username && !u.password && !u.hash
      }),
      key: z.string().min(1).optional(),
    }),
  )
  .max(3)

const reports = z
  .array(
    z.object({
      ipoId: z.string().regex(/^[a-zA-Z0-9_-]{1,90}$/),
      at: z.iso.datetime({ offset: true }),
      gmpPaise: z.int().min(-1e9).max(1e9),
      disputed: z.boolean().optional(),
    }),
  )
  .max(1000)
type Feed = z.infer<typeof config>[number]
type Reports = z.infer<typeof reports>
type Result = { name: string; checkedAt: string; ok: boolean; data: Reports }

async function request(feed: Feed): Promise<Result> {
  const get = await fetch(feed.url, {
    headers: feed.key ? { Authorization: 'Bearer ' + feed.key } : {},
    redirect: 'error',
    signal: AbortSignal.timeout(3500),
    cache: 'no-store',
  })
  if (!get.ok || !get.body) throw Error('Feed unavailable')
  const chunks: Uint8Array[] = []
  let size = 0
  for await (const chunk of get.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length
    if (size > 512 * 1024) throw Error('Response too large')
    chunks.push(chunk)
  }
  const data = reports.parse(JSON.parse(Buffer.concat(chunks).toString('utf8')))
  return { name: feed.name, checkedAt: new Date().toISOString(), ok: true, data }
}

// One batch per provider per warm instance. Concurrent page loads share a request.
// Never put credentials, upstream URLs or upstream error bodies in the client state.
export function premiumReader() {
  let key: string | undefined
  let expires = 0
  let pending: Promise<Result[]> | undefined
  return async (ipos: IPO[], raw = process.env.GMP_DISPLAY_FEEDS || '[]') => {
    if (!pending || key !== raw || Date.now() >= expires) {
      const feeds = config.parse(JSON.parse(raw))
      const names = new Set<string>()
      const hosts = new Set<string>()
      for (const f of feeds) {
        const name = sourceId(f.name)
        const host = new URL(f.url).hostname.replace(/^www\./, '').replace(/\.$/, '')
        if (!name || retiredSource(name) || names.has(name) || hosts.has(host))
          throw Error('Invalid or duplicate quote source')
        names.add(name)
        hosts.add(host)
      }
      key = raw
      expires = Date.now() + 600_000
      pending = Promise.all(
        feeds.map((f) =>
          request(f).catch(() => ({
            name: f.name,
            ok: false,
            checkedAt: new Date().toISOString(),
            data: [] as Reports,
          })),
        ),
      )
    }
    const results = await pending
    const byId = new Map<string, Gmp[]>()
    for (const { name, data } of results) {
      for (const row of data) {
        const history = byId.get(row.ipoId) || []
        history.push({ at: row.at, source: name, gmp: row.gmpPaise, disputed: row.disputed ?? false })
        byId.set(row.ipoId, history)
      }
    }
    return {
      sources: results.map(({ name, ok, checkedAt }) => ({ name, ok, checkedAt })),
      ipos: ipos.map((i) => {
        const quotes = byId.get(i.id)
        if (!quotes || i.listed || i.listing) return i
        return { ...i, displayQuotes: sourceQuotes({ ...i, g: quotes }) }
      }),
    }
  }
}
export const readPublicPremiums = premiumReader()
