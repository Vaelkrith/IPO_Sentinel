import { hosted, hostedAction } from '@/lib/hosted'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { demo, limit, Problem, requireThat, tx } from '@/lib/db'
import { google, callback, origin, login, identify, guest, signout } from '@/lib/auth'
import { act, state } from '@/lib/service'
import { equal, unsubscribe, billing } from '@/lib/alerts'
import { payment } from '@/lib/billing'
import { tick } from '@/lib/jobs'
import { createHash } from 'node:crypto'
export const dynamic = 'force-dynamic'
export const maxDuration = 60
const json = (b: unknown, status = 200) =>
  NextResponse.json(b, { status, headers: { 'Cache-Control': 'private, no-store' } })
async function route(req: NextRequest) {
  const path = req.nextUrl.pathname.split('/').at(-1),
    post = req.method === 'POST'
  try {
    if (path === 'health') {
      if (hosted()) {
        await hostedAction('state')
        return json({ ready: true, mode: 'supabase-https' })
      }
      if (process.env.DATABASE_URL) await tx((c) => c.query('select 1 from configuration'))
      return json({ ready: !!process.env.DATABASE_URL, demo })
    }
    requireThat(
      process.env.DATABASE_URL || hosted(),
      'The hosted database connection is pending. No market figures are available.',
      503,
    )
    if (path === 'cron') {
      requireThat(!hosted(), 'Worker requires PostgreSQL service connection', 503)
      requireThat(
        process.env.CRON_SECRET &&
          equal(req.headers.get('authorization') || '', 'Bearer ' + process.env.CRON_SECRET),
        'Unauthorized',
        401,
      )
      return json(await tick())
    }
    requireThat(Number(req.headers.get('content-length') || 0) < 256000, 'Request too large', 413)
    if (path === 'webhook' && post && billing()) {
      await payment(
        await req.text(),
        req.headers.get('x-razorpay-signature') || '',
        req.headers.get('x-razorpay-event-id') || '',
      )
      return json({ ok: true })
    }
    if (path === 'unsubscribe') {
      requireThat(!hosted(), 'No mail service configured', 503)
      if (!post)
        return new NextResponse(
          '<!doctype html><title>IPO Sentinel</title><h2>Stop IPO Sentinel emails</h2><form method="post"><button>Unsubscribe</button></form>',
          { headers: { 'Content-Type': 'text/html; charset=UTF-8', 'Referrer-Policy': 'no-referrer' } },
        )
      await tx((c) => unsubscribe(c, req.nextUrl.searchParams.get('t') || ''))
      return new NextResponse('IPO Sentinel emails have been paused.')
    }
    const ip = req.headers.get('x-vercel-forwarded-for') || req.headers.get('x-real-ip') || 'local'
    if (!hosted())
      await tx((c) =>
        limit(
          c,
          createHash('sha256')
            .update(ip + path)
            .digest('hex'),
          path === 'auth' ? 15 : 180,
        ),
      )
    if (!post) {
      if (path === 'google') return NextResponse.redirect(await google())
      if (path === 'callback') {
        await callback(req.nextUrl.searchParams.get('code') || '')
        return NextResponse.redirect(origin() + '/')
      }
      if (path === 'state')
        return json(hosted() ? await hostedAction('state') : await state(await identify()))
      throw new Problem('Page unavailable', 404)
    }
    const o = req.headers.get('origin')
    requireThat(
      req.headers.get('content-type')?.startsWith('application/json') &&
        req.headers.get('x-sentinel') === '1' &&
        o &&
        (o === origin() ||
          new URL(o).host === req.headers.get('host') ||
          (demo && req.headers.get('sec-fetch-site') === 'same-origin')),
      'Origin rejected',
      403,
    )
    const body = await req.json()
    if (path === 'auth') return json(await login(body))
    if (path === 'logout') {
      await signout()
      return json({})
    }
    if (hosted()) return json(await hostedAction(path!, body))
    if (path === 'guest') {
      if (!(await identify())) await guest()
      return json({})
    }
    const user = await identify()
    requireThat(user, 'Sign in to continue', 401)
    return json(await act(user.id, user.role, path!, body))
  } catch (e) {
    if (e instanceof Problem) return json({ error: e.message }, e.status)
    if (e instanceof z.ZodError)
      return json({ error: e.issues[0].path.join('.') + ' · ' + e.issues[0].message }, 400)
    console.error(
      JSON.stringify({ path, error: (e as Error).name, code: (e as { code?: string }).code }),
    )
    if (demo) console.error(e)
    if (process.env.SENTRY_DSN) {
      const S = await import('@sentry/node')
      S.captureException(new Error('API failure ' + path), { tags: { route: path } })
    }
    return json({ error: 'Service unavailable. Please try again.' }, 503)
  }
}
export const GET = route,
  POST = route
