import { createClient } from '@supabase/supabase-js'
import { createHash, randomBytes, scrypt } from 'node:crypto'
import { cookies } from 'next/headers'
import { demo, requireThat, one, tx, type DB } from './db'
import { equal } from './alerts'
import { hosted, saveToken } from './hosted'
import { z } from 'zod'
const hash = (s: string) => createHash('sha256').update(s).digest('hex')
const random = () => randomBytes(32).toString('base64url')
const derive = async (s: string, salt: string) =>
  new Promise<string>((resolve, reject) =>
    scrypt(s, salt, 64, { N: 32768, r: 8, p: 2, maxmem: 67108864 }, (e, k) =>
      e ? reject(e) : resolve(k.toString('hex')),
    ),
  )
const settings = { path: '/', httpOnly: true, sameSite: 'lax' as const, secure: !demo, maxAge: 604800 }
const name = demo ? 'sentinel' : '__Host-sentinel'
export const origin = () =>
  process.env.APP_ORIGIN ||
  'https://' + (process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL)
export async function session(id: string) {
  const token = random()
  await tx((c) =>
    c.query("insert into sessions values ($1,$2,now()+interval '7 days')", [hash(token), id]),
  )
  ;(await cookies()).set(name, token, settings)
}
export async function signout() {
  if (hosted()) return saveToken('', 0)
  const jar = await cookies()
  await tx((c) => c.query('delete from sessions where token=$1', [hash(jar.get(name)?.value || '')]))
  jar.set(name, '', { ...settings, maxAge: 0 })
}
export async function identify() {
  const token = (await cookies()).get(name)?.value
  if (!token) return
  return tx(async (c) => {
    const u = await one(
      c,
      `select u.id,u.email,u.guest,r.role from users u join sessions s on s.user_id=u.id left join user_roles r on r.user_id=u.id where s.token=$1 and s.expires>now() and u.verified`,
      [hash(token)],
    )
    if (u)
      await c.query(
        "update users set last_seen=now() where id=$1 and last_seen<now()-interval '5 minutes'",
        [u.id],
      )
    return u
  })
}
export async function setup(c: DB, id: string) {
  await c.query('insert into user_preferences(user_id) values ($1) on conflict do nothing', [id])
  await c.query('insert into user_roles values($1,$2) on conflict do nothing', [id, 'user'])
}
export async function guest() {
  requireThat(demo, 'Sign in to continue', 401)
  const id = await tx(async (c) => {
    const u = await one(
      c,
      'insert into users(email,verified,guest) values ($1,true,true) returning id',
      [random() + '@demo.invalid'],
    )
    await setup(c, u.id)
    await c.query("insert into watchlists select $1,id from ipos where id in ('demo-01','demo-04')", [
      u.id,
    ])
    return u.id
  })
  await session(id)
}
async function client() {
  requireThat(
    !demo && process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY,
    'Authentication is not configured.',
    503,
  )
  const jar = await cookies()
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, {
    auth: {
      flowType: 'pkce',
      detectSessionInUrl: false,
      autoRefreshToken: false,
      persistSession: true,
      storage: {
        getItem: (k) => (k.endsWith('code-verifier') ? (jar.get('pkce')?.value ?? null) : null),
        setItem: (k, v) => {
          if (k.endsWith('code-verifier')) jar.set('pkce', v, { ...settings, maxAge: 1800 })
        },
        removeItem: (k) => {
          if (k.endsWith('code-verifier')) jar.delete('pkce')
        },
      },
    },
  })
}
export async function google() {
  requireThat(process.env.GOOGLE_ENABLED === '1', 'OAuth unavailable')
  const { data, error } = await (
    await client()
  ).auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: origin() + '/api/callback', skipBrowserRedirect: true },
  })
  requireThat(!error && data.url, 'Could not start Google sign-in')
  return data.url
}
async function attach(id: string, email: string) {
  await tx(async (c) => {
    await c.query(
      'insert into users(id,email,verified) values($1,$2,true) on conflict(id) do update set email=$2,last_seen=now()',
      [id, email],
    )
    await setup(c, id)
  })
  await session(id)
}
export async function callback(code: string) {
  const { data, error } = await (await client()).auth.exchangeCodeForSession(code)
  requireThat(!error && data.user?.email_confirmed_at && data.user.email, 'Verification failed')
  if (hosted() && data.session) {
    await saveToken(data.session.access_token, data.session.expires_in)
    return {}
  }
  await attach(data.user.id, data.user.email)
}
export async function login(body: unknown) {
  const { email, password, action, code } = z
    .object({
      email: z.email().max(254).toLowerCase(),
      password: z.string().min(10).max(128),
      action: z.enum(['register', 'login', 'verify']),
      code: z.string().optional(),
    })
    .parse(body)
  if (!demo) {
    const supa = await client()
    if (action === 'register') {
      const { error } = await supa.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: origin() + '/api/callback' },
      })
      requireThat(!error, 'Could not register. Check your email address or try again later.')
      return { message: 'Confirm the link in your email, then sign in.' }
    }
    const { data, error } = await supa.auth.signInWithPassword({ email, password })
    requireThat(
      !error && data.user?.email_confirmed_at,
      'Check your credentials and verify your email.',
      401,
    )
    if (hosted() && data.session) {
      await saveToken(data.session.access_token, data.session.expires_in)
      return {}
    }
    await attach(data.user.id, email)
    return {}
  }
  if (action === 'register') {
    const salt = random(),
      challenge = random().slice(0, 12),
      passwordHash = salt + '.' + (await derive(password, salt))
    const result = await tx((c) =>
      one(
        c,
        `insert into users(email,password_hash,challenge,expires) values($1,$2,$3,now()+interval '15 minutes') on conflict(email) do update set password_hash=$2,challenge=$3,expires=excluded.expires where not users.verified returning id`,
        [email, passwordHash, hash(challenge)],
      ),
    )
    requireThat(result, 'Account exists. Sign in instead.')
    return { capture: challenge }
  }
  const u = await tx((c) => one(c, 'select * from users where email=$1 and not guest', [email]))
  const [salt, expected] = (u?.password_hash || '.').split('.')
  requireThat(
    equal(await derive(password, salt || random()), expected) && u,
    'Invalid credentials.',
    401,
  )
  if (!u.verified) {
    requireThat(
      action === 'verify' && code && equal(hash(code), u.challenge) && +u.expires > Date.now(),
      'Invalid or expired code.',
    )
    await tx(async (c) => {
      const ok = await one(
        c,
        'update users set verified=true,challenge=null where id=$1 and challenge=$2 returning id',
        [u.id, u.challenge],
      )
      requireThat(ok)
      await setup(c, u.id)
    })
  }
  await session(u.id)
  return {}
}
export async function removeAccount(uid: string) {
  if (!demo) {
    requireThat(
      process.env.SUPABASE_SECRET_KEY,
      'Account deletion requires the server Auth key. Contact support.',
      503,
    )
    const { error } = await createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SECRET_KEY,
    ).auth.admin.deleteUser(uid)
    requireThat(!error, 'Identity deletion failed', 503)
  }
  await tx((c) => c.query('delete from users where id=$1', [uid]))
  await signout()
}
