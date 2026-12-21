import React, { useState, useEffect } from 'react'
import {
  Plus,
  X,
  Trash2,
  Pencil,
  Download,
  Mail,
  BellRing,
  ChevronRight,
  Pause,
  Play,
  ArrowRight,
  Check,
} from 'lucide-react'
import {
  type Rule,
  type Position,
  type Prefs,
  type Plan,
  type Cond,
  conditions,
  events,
  fixed,
  groups,
  describe,
  ist,
  stamp,
  dt,
  rs,
  metrics,
  num,
  pct,
  min,
  last,
  names,
} from '@/lib/model'
import {
  Link,
  ModalBox,
  type Modal,
  Panel,
  Empty,
  Select,
  useApp,
  Title,
  csv,
  download,
  Gate,
} from './ui'
import { Cards, Numeric, Pick, Values } from './Insights'
const initial: Cond = { field: 'gmp', op: 'above', value: 25, minutes: 60 }
function CheckBox({ label, value, set }: { label: string; value: boolean; set: (v: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={value} onChange={(e) => set(e.target.checked)} />
      {label}
    </label>
  )
}
export function AlertEditor({ modal }: { modal: Modal }) {
  const { open, s, run, busy, category } = useApp(),
    old = modal.rule
  const [r, update] = useState<Rule>(
    old
      ? {
          name: old.name,
          ipo: old.ipo,
          category: old.category,
          join: old.join,
          hysteresis: old.hysteresis,
          cooldown: old.cooldown,
          conditions: old.conditions,
        }
      : {
          name: '',
          ipo: modal.ipo,
          category: category as Rule['category'],
          join: 'AND',
          hysteresis: 1,
          cooldown: 60,
          conditions: [initial],
        },
  )
  const [consent, agree] = useState(s.prefs.consent)
  function set(k: number, v: Partial<Cond>) {
    update({ ...r, conditions: r.conditions.map((q, j) => (k === j ? { ...q, ...v } : q)) })
  }
  return (
    <ModalBox title={old ? 'Edit alert' : 'Create alert'} close={() => open()}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const data = { ...r, name: r.name.trim() || describe(r.conditions[0]) }
          if (
            await run(
              'rule',
              { data, id: old?.id, enabled: old?.enabled ?? true, consent },
              'Alert saved',
            )
          )
            open()
        }}
      >
        <label>
          Alert name
          <input
            placeholder="e.g. Strong institutional demand"
            maxLength={100}
            value={r.name}
            onChange={(e) => update({ ...r, name: e.target.value })}
          />
        </label>
        <div className="formgrid">
          <label>
            Applies to
            <Pick
              id={r.ipo || ''}
              set={(v) => update({ ...r, ipo: v || undefined })}
              none="All eligible IPOs"
            />
          </label>
          {!r.ipo && (
            <label>
              Category
              <Select
                label="Category"
                items={[...groups, 'All']}
                value={r.category}
                onChange={(v) => update({ ...r, category: v as Rule['category'] })}
              />
            </label>
          )}
        </div>
        <div className="between">
          <b>Conditions</b>
          {r.conditions.length > 1 && (
            <Select
              label="Logic"
              value={r.join}
              onChange={(v) => update({ ...r, join: v as Rule['join'] })}
            >
              <option value="AND">Match all (AND)</option>
              <option value="OR">Match any (OR)</option>
            </Select>
          )}
        </div>
        {r.conditions.map((c, k) => (
          <div className="condition stack" key={k}>
            <div className="between">
              <Select
                label="Condition"
                value={c.field}
                onChange={(v) => set(k, { field: v as Cond['field'], op: 'above' })}
              >
                {Object.entries(conditions).map(([key, n]) => (
                  <option value={key} key={key}>
                    {n}
                  </option>
                ))}
              </Select>
              {r.conditions.length > 1 && (
                <button
                  className="icon"
                  type="button"
                  aria-label="Remove condition"
                  onClick={() => update({ ...r, conditions: r.conditions.filter((_, j) => j !== k) })}
                >
                  <X />
                </button>
              )}
            </div>
            {!events.includes(c.field) && (
              <div className="formgrid">
                {!fixed.includes(c.field) && (
                  <label>
                    Crosses
                    <Select
                      label="Direction"
                      value={c.op}
                      items={['above', 'below']}
                      onChange={(v) => set(k, { op: v as Cond['op'] })}
                    />
                  </label>
                )}
                <Numeric
                  label="Threshold"
                  min={-100000}
                  v={c.value}
                  set={(value) => set(k, { value })}
                />
                {['rise', 'fall', 'rapid'].includes(c.field) && (
                  <Numeric
                    label="Window (minutes)"
                    step="1"
                    min={1}
                    max={10080}
                    v={c.minutes}
                    set={(minutes) => set(k, { minutes })}
                  />
                )}
              </div>
            )}
          </div>
        ))}
        {r.conditions.length < 10 && s.plan.id !== 'Free' && (
          <button
            className="link mint"
            type="button"
            onClick={() =>
              update({ ...r, conditions: [...r.conditions, { ...initial, field: 'qib', value: 5 }] })
            }
          >
            <Plus size={15} />
            Add condition
          </button>
        )}
        <div className="formgrid">
          <Numeric
            label="Cooldown (minutes)"
            step="1"
            v={r.cooldown}
            set={(cooldown) => update({ ...r, cooldown })}
          />
          <Numeric
            label="Reset margin"
            v={r.hysteresis}
            set={(hysteresis) => update({ ...r, hysteresis })}
          />
        </div>
        <small>
          Only new crossings trigger. The reset margin is in each indicator’s units. Delivery is{' '}
          {s.prefs.frequency.toLowerCase()} {s.prefs.paused ? 'and paused' : ''}.
        </small>
        {!s.prefs.consent && (
          <CheckBox
            label={
              s.demo ? 'Enable emails in the local demo inbox' : 'I consent to receive IPO alert emails'
            }
            value={consent}
            set={agree}
          />
        )}
        <button className="primary" disabled={busy}>
          {old ? 'Save changes' : 'Save alert'}
        </button>
      </form>
    </ModalBox>
  )
}
function Preferences() {
  const { s, run, busy, setCategory } = useApp()
  const [p, set] = useState<Prefs>(s.prefs)
  useEffect(() => {
    set(s.prefs)
  }, [JSON.stringify(s.prefs)])
  return (
    <Panel title="Preferences">
      <form
        className="inset stack"
        onSubmit={async (e) => {
          e.preventDefault()
          if (await run('prefs', { data: p }, 'Preferences saved')) setCategory(p.category)
        }}
      >
        <div className="formgrid">
          <label>
            Default category
            <Select
              label="Default category"
              value={p.category}
              items={groups}
              onChange={(v) => set({ ...p, category: v as Prefs['category'] })}
            />
          </label>
          <label>
            Display mode
            <Select
              label="Display mode"
              value={p.mode}
              items={['Beginner', 'Advanced']}
              onChange={(v) => set({ ...p, mode: v as Prefs['mode'] })}
            />
          </label>
          <label>
            Theme
            <Select
              label="Theme"
              value={p.theme}
              items={['dark', 'light']}
              onChange={(v) => set({ ...p, theme: v as Prefs['theme'] })}
            />
          </label>
          <label>
            Email frequency
            <Select
              label="Email frequency"
              value={p.frequency}
              items={s.plan.id === 'Free' ? ['Daily'] : ['Instant', 'Daily', 'Weekly']}
              onChange={(v) => set({ ...p, frequency: v as Prefs['frequency'] })}
            />
          </label>
        </div>
        <CheckBox
          label="I consent to receiving alert emails"
          value={p.consent}
          set={(consent) => set({ ...p, consent })}
        />
        <CheckBox label="Pause all emails" value={p.paused} set={(paused) => set({ ...p, paused })} />
        {s.plan.id === 'Premium' && !s.limited && (
          <CheckBox
            label="Include a daily watchlist research summary"
            value={p.research}
            set={(research) => set({ ...p, research })}
          />
        )}
        <div className="formgrid">
          {(['quietStart', 'quietEnd', 'digestHour'] as const).map((k, j) => (
            <Numeric
              key={k}
              label={['Quiet from (IST)', 'Quiet until (IST)', 'Digest hour (IST)'][j]}
              v={p[k]}
              set={(n) => set({ ...p, [k]: n })}
              step="1"
              max={23}
            />
          ))}
        </div>
        <small>
          Use whole hours from 0 to 23. Equal start and end disable quiet hours. Weekly digests run on
          Mondays.
        </small>
        <div className="row">
          <button disabled={busy} className="primary">
            Save preferences
          </button>
          <button
            className="btn"
            type="button"
            disabled={busy || s.limited}
            onClick={() => run('test', {}, 'Check delivery history for status')}
          >
            <Mail />
            Test email
          </button>
        </div>
      </form>
    </Panel>
  )
}
export function Alerts() {
  const { open, s, run } = useApp()
  return (
    <>
      <Title
        title="Alerts"
        sub={
          s.rules.filter((r) => r.enabled).length +
          ' of ' +
          s.plan.alerts +
          ' rules active · ' +
          (s.limited
            ? 'Delivery offline'
            : s.demo
              ? 'Local email capture'
              : s.prefs.frequency + ' emails')
        }
      >
        <button className="primary" onClick={() => open({ kind: 'rule' })}>
          <Plus />
          Create alert
        </button>
      </Title>
      <div className="columns">
        <div className="stack">
          <Panel title="My alerts">
            {s.rules.map(({ id, enabled, ...r }) => (
              <div className="item" key={id}>
                <div className="between">
                  <h3>{r.name}</h3>
                  <div className="actions">
                    <button
                      className="btn compact"
                      onClick={() => run('rule', { id, enabled: !enabled, data: r })}
                    >
                      {enabled ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      className="icon"
                      aria-label="Edit alert"
                      onClick={() => open({ kind: 'rule', rule: { ...r, id, enabled } })}
                    >
                      <Pencil />
                    </button>
                    <button
                      className="icon"
                      aria-label="Delete alert"
                      onClick={() => {
                        if (confirm('Delete this rule?')) run('removeRule', { id }, 'Rule removed')
                      }}
                    >
                      <Trash2 />
                    </button>
                  </div>
                </div>
                <p>{r.conditions.map(describe).join(' ' + r.join + ' ')}</p>
                <small>
                  {s.ipos.find((i) => i.id === r.ipo)?.name || r.category} ·{' '}
                  {enabled ? 'Enabled' : 'Off'} · {r.cooldown} min cooldown
                </small>
              </div>
            ))}
            {!s.rules.length && <Empty>Set a rule to track a new event or a threshold crossing.</Empty>}
          </Panel>
          <Panel title="Alert history">
            {s.history.map((e, k) => (
              <div className="item" key={k}>
                {e.message}
                <p>
                  {stamp(e.at)} · {e.status}
                </p>
              </div>
            ))}
            {!s.history.length && <Empty>No thresholds crossed yet.</Empty>}
          </Panel>
          <Panel title={s.demo ? 'Demo inbox' : 'Email deliveries'}>
            <div className="inset">
              {s.mail.map((m) => (
                <details key={m.id}>
                  <summary>
                    {m.subject} · {m.status} · {stamp(m.created)}
                  </summary>
                  <p className="mailbody">{m.body}</p>
                </details>
              ))}
              {!s.mail.length && <Empty>No emails queued yet.</Empty>}
            </div>
          </Panel>
        </div>
        <Preferences />
      </div>
    </>
  )
}
export function Account() {
  const { s, run, open } = useApp()
  return (
    <>
      <Title
        title="Account settings"
        sub={
          s.email ||
          (s.demo ? 'Local demo session' : 'Sign in to keep personal settings across devices.')
        }
      />
      <div className="two">
        <Preferences />
        <div className="stack">
          <Panel title="Identity and access">
            <div className="inset stack">
              {s.email ? (
                <>
                  <p>{s.email} · Verified</p>
                  <button className="btn" onClick={() => run('logout', {}, 'Signed out')}>
                    Sign out
                  </button>
                </>
              ) : (
                <button className="primary" onClick={() => open({ kind: 'auth' })}>
                  Sign in or register
                </button>
              )}
              <Link className="btn" to="/pricing">
                Manage plan
              </Link>
            </div>
          </Panel>
          <Panel title="Your data">
            <div className="inset stack">
              <p>
                Download your own entries and settings, or remove this account and its saved rules,
                watchlist and applications.
              </p>
              <button
                className="btn"
                onClick={async () => {
                  const r = await run('export')
                  if (r) download('sentinel-account.json', JSON.stringify(r, null, 2))
                }}
              >
                Export account data
              </button>
              {s.limited && (
                <small>
                  Account removal requires the private server connection. You can still remove individual
                  records.
                </small>
              )}
              <button
                disabled={s.limited}
                className="btn negative"
                onClick={() => {
                  const v = prompt('This action is permanent. Type DELETE to remove this account.')
                  if (v === 'DELETE') run('deleteAccount', { confirm: v }, 'Account deleted')
                }}
              >
                Delete account
              </button>
            </div>
          </Panel>
        </div>
      </div>
    </>
  )
}
export function PositionEditor({ modal }: { modal: Modal }) {
  const { s, open, run, busy } = useApp()
  const init = (id: string): Position => {
    const i = s.ipos.find((i) => i.id === id)!
    return {
      ipo: id,
      date: ist(),
      lots: 1,
      amount: min(i) || 0,
      shares: 0,
      status: 'Pending',
      buy: i.high || 0,
      mark: i.listing?.price || i.high || 0,
      sell: 0,
      sold: 0,
      fees: 0,
      tax: 0,
    }
  }
  const [p, set] = useState<Position>(modal.position || init(s.ipos[0].id))
  const fields = {
    lots: 'Lots',
    amount: 'Application ₹',
    shares: 'Shares allotted',
    buy: 'Purchase price ₹',
    sold: 'Shares sold',
    sell: 'Selling price ₹',
    mark: 'Latest price ₹',
    fees: 'Total charges ₹',
    tax: 'Assumed tax %',
  }
  return (
    <ModalBox title="Record application" close={() => open()}>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault()
          const { id, ...data } = p as Position & { id?: string }
          if (await run('position', { id, data }, 'Application saved')) open()
        }}
      >
        <Pick id={p.ipo} set={(v) => set(init(v))} />
        <div className="formgrid">
          <label>
            Application date
            <input
              type="date"
              required
              value={p.date}
              onChange={(e) => set({ ...p, date: e.target.value })}
            />
          </label>
          <label>
            Allotment
            <Select
              label="Allotment"
              items={['Pending', 'Allotted', 'Not allotted', 'Withdrawn']}
              value={p.status}
              onChange={(status) =>
                set({
                  ...p,
                  status: status as Position['status'],
                  ...(status !== 'Allotted' ? { shares: 0, sold: 0 } : {}),
                })
              }
            />
          </label>
          {(Object.keys(fields) as (keyof typeof fields)[])
            .filter((k) => p.status === 'Allotted' || ['lots', 'amount', 'fees'].includes(k))
            .map((k) => {
              const money = fields[k].includes('₹')
              return (
                <Numeric
                  key={k}
                  label={fields[k]}
                  v={p[k] / (money ? 100 : 1)}
                  step={money || k === 'tax' ? '0.01' : '1'}
                  set={(v) => set({ ...p, [k]: money ? Math.round(v * 100) : v })}
                />
              )
            })}
        </div>
        <button className="primary" disabled={busy}>
          Save application
        </button>
      </form>
    </ModalBox>
  )
}
export function Portfolio() {
  const { s, open, run } = useApp()
  const positions = s.positions.map((p) => ({ ...p, ...metrics(p) })),
    allot = positions.filter((p) => p.status === 'Allotted'),
    decided = positions.filter((p) => ['Allotted', 'Not allotted'].includes(p.status)),
    listed = allot
      .map((p) => s.ipos.find((i) => i.id === p.ipo)?.listing?.price)
      .filter((p): p is number => p != null)
  const sum = (k: keyof ReturnType<typeof metrics>) => rs(positions.reduce((a, p) => a + p[k], 0))
  const [period, set] = useState('Monthly')
  const map: Record<string, number> = {}
  positions.forEach((p) => {
    const key = p.date.slice(0, period === 'Monthly' ? 7 : 4)
    map[key] = (map[key] || 0) + p.net + p.unrealized
  })
  return (
    <>
      <Title title="Portfolio" sub="Manual records · Amounts in INR">
        <button
          className="btn"
          disabled={!positions.length}
          onClick={() => download('applications-paise.csv', csv(positions))}
        >
          <Download />
          Export CSV
        </button>
        <button
          className="primary"
          disabled={!s.ipos.length || s.plan.id === 'Free'}
          onClick={() => open({ kind: 'position' })}
        >
          <Plus />
          Add application
        </button>
      </Title>
      <Gate>
        <Cards
          data={{
            'Capital deployed': sum('deployed'),
            'Capital blocked': sum('blocked'),
            'Realised P/L': sum('realized'),
            'Unrealised P/L': sum('unrealized'),
          }}
        />
        <Panel title="Applications">
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    'Company',
                    'Lots',
                    'Status',
                    'Allotted',
                    'Retained',
                    'Realised',
                    'Unrealised',
                    'Charges',
                    '',
                  ].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.positions.map((p, k) => {
                  const t = positions[k]
                  return (
                    <tr key={p.id}>
                      <td>
                        {s.ipos.find((i) => i.id === p.ipo)?.name || p.ipo}
                        <small>
                          {dt(p.date)} · {rs(p.amount)}
                        </small>
                      </td>
                      <td>{p.lots}</td>
                      <td>{p.status}</td>
                      <td>{p.shares}</td>
                      <td>{t.held}</td>
                      <td>{rs(t.realized)}</td>
                      <td>{rs(t.unrealized)}</td>
                      <td>{rs(t.fees)}</td>
                      <td>
                        <button
                          className="icon"
                          aria-label="Edit application"
                          onClick={() => open({ kind: 'position', position: p })}
                        >
                          <Pencil />
                        </button>
                        <button
                          aria-label="Remove application"
                          className="icon"
                          onClick={() => {
                            if (confirm('Delete this application?')) run('removePosition', { id: p.id })
                          }}
                        >
                          <Trash2 />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {!positions.length && (
            <Empty>Add your first IPO application to track blocked capital and returns.</Empty>
          )}
        </Panel>
        <div className="two">
          <Panel title="Outcome summary">
            <Values
              v={{
                'Allotment success': pct(
                  decided.length ? (100 * allot.length) / decided.length : undefined,
                  false,
                ),
                'Profitable listings': pct(
                  listed.length
                    ? (100 *
                        allot.filter(
                          (p) => (s.ipos.find((i) => i.id === p.ipo)?.listing?.price || 0) > p.buy,
                        ).length) /
                        listed.length
                    : undefined,
                  false,
                ),
                'Estimated tax': sum('liability'),
              }}
            />
            <p>Based on your input rate per profitable application. Loss offsets are excluded.</p>
          </Panel>
          <Panel
            title="Net P/L by application date"
            action={
              <Select label="Period" items={['Monthly', 'Yearly']} value={period} onChange={set} />
            }
          >
            <Values
              v={Object.fromEntries(
                Object.entries(map)
                  .sort()
                  .map(([k, v]) => [k, rs(v)]),
              )}
            />
          </Panel>
        </div>
      </Gate>
    </>
  )
}
export function Pricing() {
  const { s, run, busy } = useApp(),
    [period, set] = useState('monthly')
  async function pay(plan: string) {
    const r = await run('checkout', { plan, period })
    if (r?.url) location.assign(r.url)
  }
  return (
    <>
      <Title
        title="Plans and billing"
        sub={
          s.billing
            ? 'Choose a monthly or annual subscription.'
            : 'Billing is disabled. All features are available at no charge.'
        }
      >
        <Select label="Billing cycle" items={['monthly', 'annual']} value={period} onChange={set} />
      </Title>
      <div className="plans">
        {s.plans.map((p, k) => (
          <Panel key={p.id} title={p.id}>
            <div className="inset stack">
              <h1>
                {rs(period === 'monthly' ? p.monthly : p.annual)}
                <small> / {period === 'monthly' ? 'month' : 'year'}</small>
              </h1>
              <p>
                {p.alerts} active alerts · {p.research} research queries per day
              </p>
              <p>
                {
                  [
                    'Daily digest, basic trends, watchlist and calculators.',
                    'Instant and weekly delivery, multi-condition rules, historical analytics, portfolio and comparison.',
                    'All Pro tools, expanded limits and personal research digests.',
                  ][k]
                }
              </p>
              {s.billing && (
                <button
                  className="primary"
                  disabled={busy || (s.plan.id === p.id && (s.sub?.period === period || !k))}
                  onClick={() => {
                    if (
                      (s.sub?.status !== 'active' && k) ||
                      confirm(
                        k
                          ? 'Schedule the plan change at renewal?'
                          : 'Cancel your recurring subscription?',
                      )
                    )
                      pay(p.id)
                  }}
                >
                  {!k && s.sub
                    ? 'Cancel renewal'
                    : s.plan.id === p.id && (s.sub?.period === period || !k)
                      ? 'Current plan'
                      : 'Select ' + p.id}
                </button>
              )}
            </div>
          </Panel>
        ))}
      </div>
      {s.sub && (
        <p>
          Subscription {s.sub.status} · paid through {stamp(s.sub.expires)} · {s.sub.pending}
        </p>
      )}
      <Panel title="Payment history">
        {s.payments.map((p, k) => (
          <div className="between item" key={k}>
            {dt(p.at)} · {rs(p.amount)} · {p.status}
            {p.invoice && (
              <button
                className="btn"
                onClick={async () => {
                  const r = await run('invoice', { invoice: p.invoice })
                  if (r?.url) location.assign(r.url)
                }}
              >
                Invoice
              </button>
            )}
          </div>
        ))}
        {!s.payments.length && <Empty>No payments recorded.</Empty>}
      </Panel>
    </>
  )
}
export function Admin() {
  const { s, run, notify } = useApp()
  const [r, set] = useState<any>(),
    [cfg, configure] = useState(s.config),
    [data, edit] = useState(''),
    [ipo, pick] = useState(''),
    [plan, update] = useState<Plan>()
  const reload = async () => set(await run('admin'))
  useEffect(() => {
    reload()
  }, [])
  if (!r) return <Empty>Loading operational data…</Empty>
  return (
    <>
      <Title title="Administration">
        <button className="btn" onClick={() => download('operations.json', JSON.stringify(r, null, 2))}>
          Export report
        </button>
      </Title>
      <Cards
        data={{
          Accounts: r.usage.users,
          'Active (30 days)': r.usage.active,
          'Database MB': num(Number(r.usage.bytes) / 1e6),
          'Provider count': r.providers.length,
        }}
      />
      <div className="two">
        <Panel title="Market records">
          <div className="inset stack">
            <Pick
              id={ipo}
              set={(id) => {
                pick(id)
                const i = s.ipos.find((t) => t.id === id)
                if (!i) {
                  edit('')
                  return
                }
                const {
                  g,
                  s: subs,
                  docs,
                  fin,
                  market,
                  source,
                  first,
                  observed,
                  listing,
                  preClose,
                  ...profile
                } = i
                edit(JSON.stringify({ profile, at: new Date().toISOString() }, null, 2))
              }}
              none="Create from JSON"
            />
            <label>
              Validated feed record
              <textarea rows={12} value={data} onChange={(e) => edit(e.target.value)} />
            </label>
            <button
              className="primary"
              onClick={async () => {
                try {
                  await run('correct', { data: JSON.parse(data) }, 'Correction saved and locked')
                  reload()
                } catch {
                  notify('Invalid JSON')
                }
              }}
            >
              Save correction
            </button>
            {ipo && (
              <div className="row">
                <button
                  className="btn"
                  onClick={() => run('unlock', { ipo }, 'Automatic updates enabled')}
                >
                  Release lock
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    if (confirm('Archive this issue?')) run('archive', { ipo, on: true }, 'Archived')
                  }}
                >
                  Archive
                </button>
              </div>
            )}
          </div>
        </Panel>
        <Panel title="Features and weights">
          <div className="inset stack">
            <label>
              Announcement
              <input
                value={cfg.announcement}
                onChange={(e) => configure({ ...cfg, announcement: e.target.value })}
              />
            </label>
            {(['research', 'alerts'] as const).map((k) => (
              <CheckBox
                key={k}
                label={'Enable ' + k}
                value={cfg[k]}
                set={(v) => configure({ ...cfg, [k]: v })}
              />
            ))}
            <div className="formgrid">
              {names.map((v, k) => (
                <Numeric
                  key={k}
                  label={v}
                  v={cfg.weights[k]}
                  set={(n) =>
                    configure({ ...cfg, weights: cfg.weights.map((t, j) => (k === j ? n : t)) })
                  }
                />
              ))}
            </div>
            <button className="btn" onClick={() => run('config', { data: cfg }, 'Settings saved')}>
              Save settings
            </button>
          </div>
        </Panel>
      </div>
      <Panel title="Plans and usage limits">
        <div className="inset stack">
          <Select
            label="Plan"
            items={['', 'Free', 'Pro', 'Premium']}
            value={plan?.id || ''}
            onChange={(v) => update(r.plans.find((p: Plan) => p.id === v))}
          />
          {plan && (
            <>
              <div className="formgrid">
                {(['monthly', 'annual', 'alerts', 'research'] as const).map((k) => (
                  <Numeric
                    key={k}
                    label={k + (['monthly', 'annual'].includes(k) ? ' (paise)' : '')}
                    v={plan[k]}
                    set={(n) => update({ ...plan, [k]: n })}
                  />
                ))}
                {(['monthly_id', 'annual_id'] as const).map((k) => (
                  <label key={k}>
                    {k}
                    <input
                      value={plan[k] || ''}
                      onChange={(e) => update({ ...plan, [k]: e.target.value })}
                    />
                  </label>
                ))}
              </div>
              <button
                className="btn"
                onClick={async () => {
                  await run('plan', { data: plan }, 'Plan saved')
                  reload()
                }}
              >
                Save plan
              </button>
            </>
          )}
        </div>
      </Panel>
      {['deliveries', 'jobs', 'providers', 'health', 'users', 'audit'].map((k) => (
        <Panel key={k} title={k}>
          <div className="scroll">
            <pre className="pad">{JSON.stringify(r[k], null, 2)}</pre>
          </div>
        </Panel>
      ))}
    </>
  )
}
