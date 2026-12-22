import { useState } from 'react'
import {
  Plus,
  SlidersHorizontal,
  ArrowUpDown,
  ChevronRight,
  ChevronLeft,
  CalendarDays,
  Layers3,
  TrendingUp,
  UsersRound,
  ChartNoAxesColumnIncreasing,
  ArrowUpRight,
  ArrowDownRight,
  Clock3,
  ChevronDown,
  ArrowRight,
  Building2,
  ListFilter,
  Search,
} from 'lucide-react'
import {
  groups,
  dt,
  ist,
  day,
  phase,
  type IPO,
  premium,
  last,
  bids,
  num,
  pct,
  rs,
  x,
  cr,
  change,
  scores,
  min,
  gain,
  stamp,
  stale,
} from '@/lib/model'
import { useApp, Link, Panel, Select, More, Logo, StarButton, Empty, Spark, Tip, Title } from './ui'
import { PremiumNotice, PremiumValue } from './Premium'
import { sourceQuotes, filingsOnly, offerOrder } from '@/lib/filings'
import { FilingStats, OfferSizes } from './Filings'
import dynamic from 'next/dynamic'
const Lines = dynamic(() => import('./Lines'), {
  ssr: false,
  loading: () => <div className="skeleton chart" />,
})
export function Category() {
  const { category, setCategory } = useApp()
  return (
    <Select label="IPO category" items={[...groups, 'All']} value={category} onChange={setCategory} />
  )
}
const avg = (a: (number | undefined)[]) => {
  const b = a.filter((x): x is number => x != null)
  return b.length ? b.reduce((x, y) => x + y, 0) / b.length : undefined
}
function Numbers() {
  const { ipos } = useApp(),
    active = ipos.filter((i) => phase(i) === 'Open'),
    soon = ipos.filter((i) => phase(i) === 'Upcoming')
  const now = Date.now(),
    at = (k: number) => now - ((35 - k) * day) / 8
  const closing = active.filter((i) => i.close && ist(i.close) === ist()).length
  const arr = Array.from({ length: 36 }, (_, k) => at(k))
  const mean = avg(active.map((i) => premium(i, last(i)?.gmp))),
    moves = avg(active.map((i) => change(i)))
  const total = avg(active.map((i) => bids(i)?.total))
  const ser = arr
    .map((t) => avg(active.map((i) => premium(i, i.g.findLast((r) => Date.parse(r.at) <= t)?.gmp))))
    .filter((v): v is number => v != null)
  const subs = arr
    .map((t) => avg(active.map((i) => i.s.findLast((r) => Date.parse(r.at) <= t)?.total)))
    .filter((v): v is number => v != null)
  const opening = soon.filter((i) => i.open && Date.parse(i.open) - now < day * 7).length
  const charts = [
    {
      title: 'Open IPOs',
      value: active.length,
      icon: Layers3,
      c: 'mint',
      txt: closing + ' closing today',
      a: arr
        .filter((_, k) => k % 2 === 1)
        .map(
          (t) =>
            ipos.filter((i) => phase({ ...i, listed: false, listing: undefined }, t) === 'Open').length,
        ),
    },
    {
      title: 'Upcoming IPOs',
      value: soon.length,
      icon: CalendarDays,
      c: 'violet',
      txt: opening + ' in next 7 days',
      a: Array.from(
        { length: 18 },
        (_, k) => soon.filter((i) => i.open && Date.parse(i.open) < now + ((k + 1) * day) / 2).length,
      ),
    },
    {
      title: 'Avg. GMP',
      value: pct(mean, false),
      icon: TrendingUp,
      c: 'blue',
      txt:
        moves == null ? (
          'Open issues'
        ) : (
          <>
            <span className={moves < 0 ? 'negative' : 'mint'}>
              {moves < 0 ? <ArrowDownRight /> : <ArrowUpRight />}
              {num(Math.abs(moves), 1)} pp
            </span>{' '}
            vs yesterday
          </>
        ),
      a: ser,
    },
    {
      title: 'Avg. subscription',
      value: x(total),
      icon: UsersRound,
      c: 'gold',
      txt: 'Across open IPOs',
      a: subs,
    },
  ]
  return (
    <div className="stats">
      {charts.map(({ title, value, icon: I, c, txt, a }, k) => (
        <section
          key={title}
          className="panel stat"
          style={{ '--c': 'var(--' + c + ')' } as React.CSSProperties}
        >
          <div className="statlabel">
            <span>
              <I size={17} />
            </span>
            {title}
          </div>
          <strong>{value}</strong>
          <small>{txt}</small>
          <div
            className="mini"
            title={
              [
                'Open issue count over the past four days',
                'Cumulative openings over the next nine days',
                'Average unofficial premium over time',
                'Average applications per share over time',
              ][k]
            }
          >
            {!ipos.length ? null : k < 2 ? (
              <div className="bars">
                {a.map((v, j) => (
                  <b
                    key={j}
                    style={{
                      height: Math.max(3, (95 * v) / Math.max(1, ...a)) + '%',
                      opacity: 0.28 + (0.72 * j) / a.length,
                    }}
                  />
                ))}
              </div>
            ) : (
              <Spark color="var(--c)" area data={a} />
            )}
          </div>
        </section>
      ))}
    </div>
  )
}
const opts = [
  'Company',
  'Price band',
  'GMP',
  'Subscribed',
  'Closes',
  'Min. investment',
  'Issue size',
  'Risk',
  'Sector',
  'Listing gain',
]
function value(i: IPO, k: string, w: number[]) {
  switch (k) {
    case 'Price band':
      return i.high
    case 'Company':
      return i.name
    case 'Lowest GMP ₹': {
      const quotes = sourceQuotes(i)
      return quotes.length ? Math.min(...quotes.map((q) => q.gmp)) : undefined
    }
    case 'GMP':
      return premium(i, last(i)?.gmp)
    case 'Subscribed':
      return bids(i)?.total
    case 'Opens':
      return i.open
    case 'Closes':
      return i.close
    case 'Min. investment':
      return min(i)
    case 'Issue size':
      return i.size
    case 'Risk':
      return scores(i, w).risk
    case 'Sector':
      return i.sector
    case 'Listing gain':
      return gain(i)
  }
}
export function Tracker({ wide = false, watch = false }: { wide?: boolean; watch?: boolean }) {
  const { s, ipos, go } = useApp(),
    filings = filingsOnly(s),
    [selected, choose] = useState(''),
    [filter, show] = useState(false),
    [q, search] = useState(''),
    [order, sort] = useState(''),
    [asc, setAsc] = useState(false),
    [page, jump] = useState(0),
    [f, set] = useState<Record<string, string>>({})
  const issues = watch ? s.ipos.filter((i) => s.watch.includes(i.id)) : ipos
  const hasQuotes = issues.some((i) => sourceQuotes(i).length > 0)
  const tab = selected || (wide || filings || !issues.some((i) => phase(i) === 'Open') ? 'All' : 'Open')
  const groups = ['All', 'Open', 'Upcoming', 'Closed', 'Listed']
  const list = (t: string) => issues.filter((i) => t === 'All' || phase(i) === t)
  const pick = (k: string) => {
    sort(k)
    setAsc(k === order ? !asc : k === 'Company' || k === 'Opens' || k === 'Closes' || k === 'Sector')
    jump(0)
  }
  const match = list(tab).filter(
    (i) =>
      i.name.toLowerCase().includes(q.toLowerCase()) &&
      (!f.sector || i.sector === f.sector) &&
      (!f.g ||
        (filings ? sourceQuotes(i) : [last(i)]).some((q) => Number(premium(i, q?.gmp)) >= +f.g)) &&
      (!f.d || Number(bids(i)?.total) >= +f.d) &&
      (!f.m || Number(min(i)) <= +f.m * 100) &&
      (!f.r || Number(scores(i, s.config.weights).risk ?? NaN) <= +f.r) &&
      (!f.size || Number(i.size) >= +f.size * 1e9) &&
      (!f.close || (i.close && ist(i.close) <= f.close)),
  )
  if (order)
    match.sort((a, b) => {
      const l = value(a, order, s.config.weights),
        r = value(b, order, s.config.weights)
      return l == null
        ? r == null
          ? 0
          : 1
        : r == null
          ? -1
          : (l < r ? -1 : l > r ? 1 : 0) * (asc ? 1 : -1)
    })
  else if (tab === 'All' || filings) match.sort(offerOrder)
  const length = wide ? 15 : 7
  const currentPage = Math.min(page, Math.max(0, Math.ceil(match.length / length) - 1))
  const filingSort = [
    'Company',
    'Opens',
    'Closes',
    'Price band',
    ...(hasQuotes ? ['Lowest GMP ₹'] : []),
    'Issue size',
    'Min. investment',
    'Sector',
  ]
  const filtered = Object.values(f).some(Boolean) || q
  const title = (v: string, txt = v) => (
    <th>
      <button aria-label={'Sort by ' + v} onClick={() => pick(v)}>
        {txt}
        {order === v ? asc ? ' ↑' : ' ↓' : <ArrowUpDown size={12} />}
      </button>
    </th>
  )
  return (
    <Panel
      className={filings ? 'tracker filingtable' : 'tracker'}
      title={wide ? (watch ? 'Saved IPOs' : 'IPO directory') : 'IPO tracker'}
      action={<div className="row">{!wide && <More to="/ipos" />}</div>}
    >
      <div className="tabbar">
        <div className="tabs">
          {groups.map((t) => (
            <button
              key={t}
              onClick={() => {
                choose(t)
                jump(0)
              }}
              className={tab === t ? 'current' : ''}
            >
              {t}
              {t === tab && <span>{list(t).length}</span>}
            </button>
          ))}
        </div>
        <button
          className={'btn compact ' + (filter || filtered ? 'selected' : '')}
          onClick={() => show(!filter)}
        >
          <SlidersHorizontal size={15} />
          <span>Filters</span>
          {filtered ? ' •' : ''}
        </button>
      </div>
      {filter && (
        <div className="filter formgrid">
          <label>
            Search
            <input
              value={q}
              onChange={(e) => {
                search(e.target.value)
                jump(0)
              }}
            />
          </label>
          <label>
            Sector
            <Select
              label="Sector"
              value={f.sector || ''}
              onChange={(sector) => {
                set({ ...f, sector })
                jump(0)
              }}
            >
              <option value="">All sectors</option>
              {[...new Set(issues.map((i) => i.sector))].filter(Boolean).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </label>
          {Object.entries({
            ...(!filings || hasQuotes ? { g: 'Min GMP %' } : {}),
            ...(filings ? {} : { d: 'Min demand ×', r: 'Max risk' }),
            m: 'Max investment ₹',
            size: 'Min issue ₹ Cr',
            close: 'Close by',
          }).map(([key, name]) => (
            <label key={key}>
              {name}
              <input
                type={key === 'close' ? 'date' : 'number'}
                value={f[key] || ''}
                onChange={(e) => {
                  set({ ...f, [key]: e.target.value })
                  jump(0)
                }}
              />
            </label>
          ))}
          <Select
            label="Sort by"
            value={order}
            onChange={pick}
            items={['', ...(filings ? filingSort : opts)]}
          />
          <button
            className="btn"
            onClick={() => {
              search('')
              set({})
              sort('')
              jump(0)
            }}
          >
            Reset
          </button>
        </div>
      )}
      {filings && issues.length > 0 && <PremiumNotice available={hasQuotes} />}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {title('Company')}
              {filings ? (
                <>
                  {title('Price band')}
                  {hasQuotes ? (
                    title('Lowest GMP ₹', 'GMP')
                  ) : (
                    <th scope="col">
                      <Tip term="GMP" />
                    </th>
                  )}
                  <th>Status</th>
                  {title('Opens')}
                  {title('Closes')}
                  {wide && title('Min. investment', 'Min. invest')}
                  {title('Issue size')}
                </>
              ) : (
                <>
                  {title('Price band')}
                  {title('GMP')}
                  <th>7D trend</th>
                  {title('Subscribed')}
                  {wide && title('Min. investment', 'Min. invest')}
                  {wide && title('Issue size')}
                  {wide && title('Risk')}
                  {tab === 'Listed'
                    ? title('Listing gain', 'Gain')
                    : title(tab === 'Upcoming' ? 'Opens' : 'Closes')}{' '}
                </>
              )}
              <th />
            </tr>
          </thead>
          <tbody>
            {match.slice(currentPage * length, (currentPage + 1) * length).map((i) => {
              const p = last(i),
                v = premium(i, p?.gmp),
                a = i.g
                  .filter((g) => p && Date.parse(p.at) - Date.parse(g.at) <= 7 * day)
                  .map((g) => g.gmp),
                r = scores(i, s.config.weights),
                today = phase(i) === 'Open' && i.close && ist(i.close) === ist(),
                detail = '/ipo/' + i.id
              return (
                <tr key={i.id} onClick={() => go(detail)}>
                  <td>
                    <Link
                      className="company"
                      to={detail}
                      onClick={(e) => {
                        e.stopPropagation()
                        go(detail)
                      }}
                    >
                      <Logo i={i} />
                      <span>
                        {i.name}
                        <small>
                          {!filings && (wide || tab === 'All') ? phase(i) + ' · ' : ''}
                          {i.sector || i.category}
                          {filings && (
                            <span className="compactdates">
                              <span className={'mobile-phase ' + phase(i)}>{phase(i)} · </span>
                              {dt(i.open)} – {dt(i.close)}
                            </span>
                          )}
                        </small>
                      </span>
                    </Link>
                  </td>
                  <td>
                    {i.low && i.low !== i.high ? rs(i.low) + ' – ' : ''}
                    {rs(i.high)}
                  </td>
                  {filings ? (
                    <>
                      <td className="gmp-quote">
                        <PremiumValue i={i} compact />
                      </td>
                      <td>
                        <span className={'badge ' + phase(i)}>{phase(i)}</span>
                      </td>
                      <td>{dt(i.open)}</td>
                      <td>{dt(i.close)}</td>
                      {wide && <td className="minimum">{rs(min(i))}</td>}
                      <td className="amount">
                        {i.size ? (
                          cr(i.size)
                        ) : i.shares ? (
                          <>
                            {num(i.shares)}
                            <small>shares</small>
                          </>
                        ) : i.fresh ? (
                          <>
                            {cr(i.fresh)}
                            <small>fresh issue</small>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                    </>
                  ) : (
                    <>
                      <td title={(p?.source || 'Unavailable') + ' · ' + stamp(p?.at)}>
                        <b>{rs(p?.gmp)}</b>
                        <small className={(v ?? 0) < 0 ? 'negative' : 'mint'}>
                          {pct(v)}
                          {p?.disputed
                            ? ' · disputed'
                            : p && phase(i) === 'Open' && stale(p.at)
                              ? ' · stale'
                              : ''}
                        </small>
                      </td>
                      <td>
                        <Spark data={a} color={a.at(-1)! < a[0] ? 'var(--red)' : 'var(--mint)'} />
                      </td>
                      <td>{x(bids(i)?.total)}</td>
                      {wide && (
                        <>
                          <td>{rs(min(i))}</td>
                          <td>{cr(i.size)}</td>
                          <td>{r.risk ?? '—'}</td>
                        </>
                      )}
                      <td>
                        {tab === 'Listed' ? (
                          pct(gain(i))
                        ) : today ? (
                          <span className="today">Today</span>
                        ) : (
                          dt(tab === 'Upcoming' ? i.open : i.close)
                        )}
                      </td>
                    </>
                  )}
                  <td>
                    <StarButton i={i} />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {!match.length && (
        <Empty>
          {watch && !issues.length ? (
            'Select a star beside an IPO to save it here.'
          ) : filtered ? (
            'No IPOs match these filters.'
          ) : !issues.length && !watch && s.ipos.length ? (
            'No issues in this category. Select All in the category menu to see available IPOs.'
          ) : (
            <>
              No {tab === 'All' ? '' : tab.toLowerCase() + ' '}issues available.{' '}
              {tab !== 'All' && !!issues.length && (
                <button
                  className="mint"
                  onClick={() => {
                    choose('All')
                    jump(0)
                  }}
                >
                  Show all {issues.length} IPOs
                </button>
              )}
            </>
          )}
        </Empty>
      )}
      {match.length > length && (
        <div className="between pad">
          <button disabled={!currentPage} className="btn" onClick={() => jump(currentPage - 1)}>
            Previous
          </button>
          {currentPage + 1} / {Math.ceil(match.length / length)}
          <button
            disabled={(currentPage + 1) * length >= match.length}
            className="btn"
            onClick={() => jump(currentPage + 1)}
          >
            Next
          </button>
        </div>
      )}
    </Panel>
  )
}
export function Listings({ watch }: { watch: boolean }) {
  return (
    <>
      <Title
        title={watch ? 'Watchlist' : 'All IPOs'}
        sub={
          watch
            ? 'Your saved issues across all categories.'
            : 'Compare offer terms and the latest available readings.'
        }
      >
        {!watch && <Category />}
        <Link to="/compare" className="btn">
          Compare IPOs
        </Link>
      </Title>
      <Tracker wide watch={watch} />
    </>
  )
}
const events = (ipos: IPO[]) =>
  ipos
    .flatMap((i) =>
      (
        [
          ['Opens', i.open],
          ['Closes', i.close],
          ['Allotment', i.allot],
          ['Refund', i.refund],
          ['Listing', i.list],
        ] as const
      ).flatMap(([title, date]) => (date ? [{ title, date, i }] : [])),
    )
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
function Events({ list }: { list: ReturnType<typeof events> }) {
  return (
    <div className="events">
      {list.map(({ title, date, i }) => (
        <Link to={'/ipo/' + i.id} key={title + i.id} className="event">
          <span className="date">
            <b>{dt(date, { day: '2-digit' })}</b>
            {dt(date, { month: 'short' })}
          </span>
          <span>
            {i.name}
            <small>
              {i.filingUrl
                ? dt(date, { weekday: 'long' })
                : dt(date, { weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) +
                  ' IST'}
            </small>
          </span>
          <em className={title}>{title}</em>
        </Link>
      ))}
      {!list.length && <Empty>No scheduled events.</Empty>}
    </div>
  )
}
export function CalendarPage() {
  const { ipos } = useApp(),
    [offset, set] = useState(0),
    [chosen, pick] = useState(''),
    [type, filter] = useState('All events')
  const start = new Date(ist() + 'T00:00Z')
  start.setUTCDate(1)
  start.setUTCMonth(start.getUTCMonth() + offset)
  const days = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate(),
    list = events(ipos).filter(
      (e) =>
        ist(e.date).slice(0, 7) === ist(+start).slice(0, 7) &&
        (type === 'All events' || e.title === type),
    )
  return (
    <>
      <Title title="IPO calendar" sub="Scheduled dates · Indian Standard Time">
        <Category />
        <Select
          label="Event type"
          value={type}
          onChange={filter}
          items={['All events', 'Opens', 'Closes', 'Allotment', 'Refund', 'Listing']}
        />
      </Title>
      <div className="columns">
        <Panel
          title={dt(+start, { month: 'long', year: 'numeric' })}
          action={
            <div className="row">
              {[-1, 0, 1].map((d) => (
                <button
                  className="btn compact"
                  key={d}
                  onClick={() => {
                    set(d ? offset + d : 0)
                    pick('')
                  }}
                >
                  {d === 0 ? 'Today' : d < 0 ? '‹' : '›'}
                </button>
              ))}
            </div>
          }
        >
          <div className="calendar">
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
              <small key={d}>{d}</small>
            ))}
            {Array.from({ length: start.getUTCDay() }, (_, k) => (
              <span key={k} />
            ))}
            {Array.from({ length: days }, (_, k) => {
              const d = ist(+start + k * day),
                e = list.filter((e) => ist(e.date) === d)
              return (
                <button
                  key={d}
                  className={chosen === d ? 'selected' : ist() === d ? 'mint' : ''}
                  onClick={() => pick(d === chosen ? '' : d)}
                >
                  {k + 1}
                  <small>{e.length ? e.length + ' events' : ''}</small>
                </button>
              )
            })}
          </div>
        </Panel>
        <Panel title={chosen ? dt(chosen) : 'This month'} className="calendarlist">
          <Events list={chosen ? list.filter((e) => ist(e.date) === chosen) : list} />
        </Panel>
      </div>
    </>
  )
}
function Movers() {
  const { ipos } = useApp()
  const [mode, set] = useState('Highest GMP')
  const ranked = ipos
    .filter((i) => phase(i) === 'Open')
    .map((i) => ({
      i,
      v:
        mode === 'Highest GMP'
          ? premium(i, last(i)?.gmp)
          : mode === 'QIB demand'
            ? bids(i)?.qib
            : mode === 'Most subscribed'
              ? bids(i)?.total
              : change(i),
    }))
    .filter(
      (t) => t.v != null && (mode !== 'Falling GMP' || t.v < 0) && (mode !== 'Rising GMP' || t.v > 0),
    )
    .sort((a, b) => (b.v! - a.v!) * (mode === 'Falling GMP' ? -1 : 1))
  return (
    <Panel
      title="Market leaders"
      action={
        <Select
          label="Ranking"
          items={['Highest GMP', 'Rising GMP', 'Falling GMP', 'QIB demand', 'Most subscribed']}
          value={mode}
          onChange={set}
        />
      }
    >
      {ranked.slice(0, 4).map(({ i, v }) => (
        <Link className="pick" key={i.id} to={'/ipo/' + i.id}>
          <Logo i={i} />
          {i.name}
          <b className={v! < 0 ? 'negative' : 'mint'}>
            {mode === 'Highest GMP' ? pct(v) : mode.includes('GMP') ? num(v) + ' pp' : x(v)}
          </b>
        </Link>
      ))}
      {!ranked.length && <Empty>No readings</Empty>}
    </Panel>
  )
}
export function Dashboard() {
  const { s, ipos, open } = useApp(),
    filings = filingsOnly(s),
    [span, set] = useState('7D')
  const active = ipos.filter((i) => phase(i) === 'Open'),
    chart = active
      .filter((i) => last(i))
      .sort((a, b) => (premium(b, last(b)?.gmp) ?? 0) - (premium(a, last(a)?.gmp) ?? 0))
      .slice(0, 3)
  const latest = ipos
    .map((i) => i.observed)
    .sort()
    .at(-1)
  const upcoming = events(ipos).filter((e) => Date.parse(e.date) > Date.now() && e.title !== 'Refund')
  const recent = ipos
    .filter((i) => i.listing)
    .sort((a, b) => Date.parse(b.listing!.at) - Date.parse(a.listing!.at))
  return (
    <>
      <Title
        title="Market overview"
        sub={
          <>
            <CalendarDays size={15} />
            {dt(Date.now(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            <span className="dot" />{' '}
            <span title={stamp(latest)}>
              {s.demo ? 'Demo data' : filings ? 'Filings checked' : 'Updated'}
              {latest
                ? filings
                  ? ' · ' + stamp(latest)
                  : ' · ' + dt(latest, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) + ' IST'
                : ' · unavailable'}
            </span>
          </>
        }
      >
        <Category />
        <button className="primary" onClick={() => open({ kind: 'rule' })}>
          <Plus />
          Create alert
        </button>
      </Title>
      {!filings && s.prefs.mode === 'Beginner' && (
        <p className="note">
          <Tip term="GMP" /> measures informal pricing. <Tip term="Subscribed" /> measures demand. Both
          can change before listing.{' '}
          <Link className="mint" to="/learn">
            Learn the basics
          </Link>
        </p>
      )}
      {filings ? <FilingStats /> : <Numbers />}
      <div className="columns">
        <Tracker />
        <aside className="stack">
          {!filings && (
            <Panel
              className="trend"
              title="GMP trends"
              action={
                <Select
                  label="Chart period"
                  value={span}
                  onChange={set}
                  items={['24H', '3D', '7D', 'All']}
                />
              }
            >
              <Lines issues={chart} span={span} metric="GMP %" compact />
            </Panel>
          )}
          <Panel className="schedule" title="Upcoming events" action={<More to="/calendar" />}>
            <Events list={upcoming.slice(0, 3)} />
          </Panel>
          {filings && <OfferSizes />}
        </aside>
      </div>
      {!filings && (
        <div className="thirds">
          <Movers />
          <Panel title="Recent listings" action={<More to="/analytics" />}>
            {recent.slice(0, 4).map((i) => (
              <Link to={'/ipo/' + i.id} key={i.id} className="pick">
                <Logo i={i} />
                {i.name}
                <b className={gain(i)! < 0 ? 'negative' : 'mint'}>{pct(gain(i))}</b>
              </Link>
            ))}
          </Panel>
          <Panel title="Market sentiment">
            <div className="inset">
              {ipos[0]?.market ? (
                <>
                  <strong className="big">{num(ipos[0].market.sentiment)} / 100</strong>
                  <progress value={ipos[0].market.sentiment} max="100" />
                  <p>
                    {ipos[0].market.source} · {stamp(ipos[0].market.at)}
                  </p>
                </>
              ) : (
                <p>Market sentiment unavailable.</p>
              )}
              <h3>Recent alerts</h3>
              {s.history.slice(0, 3).map((e, n) => (
                <p key={n}>{e.message}</p>
              ))}
              {!s.history.length && <p>No alerts triggered yet.</p>}
              <More to="/alerts" label="Manage alerts" />
            </div>
          </Panel>
        </div>
      )}
    </>
  )
}
