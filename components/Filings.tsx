import {
  Building2,
  CalendarDays,
  CircleCheck,
  ExternalLink,
  Layers3,
  Plus,
  ArrowLeft,
} from 'lucide-react'
import { cr, dt, ist, min, num, phase, rs, stamp, type IPO } from '@/lib/model'
import { PremiumNotice, PremiumValue } from './Premium'
import { sourceQuotes } from '@/lib/filings'
import { Link, Logo, Panel, StarButton, Title, useApp } from './ui'

export function FilingStats() {
  const { ipos } = useApp()
  const count = (status: string) => ipos.filter((i) => phase(i) === status)
  const active = count('Open')
  const upcoming = count('Upcoming')
  const closed = count('Closed')
  const totals = [
    {
      title: 'Tracked IPOs',
      amount: ipos.length,
      color: 'blue',
      icon: Building2,
      caption: ipos.filter((i) => i.low && i.high).length + ' with price bands',
    },
    {
      title: 'Open IPOs',
      amount: active.length,
      color: 'mint',
      icon: Layers3,
      caption: active.filter((i) => i.close && ist(i.close) === ist()).length + ' closing today',
    },
    {
      title: 'Upcoming IPOs',
      amount: upcoming.length,
      color: 'violet',
      icon: CalendarDays,
      caption: upcoming.length ? 'Next opening · ' + dt(upcoming[0].open) : 'No openings scheduled',
    },
    {
      title: 'Closed IPOs',
      amount: closed.length,
      color: 'gold',
      icon: CircleCheck,
      caption: closed.filter((i) => i.close && ist(i.close) === ist()).length + ' closed today',
    },
  ]
  return (
    <div className="stats">
      {totals.map(({ title, amount, color, icon: I, caption }) => (
        <section
          key={title}
          className="panel stat filingstat"
          style={{ '--c': 'var(--' + color + ')' } as React.CSSProperties}
        >
          <div className="statlabel">
            <span>
              <I size={17} />
            </span>
            {title}
          </div>
          <strong>{amount}</strong>
          <small>{caption}</small>
          <span className="statdots" aria-hidden>
            {ipos.slice(0, 16).map((i, n) => (
              <i
                key={i.id}
                className={
                  n < Math.round((Math.min(16, ipos.length) * amount) / ipos.length) ? 'counted' : ''
                }
              />
            ))}
          </span>
        </section>
      ))}
    </div>
  )
}

export function OfferSizes() {
  const { ipos } = useApp()
  const sizes = ipos
    .filter((i) => i.size)
    .sort((a, b) => b.size! - a.size!)
    .slice(0, 5)
  if (!sizes.length) return null
  return (
    <Panel title="Largest offers" className="issuesizes">
      <div className="inset">
        {sizes.map((i) => (
          <Link key={i.id} to={'/ipo/' + i.id} className="sizebar">
            <span className="between">
              <span>{i.name}</span>
              <b>{cr(i.size)}</b>
            </span>
            <span className="bartrack">
              <span style={{ width: (100 * i.size!) / sizes[0].size! + '%' }} />
            </span>
          </Link>
        ))}
        <small>Maximum offer value where disclosed, across tracked issues.</small>
      </div>
    </Panel>
  )
}

export function OfferDetail({ i }: { i: IPO }) {
  const { open } = useApp()
  const values: Record<string, string | undefined> = {
    'Price band': i.low && i.high ? rs(i.low) + ' – ' + rs(i.high) : 'Unavailable',
    'Bid lot': i.lot ? num(i.lot) + ' shares' : undefined,
    'One lot at cap': i.lot && i.high ? rs(min(i)) : undefined,
    'Offer size': i.size ? cr(i.size) : undefined,
    'Shares offered': i.shares ? num(i.shares) : undefined,
    'Fresh issue': i.fresh != null ? cr(i.fresh) : undefined,
    'Offer for sale': i.ofs != null ? cr(i.ofs) : undefined,
    'Final issue price': i.final ? rs(i.final) : undefined,
    'P/E at cap': i.pe ? num(i.pe) + '×' : undefined,
    'Industry peer P/E': i.peer ? num(i.peer) + '×' : undefined,
    Registrar: i.registrar,
  }
  const date = (t?: string) => dt(t, { day: 'numeric', month: 'short', year: 'numeric' })
  return (
    <>
      <Link to="/ipos" className="back">
        <ArrowLeft size={15} /> All IPOs
      </Link>
      <Title
        title={
          <span className="row">
            <Logo i={i} />
            {i.name}
          </span>
        }
        sub={
          <>
            {i.category} · {i.exchange} · {i.sector}{' '}
            <span className={'badge ' + phase(i)}>{phase(i)}</span>
          </>
        }
      >
        <StarButton i={i} />
        <Link to={'/compare?ipo=' + i.id} className="btn">
          Compare
        </Link>
        <button className="primary" onClick={() => open({ kind: 'rule', ipo: i.id })}>
          <Plus />
          Create alert
        </button>
      </Title>
      <div className="columns">
        <div className="stack">
          <Panel title="Issue details">
            <p className="inset">{i.about}</p>
            <div className="values">
              {Object.entries(values)
                .filter(([, v]) => v)
                .map(([label, v]) => (
                  <div key={label}>
                    <span>{label}</span>
                    <b>{v}</b>
                  </div>
                ))}
            </div>
            <p>
              Offer amounts are maximums unless finalised. Subscription figures are unavailable for this
              snapshot.
            </p>
            {min(i) && (
              <div className="pad">
                <Link to={'/calculators?ipo=' + i.id} className="btn">
                  Calculate returns
                </Link>
              </div>
            )}
          </Panel>
        </div>
        <aside className="stack">
          <Panel title="Grey market premium (GMP)" className="premium-detail">
            <div className="inset">
              <PremiumValue i={i} />
            </div>
            <PremiumNotice available={sourceQuotes(i).length > 0} detail />
          </Panel>
          <Panel title="Bid window">
            <div className="values">
              <div>
                <span>Opens</span>
                <b>{date(i.open)}</b>
              </div>
              <div>
                <span>Closes</span>
                <b>{date(i.close)}</b>
              </div>
            </div>
            <p>
              Status uses 10 am to 5 pm IST on the opening and closing dates. Check your broker’s cutoff.
            </p>
          </Panel>
          <Panel title="Official documents">
            {i.docs.map((d) => (
              <a className="pick" href={d.url} key={d.url} target="_blank" rel="noopener noreferrer">
                <span>
                  {d.kind}
                  <small>{d.source}</small>
                </span>
                <b className="mint">
                  <ExternalLink size={15} />
                </b>
              </a>
            ))}
            <p>Checked {stamp(i.observed)}</p>
          </Panel>
        </aside>
      </div>
    </>
  )
}
