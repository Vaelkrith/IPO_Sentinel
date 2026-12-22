import React, { createContext, useContext, useId } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import * as Tooltip from '@radix-ui/react-tooltip'
import { ArrowUpRight, X, Star, ChevronDown, ArrowLeft, LockKeyhole, Info } from 'lucide-react'
import {
  type State,
  type IPO,
  type Rule,
  type Position,
  dt,
  phase,
  stamp,
  stale,
  last,
} from '@/lib/model'
export type Modal = {
  kind: string
  ipo?: string
  rule?: Rule & { id: string; enabled: boolean }
  position?: Position & { id: string }
}
type Ctx = {
  s: State
  path: string
  go: (path: string) => void
  open: (m?: Modal) => void
  notify: (msg: string) => void
  run: (url: string, b?: unknown, msg?: string) => Promise<any>
  category: string
  setCategory: (v: string) => void
  ipos: IPO[]
  busy: boolean
}
export const Context = createContext<Ctx>(null!)
export const useApp = () => useContext(Context)
export function Link({
  to,
  children,
  className = '',
  ...props
}: {
  to: string
  children: React.ReactNode
  className?: string
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { go } = useApp()
  return (
    <button className={'link ' + className} onClick={() => go(to)} {...props}>
      {children}
    </button>
  )
}
export function Panel({
  title,
  children,
  action,
  className = '',
}: {
  title?: React.ReactNode
  children: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <section className={'panel ' + className}>
      {title && (
        <div className="panelhead">
          <h2>{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}
export function More({ to, label = 'View all' }: { to: string; label?: string }) {
  return (
    <Link to={to} className="mint small">
      {label}
      <ArrowUpRight size={15} />
    </Link>
  )
}
export function ModalBox({
  title,
  children,
  close,
}: {
  title: string
  children: React.ReactNode
  close: () => void
}) {
  return (
    <Dialog.Root open onOpenChange={(v) => !v && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="shade" />
        <Dialog.Content aria-describedby={undefined} className="modal panel">
          <div className="panelhead">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon" aria-label="Close dialog">
              <X />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
export const glossary: Record<string, string> = {
  GMP: 'Grey market premium is an unofficial, unverified difference between an informal quote and the offer price. It does not predict listing returns.',
  QIB: 'Qualified institutional buyers include banks and large funds.',
  NII: 'Non-institutional investors include high net worth applicants.',
  OFS: 'An offer for sale pays existing owners. The company receives none of that portion.',
  'P/E': 'Price divided by earnings per share. Compare similar companies.',
  EPS: 'Profit attributable to each share.',
  ROE: 'Return on equity compares annual earnings with shareholder equity.',
  'Listing gain':
    'The difference between the first exchange price and final issue price, divided by the issue price.',
  Subscribed:
    'Applications divided by shares offered. A 2× reading means twice as many shares were requested as offered.',
}
export function Tip({ term }: { term: string }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger className="tip">
        {term}
        <Info size={12} />
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="tooltip" sideOffset={6}>
          {glossary[term]}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}
export function Logo({ i }: { i: IPO }) {
  if (!i.logo && i.filingUrl) {
    const color = ['blue', 'mint', 'violet', 'gold', 'red'][i.name.charCodeAt(0) % 5]
    return (
      <span
        aria-hidden
        className="logo monogram"
        style={{ '--c': 'var(--' + color + ')' } as React.CSSProperties}
      >
        {i.name
          .split(' ')
          .slice(0, 2)
          .map((w) => w[0])
          .join('')}
      </span>
    )
  }
  const n = (Number(i.id.slice(-2)) - 1) % 8
  const parts = [
    <g key="a" fill="#18a571">
      <path d="M18 5L5 30h7l9-18zm4 9-4 8h6l4 8h6z" />
      <path fill="#86ca30" d="M17 24h7l3 6H14z" />
    </g>,
    <path key="n" fill="#fff" d="M6 28 12 8h6l5 11 3-11h5l-6 20h-6l-5-11-3 11z" />,
    <g key="p">
      <path fill="#247bf2" d="M6 22h8v9h8v-9h8v-8H14z" />
      <path fill="#27cbc9" d="M6 14h8V5h8v9h8l-8 8H6z" />
    </g>,
    <g key="o" stroke="#ff6b1a" strokeWidth="4" fill="none" transform="rotate(-35 18 18)">
      <ellipse cx="18" cy="18" rx="15" ry="7" />
      <circle cx="18" cy="18" r="11" />
    </g>,
    <g key="t" fill="#21884d">
      <path d="M6 7q18 0 13 17Q5 24 6 7M30 12Q17 12 18 27q13 0 12-15" />
      <path stroke="#fff" strokeWidth="1.4" d="M10 12l9 13 7-8" fill="none" />
    </g>,
    <path key="v" d="M4 7h8l6 13 6-13h8L21 30h-6z" fill="#fff" />,
    <path key="h" fill="#f4b033" d="M18 3 34 30H2zM18 13l-6 12h12z" fillRule="evenodd" />,
    <path key="c" d="M27 10A11 11 0 1 0 27 26" fill="none" stroke="#f14866" strokeWidth="6" />,
  ]
  return (
    <span className="logo" style={{ background: n === 1 ? '#6555ff' : n === 5 ? '#2252c0' : '#f8fafc' }}>
      {i.logo ? (
        <img src={i.logo} alt="" loading="lazy" referrerPolicy="no-referrer" />
      ) : i.id.startsWith('demo-') ? (
        <svg viewBox="0 0 36 36">{parts[n]}</svg>
      ) : (
        i.name[0]
      )}
    </span>
  )
}
export function StarButton({ i }: { i: IPO }) {
  const { s, run } = useApp(),
    on = s.watch.includes(i.id)
  return (
    <button
      aria-label={(on ? 'Remove ' : 'Watch ') + i.name}
      aria-pressed={on}
      className={'icon star ' + (on ? 'on' : '')}
      onClick={(e) => {
        e.stopPropagation()
        run('watch', { ipo: i.id, on: !on }, on ? 'Removed from watchlist' : 'Added to watchlist')
      }}
    >
      <Star size={17} fill={on ? 'currentColor' : 'none'} />
    </button>
  )
}
export function Select({
  value,
  onChange,
  items,
  label,
  children,
}: {
  value: string
  onChange: (v: string) => void
  items?: readonly string[]
  label: string
  children?: React.ReactNode
}) {
  return (
    <div className="select">
      <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value)}>
        {children || items?.map((t) => <option key={t}>{t}</option>)}
      </select>
      <ChevronDown size={15} />
    </div>
  )
}
export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty">{children}</div>
}
export function Title({
  title,
  sub,
  children,
}: {
  title: React.ReactNode
  sub?: React.ReactNode
  children?: React.ReactNode
}) {
  return (
    <div className="title">
      <div>
        <h1>{title}</h1>
        {sub && <div className="sub">{sub}</div>}
      </div>
      <div className="actions">{children}</div>
    </div>
  )
}
export function Gate({ children, premium = false }: { children: React.ReactNode; premium?: boolean }) {
  const { s, open } = useApp()
  return s.plan.id === 'Free' || (premium && s.plan.id !== 'Premium') ? (
    <Panel>
      <Empty>
        <LockKeyhole />
        Available with {premium ? 'Premium' : 'Pro'}.{' '}
        <Link to="/pricing" className="mint">
          See plans
        </Link>
      </Empty>
    </Panel>
  ) : (
    children
  )
}
export function Spark({
  data,
  color = 'var(--mint)',
  area = false,
}: {
  data: number[]
  color?: string
  area?: boolean
}) {
  const id = useId().replaceAll(':', '')
  if (data.length < 2) return <span>—</span>
  const low = Math.min(...data),
    spread = Math.max(...data) - low || 1
  const path = data
    .map(
      (v, k) =>
        (k ? 'L' : 'M') +
        ((k * 112) / (data.length - 1)).toFixed(1) +
        ',' +
        (32 - ((v - low) / spread) * 27).toFixed(2),
    )
    .join('')
  return (
    <svg aria-hidden viewBox="0 0 112 40" preserveAspectRatio="none" className="spark">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop stopColor={color} stopOpacity=".3" />
          <stop offset="1" stopColor={color} stopOpacity=".015" />
        </linearGradient>
      </defs>
      {area && <path d={path + 'L112,40H0Z'} fill={'url(#' + id + ')'} />}
      <path
        d={path}
        stroke={color}
        strokeWidth={area ? 1.9 : 1.7}
        vectorEffect="non-scaling-stroke"
        fill="none"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}
export function download(name: string, data: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([data], { type: name.endsWith('.csv') ? 'text/csv' : 'application/json' }),
  )
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export function csv(data: Record<string, unknown>[]) {
  if (!data.length) return ''
  return [Object.keys(data[0]), ...data.map((r) => Object.values(r))]
    .map((r) =>
      r
        .map(
          (v) =>
            '"' +
            String(v ?? '')
              .replace(/^[=+@-]/, (m) => (typeof v === 'string' ? "'" + m : m))
              .replaceAll('"', '""') +
            '"',
        )
        .join(','),
    )
    .join('\r\n')
}
