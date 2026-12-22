'use client'
import React, { useState, useEffect, useCallback } from 'react'
import {
  Menu,
  Search,
  Sun,
  Moon,
  Bell,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  UserRound,
  LayoutGrid,
  CalendarDays,
  Star,
  ChartNoAxesCombined,
  Settings,
  LogOut,
  Command,
  CheckCircle2,
} from 'lucide-react'
import * as Tooltip from '@radix-ui/react-tooltip'
import { groups, type State, stamp, defaults } from '@/lib/model'
import { Context, Link, ModalBox, type Modal, useApp, Logo, Empty, Panel } from './ui'
import { Dashboard, CalendarPage, Listings } from './Dashboard'
import { Detail, Compare, History, Calculator, Learn, Information } from './Insights'
import { Alerts, AlertEditor, Portfolio, PositionEditor, Account, Pricing, Admin } from './Personal'

export async function api(path: string, body?: unknown) {
  const r = await fetch('/api/' + path, {
    cache: 'no-store',
    ...(body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Sentinel': '1' },
          body: JSON.stringify(body),
        }),
  })
  const result = await r.json()
  if (!r.ok) throw Object.assign(new Error(result.error), { status: r.status })
  return result
}
const links = [
  ['/', 'Dashboard'],
  ['/ipos', 'All IPOs'],
  ['/calendar', 'Calendar'],
  ['/watchlist', 'Watchlist'],
  ['/alerts', 'Alerts'],
]
const extras = [
  ['/compare', 'Compare IPOs'],
  ['/analytics', 'Historical analytics'],
  ['/portfolio', 'Portfolio'],
  ['/calculators', 'Calculators'],
  ['/learn', 'Learning centre'],
  ['/pricing', 'Pricing'],
  ['/settings', 'Account settings'],
]
function Auth() {
  const { s, open, run, busy } = useApp()
  const [register, set] = useState(false),
    [capture, setCapture] = useState(''),
    [code, setCode] = useState(''),
    [msg, setMsg] = useState('')
  return (
    <ModalBox
      title={capture ? 'Verify email' : register ? 'Create an account' : 'Sign in'}
      close={() => open()}
    >
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const r = await run('auth', {
            ...Object.fromEntries(new FormData(e.currentTarget)),
            action: capture ? 'verify' : register ? 'register' : 'login',
            code,
          })
          if (r?.capture) setCapture(r.capture)
          else if (r?.message) {
            setMsg(r.message)
            set(false)
          } else if (r) open()
        }}
      >
        {s.demo && (
          <p className="note">
            Local demo · Use a test address and a unique test password. Emails stay inside this
            workspace.
          </p>
        )}
        {msg && <p className="mint">{msg}</p>}
        <label>
          Email address
          <input type="email" name="email" readOnly={!!capture} required />
        </label>
        <label>
          Password
          <input
            type="password"
            name="password"
            minLength={10}
            placeholder="At least 10 characters"
            readOnly={!!capture}
            required
          />
        </label>
        {capture && (
          <>
            <p>
              Local verification inbox · <strong data-testid="code">{capture}</strong>
            </p>
            <label>
              Verification code
              <input required value={code} onChange={(e) => setCode(e.target.value)} />
            </label>
          </>
        )}
        <button className="primary" disabled={busy}>
          {capture ? 'Verify email' : register ? 'Create account' : 'Sign in'}
        </button>
        {s.google && (
          <a className="btn" href="/api/google">
            Continue with Google
          </a>
        )}
        {!capture && (
          <button type="button" className="link mint" onClick={() => set(!register)}>
            {register ? 'Already registered? Sign in' : 'Create an account'}
          </button>
        )}
      </form>
    </ModalBox>
  )
}
function SearchBox() {
  const { s, open } = useApp(),
    [q, set] = useState('')
  const matches = s.ipos.filter((i) => (i.name + ' ' + i.sector).toLowerCase().includes(q.toLowerCase()))
  return (
    <ModalBox title="Search IPOs" close={() => open()}>
      <input autoFocus placeholder="Company or sector" value={q} onChange={(e) => set(e.target.value)} />
      {matches.slice(0, 15).map((i) => (
        <Link key={i.id} to={'/ipo/' + i.id} className="pick">
          <Logo i={i} />
          {i.name}
          <small>{i.category}</small>
        </Link>
      ))}
      {!matches.length && <Empty>No results</Empty>}
    </ModalBox>
  )
}
function Header() {
  const { s, path, go, open, run } = useApp(),
    [menu, set] = useState('')
  const light = s.prefs.theme === 'light'
  useEffect(() => {
    const close = () => set('')
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [])
  function toggle(key: string) {
    return (e: React.MouseEvent) => {
      e.stopPropagation()
      set(menu === key ? '' : key)
    }
  }
  function nav(list: string[][]) {
    return list.map(([url, name]) => (
      <Link key={url} to={url} className={path === url ? 'active' : ''}>
        {name}
      </Link>
    ))
  }
  return (
    <header>
      <div className="bar wrap">
        <button className="icon mobile" onClick={toggle('nav')} aria-label="Navigation">
          <Menu />
        </button>
        <Link to="/" className="brand">
          <img src="/icon.svg" alt="" />
          IPO Sentinel
        </Link>
        <nav>
          {nav(links)}
          <button
            className={'link ' + (extras.some(([u]) => u === path) ? 'active' : '')}
            onClick={toggle('More')}
          >
            More <ChevronDown size={14} />
          </button>
        </nav>
        <div className="tools">
          <button className="search" onClick={() => open({ kind: 'search' })} aria-label="Search IPOs">
            <Search size={17} />
            <span>Search IPOs</span>
            <kbd>⌘ K</kbd>
          </button>
          <button
            className="icon theme"
            aria-label="Switch theme"
            onClick={() => run('prefs', { data: { ...s.prefs, theme: light ? 'dark' : 'light' } })}
          >
            {light ? <Moon /> : <Sun />}
          </button>
          <button className="icon bell" aria-label="Recent alerts" onClick={toggle('alerts')}>
            <Bell />
            {s.history.length > 0 && <i />}
          </button>
          <button aria-label="Account menu" className="avatar" onClick={toggle('account')}>
            {s.email ? s.email.slice(0, 2).toUpperCase() : s.demo ? 'DS' : <UserRound size={17} />}
          </button>
        </div>
        {menu && (
          <div className={'dropdown ' + menu}>
            {menu === 'nav' && nav([...links, ...extras])}
            {menu === 'More' && nav(extras)}
            {menu === 'alerts' && (
              <>
                <h3>Recent alerts</h3>
                {s.history.slice(0, 4).map((h, n) => (
                  <p key={n}>{h.message}</p>
                ))}
                {!s.history.length && <p>Your triggered alerts will appear here.</p>}
                <Link to="/alerts">
                  Manage alerts <ArrowRight size={15} />
                </Link>
              </>
            )}
            {menu === 'account' && (
              <>
                <small>{s.email || (s.demo ? 'Demo session' : 'Visitor')}</small>
                {nav([
                  ['/settings', 'Settings'],
                  ['/portfolio', 'Portfolio'],
                  ['/pricing', 'Plans'],
                  ...(s.admin ? [['/admin', 'Administration']] : []),
                ])}
                {s.email ? (
                  <button onClick={() => run('logout', {}, 'Signed out')}>Sign out</button>
                ) : (
                  <button onClick={() => open({ kind: 'auth' })}>Sign in</button>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </header>
  )
}
function Route() {
  const { path, s } = useApp()
  if (path.startsWith('/ipo/')) {
    const i = s.ipos.find((i) => i.id === path.split('/')[2])
    return i ? <Detail key={i.id} i={i} /> : <Empty>Issue unavailable</Empty>
  }
  switch (path) {
    case '/':
    case '/dashboard':
      return <Dashboard />
    case '/ipos':
    case '/watchlist':
      return <Listings watch={path === '/watchlist'} />
    case '/calendar':
      return <CalendarPage />
    case '/alerts':
      return <Alerts />
    case '/settings':
      return <Account />
    case '/portfolio':
      return <Portfolio />
    case '/analytics':
      return <History />
    case '/calculators':
      return <Calculator />
    case '/compare':
      return <Compare />
    case '/learn':
      return <Learn />
    case '/pricing':
      return <Pricing />
    case '/admin':
      return s.admin ? <Admin /> : <Empty>Administrator access required.</Empty>
    default:
      return <Information />
  }
}
export default function Terminal() {
  const [s, set] = useState<State>(),
    [message, notice] = useState(''),
    [error, setError] = useState(''),
    [modal, open] = useState<Modal>(),
    [path, push] = useState('/'),
    [category, setCategory] = useState('Mainboard'),
    [busy, working] = useState(false)
  const notify = useCallback((msg: string) => {
    notice(msg)
  }, [])
  const load = useCallback(async (initial = false) => {
    try {
      const next = (await api('state')) as State
      if (initial) setCategory(next.prefs.category)
      if (!next.email && !next.demo)
        next.prefs = { ...defaults, ...JSON.parse(localStorage.getItem('prefs') || '{}') }
      set(next)
      setError('')
      document.documentElement.dataset.theme = next.prefs.theme
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])
  useEffect(() => {
    push(location.pathname)
    load(true)
    const interval = setInterval(() => load(), 60000)
    const back = () => {
      push(location.pathname)
      open(undefined)
    }
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        open({ kind: 'search' })
      }
    }
    window.addEventListener('keydown', key)
    window.addEventListener('popstate', back)
    return () => {
      clearInterval(interval)
      window.removeEventListener('popstate', back)
      window.removeEventListener('keydown', key)
    }
  }, [load])
  useEffect(() => {
    const t = setTimeout(() => notice(''), 4000)
    return () => clearTimeout(t)
  }, [message])
  function go(p: string) {
    history.pushState({}, '', p)
    push(p.split('?')[0])
    open(undefined)
    window.scrollTo(0, 0)
  }
  async function run(a: string, b: any = {}, msg?: string) {
    working(true)
    try {
      if (!s?.email && !['logout', 'auth'].includes(a)) {
        if (s?.demo) await api('guest', {})
        else if (a === 'prefs') {
          localStorage.setItem('prefs', JSON.stringify(b.data))
          await load()
          return {}
        } else {
          open({ kind: 'auth' })
          return
        }
      }
      const r = await api(a, b)
      if (!['export', 'research', 'admin', 'invoice'].includes(a))
        await load(['auth', 'logout'].includes(a))
      if (msg) notice(msg)
      return r
    } catch (e) {
      notify((e as Error).message)
    } finally {
      working(false)
    }
  }
  if (!s)
    return (
      <main className="wrap loading">
        <div className="brand">
          <img src="/icon.svg" alt="" />
          IPO Sentinel
        </div>
        {error ? (
          <Panel title="Market data unavailable">
            <p>{error}</p>
            <button className="btn" onClick={() => load(true)}>
              Try again
            </button>
          </Panel>
        ) : (
          <div className="skeleton" />
        )}
      </main>
    )
  return (
    <Tooltip.Provider delayDuration={150}>
      <Context.Provider
        value={{
          s,
          open,
          category,
          setCategory,
          run,
          notify,
          path,
          go,
          busy,
          ipos: s.ipos.filter((i) => i.category === category || category === 'All'),
        }}
      >
        <Header />
        <main className="wrap">
          {error && (
            <p role="alert" className="note">
              {error} Showing the last successful refresh.
            </p>
          )}
          {s.limited && (
            <p className="note">
              {s.ipos.length === 0
                ? 'No public IPOs are available yet.'
                : 'Selected public filings · Dates and terms may change. Check broker cutoffs.'}{' '}
              Email alerts are offline.
            </p>
          )}
          {s.config.announcement && <p className="note">{s.config.announcement}</p>}
          <Route key={path} />
          <footer>
            <span>{s.demo ? 'Synthetic demo data · ' : ''}GMP is unofficial · All times IST</span>
            <div>
              <Link to="/about">About</Link>
              <Link to="/privacy">Privacy</Link>
              <Link to="/terms">Terms</Link>
              <Link to="/risk">Risk disclosure</Link>
            </div>
          </footer>
        </main>
        {modal?.kind === 'search' && <SearchBox />}
        {modal?.kind === 'auth' && <Auth />}
        {modal?.kind === 'rule' && <AlertEditor modal={modal} />}
        {modal?.kind === 'position' && <PositionEditor modal={modal} />}
        {message && (
          <div role="status" className="toast">
            {message}
          </div>
        )}
      </Context.Provider>
    </Tooltip.Provider>
  )
}
