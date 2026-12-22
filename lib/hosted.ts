// Least-privilege path for installations that have Supabase Auth and HTTPS,
// but no private PostgreSQL connection on the web host.
import { createClient } from '@supabase/supabase-js'
import { cookies } from 'next/headers'
import { defaults, type Plan } from './model'
import { z } from 'zod'
import { readPublicPremiums } from './public-premiums'
import { publicIssue, offerOrder } from './filings'
import { position, prefs, rule } from './schema'
import { requireThat, Problem } from './db'
export const hosted = () =>
  !process.env.DATABASE_URL && !!process.env.SUPABASE_URL && !!process.env.SUPABASE_PUBLISHABLE_KEY
export const tokenName = '__Host-sentinel-auth'
export async function saveToken(token: string, ttl: number) {
  ;(await cookies()).set(tokenName, token, {
    secure: true,
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: ttl,
  })
}
export async function hostedAction(action: string, body: Record<string, unknown> = {}) {
  const token = (await cookies()).get(tokenName)?.value
  const supa = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    ...(token ? { global: { headers: { Authorization: 'Bearer ' + token } } } : {}),
  })
  const user = token ? (await supa.auth.getUser(token)).data.user : null
  if (token && !user) {
    await saveToken('', 0)
    if (action === 'state') return hostedAction(action)
  }
  if (action === 'state') {
    const { data, error } = await supa.rpc('sentinel_board')
    requireThat(data && !error, 'Supabase market service unavailable.', 503)
    const ipos = data.ipos.map(publicIssue).sort(offerOrder)
    const [own, board] = await Promise.all([
      user ? supa.rpc('sentinel_account', { action: 'state', payload: {} }) : null,
      readPublicPremiums(ipos).catch(() => ({ ipos, sources: [], configurationError: true })),
    ])
    requireThat(!own?.error, 'Unable to load personal settings.', 503)
    const plan = data.plans.find((p: Plan) => p.id === 'Premium')
    return {
      ...data,
      ipos: board.ipos,
      quoteSources: board.sources,
      quoteConfigError: 'configurationError' in board,
      plan: { ...plan, alerts: 3 },
      email: user?.email,
      config: { ...data.config, research: false },
      limited: true,
      billing: false,
      demo: false,
      admin: false,
      google: process.env.GOOGLE_ENABLED === '1',
      watch: [],
      rules: [],
      positions: [],
      history: [],
      mail: [],
      payments: [],
      ...own?.data,
      prefs: { ...defaults, ...own?.data?.prefs },
    }
  }
  requireThat(user, 'Sign in to continue', 401)
  if (action === 'export') action = 'state'
  else if (action === 'rule')
    body = z
      .object({
        id: z.uuid().optional(),
        enabled: z.boolean(),
        consent: z.boolean().optional(),
        data: rule,
      })
      .parse(body)
  else if (action === 'prefs') body = { data: prefs.parse(body.data) }
  else if (action === 'watch') body = z.object({ ipo: z.string(), on: z.boolean() }).parse(body)
  else if (action === 'position')
    body = z.object({ data: position, id: z.uuid().optional() }).parse(body)
  else if (['removePosition', 'removeRule'].includes(action)) body = { id: z.uuid().parse(body.id) }
  else throw new Problem('This operation requires the private server connection.', 503)
  const { data, error } = await supa.rpc('sentinel_account', { action, payload: body })
  requireThat(!error, 'Could not save. Check the active rule limit and your inputs.')
  return data
}
