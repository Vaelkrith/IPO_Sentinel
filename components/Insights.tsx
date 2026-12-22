import React, { useState } from 'react'
import { currentGmp, filingsOnly, sourceQuotes } from '@/lib/filings'
import { PremiumNotice, PremiumValue } from './Premium'
import { OfferDetail } from './Filings'
import dynamic from 'next/dynamic'
import {
  ArrowLeft,
  Plus,
  ArrowRight,
  Calculator as Calc,
  ChevronRight,
  ExternalLink,
  BookOpen,
} from 'lucide-react'
import Decimal from 'decimal.js'
import {
  dt,
  stamp,
  stale,
  scores,
  names,
  formulas,
  last,
  bids,
  x,
  rs,
  min,
  pct,
  premium,
  gain,
  change,
  num,
  cr,
  phase,
  type IPO,
  metrics,
  ist,
} from '@/lib/model'
import { eligible, correlation, cohort, type Past } from '@/lib/history'
import { useApp, Link, Panel, Title, Select, Logo, StarButton, Gate, Tip, glossary, Empty } from './ui'
const Lines = dynamic(() => import('./Lines'), {
  ssr: false,
  loading: () => <div className="skeleton chart" />,
})
export function Values({ v }: { v: Record<string, React.ReactNode> }) {
  return (
    <div className="values">
      {Object.entries(v).map(([key, value]) => (
        <div key={key}>
          <span>{glossary[key] ? <Tip term={key} /> : key}</span>
          <b>{value ?? '—'}</b>
        </div>
      ))}
    </div>
  )
}
export function Cards({ data }: { data: Record<string, React.ReactNode> }) {
  return (
    <div className="four">
      {Object.entries(data).map(([k, v]) => (
        <div className="panel metric" key={k}>
          <small>{glossary[k] ? <Tip term={k} /> : k}</small>
          <strong>{v}</strong>
        </div>
      ))}
    </div>
  )
}
export function Pick({ id, set, none }: { id: string; set: (v: string) => void; none?: string }) {
  const { s } = useApp()
  return (
    <Select label="Company" value={id} onChange={set}>
      {none && <option value="">{none}</option>}
      {s.ipos.map((i) => (
        <option value={i.id} key={i.id}>
          {i.name}
        </option>
      ))}
    </Select>
  )
}
export function Numeric({
  label,
  v,
  set,
  step = '0.01',
  min = 0,
  max = 100000000,
}: {
  label: string
  v: number
  set: (v: number) => void
  step?: string
  min?: number
  max?: number
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        required
        step={step}
        value={Number.isNaN(v) ? '' : v}
        onChange={(e) => set(e.target.valueAsNumber)}
      />
    </label>
  )
}
function Research({ i }: { i: IPO }) {
  const { run, busy } = useApp()
  const [question, set] = useState('What are the main risks?'),
    [other, pick] = useState(''),
    [r, result] = useState<{
      facts: { text: string; interpretation: string; cite: string }[]
      missing: string[]
      ai: boolean
    }>()
  return (
    <Panel title="Research assistant">
      <div className="inset stack">
        <p>
          Retrieve cited facts and separate them from interpretations. Ask about GMP, valuation,
          financials or risks. Keep personal details out of questions.
        </p>
        <input aria-label="Research question" value={question} onChange={(e) => set(e.target.value)} />
        <div className="row">
          <Pick id={other} set={pick} none="Optional comparison" />
          <button
            disabled={busy}
            className="primary"
            onClick={async () => result(await run('research', { ipo: i.id, question, other }))}
          >
            Ask
          </button>
        </div>
        {r && (
          <>
            <small>
              {r.ai ? 'AI-ranked evidence' : 'Local evidence search'} · Missing information includes{' '}
              {r.missing.join(', ') || 'verified causes and future outcomes'}.
            </small>
            {r.facts.map((f, j) => (
              <div key={j}>
                <b>{f.text}</b>
                <p>Interpretation · {f.interpretation}</p>
                <small>{f.cite}</small>
              </div>
            ))}
          </>
        )}
      </div>
    </Panel>
  )
}
function Analysis({ i }: { i: IPO }) {
  const f = i.fin.at(-1),
    a = i.fin.at(-2),
    b = bids(i),
    d = change(i)
  return (
    <Panel title="In plain English">
      <div className="inset copy">
        <p>
          {i.about || 'Company description unavailable.'} {i.income || 'Revenue model unavailable.'}{' '}
          {i.purpose || 'Use of proceeds unavailable.'}
        </p>
        <h3>Business health</h3>
        <p>
          {f && a
            ? 'Sales ' +
              (f.revenue > a.revenue ? 'rose' : f.revenue === a.revenue ? 'held steady' : 'fell') +
              ' from ' +
              cr(a.revenue) +
              ' to ' +
              cr(f.revenue) +
              '. Profit moved from ' +
              cr(a.profit) +
              ' to ' +
              cr(f.profit) +
              '. Debt is ' +
              cr(f.debt) +
              '. ' +
              (f.debt > f.revenue * 0.5
                ? 'Debt exceeds half of annual sales. Check interest coverage.'
                : 'Compare interest costs with operating profit.')
            : 'We need two years of accounts to assess growth.'}
        </p>
        <p>
          {i.pe && i.peer
            ? 'Each rupee of earnings costs ₹' +
              num(i.pe) +
              ' at the offer versus ₹' +
              num(i.peer) +
              ' for peers. ' +
              (i.pe > i.peer ? 'This is a premium.' : 'This is at or below peers.')
            : 'Peer valuation is unavailable.'}
        </p>
        <h3>Demand</h3>
        <p>
          {b?.qib != null
            ? 'Institutional buyers requested ' +
              x(b.qib) +
              ' the shares reserved for them. ' +
              (b.qib >= 1
                ? 'The institutional portion is covered.'
                : 'Institutional bids have yet to cover the allocation.')
            : 'Institutional demand unavailable.'}{' '}
          {d == null
            ? 'There is no recent GMP comparison.'
            : 'The premium is ' +
              (Math.abs(d) < 0.5 ? 'roughly stable' : d > 0 ? 'rising' : 'falling') +
              ' (' +
              num(d) +
              ' percentage points over the last day of observations).'}
        </p>
        <h3 className="mint">Positive factors</h3>
        <p>{i.positives?.join(' ') || 'No verified positives supplied.'}</p>
        <h3 className="negative">Risks to consider</h3>
        <p>
          {i.risks?.join(' ') || 'Issuer-specific risks unavailable.'} Informal quotes can reverse, and
          the first traded price can be below the issue price.
        </p>
      </div>
    </Panel>
  )
}
export function Detail({ i }: { i: IPO }) {
  const { s, open } = useApp(),
    w = s.config.weights,
    r = scores(i, w),
    p = last(i),
    b = bids(i),
    begin = s.prefs.mode === 'Beginner',
    free = s.plan.id === 'Free'
  const [span, set] = useState('7D'),
    [metric, pick] = useState('GMP ₹')
  const sentiment = i.market
  if (filingsOnly(s)) return <OfferDetail i={i} />
  return (
    <>
      <Link to="/ipos" className="back">
        <ArrowLeft size={15} />
        All IPOs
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
            {i.category} · {i.exchange || 'Exchange pending'} · {i.sector || 'Unclassified'}{' '}
            <span className="badge">{phase(i)}</span>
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
      <Cards
        data={{
          'Price band': (i.low ? rs(i.low) + ' – ' : '') + rs(i.high),
          'Minimum investment': rs(min(i)),
          GMP: rs(p?.gmp) + ' · ' + pct(premium(i, p?.gmp)),
          Subscribed: x(b?.total),
        }}
      />
      <p className="note">
        {i.source} · {stamp(i.observed)} · GMP is unofficial. {p?.disputed ? 'Sources disagree. ' : ''}
        {stale(p?.at) ? 'Premium missing or stale. ' : ''}Scores describe indicators, never the
        probability of a profit.
      </p>
      <div className="columns">
        <div className="stack">
          {begin && <Analysis i={i} />}
          <Panel
            title="Historical trends"
            action={
              <div className="row">
                <Select
                  label="Metric"
                  value={metric}
                  onChange={pick}
                  items={
                    free
                      ? ['GMP ₹', 'GMP %']
                      : ['GMP ₹', 'GMP %', 'Demand', 'Estimated price', 'Momentum', 'Volatility']
                  }
                />
                <Select label="Range" value={span} onChange={set} items={['24H', '3D', '7D', 'All']} />
              </div>
            }
          >
            <Lines issues={[i]} metric={metric} span={span} />
            <div className="inset">
              <small>
                {metric === 'Demand' ? b?.source : p?.source} ·{' '}
                {stamp(metric === 'Demand' ? b?.at : p?.at)}{' '}
                {metric === 'Volatility'
                  ? ' · Range of eight observations'
                  : metric === 'Momentum'
                    ? ' · Change since preceding observation'
                    : ''}
              </small>
            </div>
          </Panel>
          {!begin && <Analysis i={i} />}
          <Gate>
            <Panel title="Opportunity and risk" action={<span className="badge">{r.label}</span>}>
              <div className="inset copy">
                <Values
                  v={{
                    'Listing opportunity': r.opportunity == null ? '—' : r.opportunity + ' / 100',
                    'Overall risk': r.risk,
                    'Data confidence': r.conf,
                  }}
                />
                {r.values.map((v, k) => (
                  <div className="score" key={k}>
                    <div className="between">
                      <b>
                        {names[k]} · {w[k]}% weight
                      </b>
                      <span>{v ?? 'Unavailable'}</span>
                    </div>
                    <progress value={v ?? 0} max="100" />
                    <small>{formulas[k]}</small>
                  </div>
                ))}
                <p>
                  Scores are capped at 0–100. Opportunity uses a weighted mean over available inputs.
                  Confidence starts with the fraction of seven inputs present, then subtracts 55 for
                  disputed GMP, 30 for stale active quotes and 25 for stale open demand. Confidence and
                  weight coverage must each reach 60. Risk equals 100 less 70% of opportunity and 30% of
                  confidence, plus up to 20 points of daily GMP spread. These initial weights have no
                  validated predictive accuracy.
                </p>
              </div>
            </Panel>
          </Gate>
          {s.config.research && <Research i={i} />}
        </div>
        <div className="stack">
          <Panel title="Issue details">
            <Values
              v={{
                'Lot size': i.lot ? i.lot + ' shares' : '—',
                'Issue size': cr(i.size),
                'Fresh issue': cr(i.fresh),
                OFS: cr(i.ofs),
                'P/E': i.pe,
                'Peer P/E': i.peer,
                Registrar: i.registrar,
                'Final issue price': rs(i.final),
                'Listing price': rs(i.listing?.price),
                'Listing gain': pct(gain(i)),
              }}
            />
            <div className="pad">
              <Link to={'/calculators?ipo=' + i.id} className="btn">
                <Calc />
                Calculate returns
              </Link>
            </div>
          </Panel>
          <Panel title="Key dates">
            <Values
              v={{
                Opens: stamp(i.open),
                Closes: stamp(i.close),
                Allotment: dt(i.allot),
                Refunds: dt(i.refund),
                Listing: dt(i.list),
              }}
            />
          </Panel>
          <Panel title="Subscription">
            <Values v={{ QIB: x(b?.qib), NII: x(b?.nii), Retail: x(b?.retail), Overall: x(b?.total) }} />
            <p>
              {b?.source} · {stamp(b?.at)}
            </p>
          </Panel>
          {i.fin.map((f) => (
            <Panel title={'FY ' + f.year} key={f.year}>
              <Values
                v={{
                  Revenue: cr(f.revenue),
                  Profit: cr(f.profit),
                  Debt: cr(f.debt),
                  EPS: rs(f.eps),
                  ROE: pct(f.roe, false),
                }}
              />
              <p>
                {f.source} · {stamp(f.at)}
              </p>
            </Panel>
          ))}
          <Panel title="Sources and documents">
            <div className="inset copy">
              {i.website && (
                <a className="mint" href={i.website} rel="noreferrer" target="_blank">
                  Company website ↗
                </a>
              )}
              {i.docs.map((d) => (
                <p key={d.url}>
                  <a className="mint" href={d.url} target="_blank" rel="noreferrer">
                    {d.kind} ↗
                  </a>{' '}
                  · {d.source} · {stamp(d.at)}
                </p>
              ))}
              {!i.docs.length && <p>No official documents attached.</p>}
              <p>
                Terms and analysis inputs · {i.source} · {stamp(i.observed)}
              </p>
              <p>
                GMP · {p?.source} · {stamp(p?.at)}
              </p>
              <p>
                Listing · {i.listing?.source} · {stamp(i.listing?.at)}
              </p>
              <p>
                Sentiment · {sentiment?.source} · {stamp(sentiment?.at)}
              </p>
              {i.source.startsWith('ipoalerts') && (
                <p>
                  Opening and closing times are assumed at 10 am and 5 pm IST. Confirm the cut-off with
                  your intermediary.
                </p>
              )}
            </div>
          </Panel>
        </div>
      </div>
    </>
  )
}
function selected(list: IPO[]) {
  return list.find((i) => i.id === new URLSearchParams(location.search).get('ipo')) || list[0]
}
export function Compare() {
  const { s } = useApp(),
    [ids, set] = useState([selected(s.ipos)?.id || '', s.ipos[1]?.id || '', ''])
  const arr = s.ipos.filter((i) => ids.includes(i.id))
  const filings = filingsOnly(s)
  return (
    <>
      <Title title="Compare IPOs" sub="Select up to three issues. All premiums are unofficial." />
      <Gate>
        <div className="thirds">
          {ids.map((v, k) => (
            <Pick
              key={k}
              id={v}
              none="Select IPO"
              set={(t) => set(ids.map((e, j) => (j === k ? t : e)))}
            />
          ))}
        </div>
        {filings && (
          <Panel>
            <PremiumNotice available={arr.some((i) => sourceQuotes(i).length > 0)} />
          </Panel>
        )}
        {!filings && (
          <Panel title="GMP by issue">
            <Lines issues={arr} metric="GMP %" span="All" />
          </Panel>
        )}
        <div className="thirds">
          {arr.map((i) => {
            const r = scores(i, s.config.weights)
            return (
              <Panel key={i.id} title={<Link to={'/ipo/' + i.id}>{i.name}</Link>}>
                <Values
                  v={
                    filings
                      ? {
                          Status: phase(i),
                          Opens: dt(i.open),
                          Closes: dt(i.close),
                          'Price band': i.low ? rs(i.low) + ' – ' + rs(i.high) : '—',
                          'Lot size': i.lot,
                          'One lot at cap': rs(min(i)),
                          'Issue size': cr(i.size),
                          Registrar: i.registrar,
                        }
                      : {
                          Amount: rs(min(i)),
                          GMP: pct(premium(i, last(i)?.gmp)),
                          QIB: x(bids(i)?.qib),
                          Subscribed: x(bids(i)?.total),
                          Opportunity: r.opportunity,
                          Risk: r.risk,
                          Confidence: r.conf,
                          'P/E': i.pe,
                        }
                  }
                />
                {filings && (
                  <div className="compare-quotes">
                    <h3>GMP by source</h3>
                    <PremiumValue i={i} />
                  </div>
                )}
                <p>
                  {filings ? i.source : r.label} · {stamp(i.observed)}
                </p>
              </Panel>
            )
          })}
        </div>
      </Gate>
    </>
  )
}
export function History() {
  const { s } = useApp(),
    [cut, set] = useState(20),
    [cost, charge] = useState(50),
    [odds, chance] = useState(25),
    [sector, narrow] = useState('All sectors')
  const listed = s.ipos.filter((i) => i.listing),
    all = listed.map(eligible).filter((t): t is Past => !!t)
  const past = all.filter((t) => sector === 'All sectors' || t.sector === sector),
    positive = past.filter((t) => t.gmp > 0)
  const sectors = [...new Set(all.map((t) => t.sector))]
  const sim = cohort(past, cut, Math.round(cost * 100), odds)
  return (
    <>
      <Title
        title="Historical analytics"
        sub="Final-day quotes available before the close compared with first exchange prices."
      >
        <Select label="Sector" value={sector} onChange={narrow} items={['All sectors', ...sectors]} />
      </Title>
      <Gate>
        <Cards
          data={{
            'Matched issues': past.length,
            'Missing inputs (all)': listed.length - all.length,
            'QIB correlation': num(correlation(past)),
            'Positive GMP, listed down':
              positive.filter((t) => t.actual < 0).length + ' / ' + positive.length,
          }}
        />
        <div className="two">
          <Panel title="Positive listing frequency">
            <div className="inset">
              {[20, 30, 50].map((t) => {
                const c = cohort(past, t, 0, 100)
                return (
                  <div key={t} className="score">
                    <div className="between">
                      GMP above {t}%
                      <b>
                        {c.positive} / {c.n}
                      </b>
                    </div>
                    <progress max={c.n || 1} value={c.positive} />
                  </div>
                )
              })}
              <p>
                GMP fell between the final application reading and the last pre-listing reading in{' '}
                {past.filter((t) => t.decline).length} of {past.filter((t) => t.decline != null).length}{' '}
                observable cases.
              </p>
            </div>
          </Panel>
          <Panel title="Average listing gain by sector">
            <div className="inset">
              {sectors.map((sec) => {
                const a = all.filter((t) => t.sector === sec),
                  v = a.reduce((s, t) => s + t.actual, 0) / a.length
                return (
                  <div className="sector" key={sec}>
                    {sec} ({a.length}) <b className={v >= 0 ? 'mint' : 'negative'}>{pct(v)}</b>
                    <progress value={Math.abs(v)} max="100" />
                  </div>
                )
              })}
            </div>
          </Panel>
        </div>
        <Panel title="Historical strategy">
          <div className="inset">
            <div className="thirds">
              <Numeric label="GMP above %" v={cut} set={set} />
              <Numeric label="Cost per allotment ₹" v={cost} set={charge} />
              <Numeric label="Assumed allotment %" max={100} v={odds} set={chance} />
            </div>
            <Cards
              data={{
                Matches: sim.n,
                'With known lot': sim.priced,
                'Capital applied': rs(sim.capital),
                'Modelled P/L': rs(sim.result),
              }}
            />
            <p>
              One lot at the upper band for each match, scaled by the assumed allotment rate after fixed
              costs. Capital is cumulative. Taxes and slippage are excluded. Missing or unlisted issues
              and small samples can distort results. Past performance does not predict returns.
            </p>
          </div>
        </Panel>
        <Panel title="Estimated versus actual">
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    'Company',
                    'Final GMP',
                    'Listing gain',
                    'Total bids',
                    'Peer bids¹',
                    'Observation',
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {past.map((t) => {
                  const peers = all.filter(
                    (p) => p.sector === t.sector && p.id !== t.id && p.total != null,
                  )
                  return (
                    <tr key={t.id}>
                      <td>
                        <Link to={'/ipo/' + t.id}>{s.ipos.find((i) => i.id === t.id)?.name}</Link>
                      </td>
                      <td>{pct(t.gmp)}</td>
                      <td>{pct(t.actual)}</td>
                      <td>{x(t.total)}</td>
                      <td>
                        {x(
                          peers.length
                            ? peers.reduce((a, b) => a + b.total!, 0) / peers.length
                            : undefined,
                        )}
                      </td>
                      <td>
                        {stamp(t.at)} · {t.source}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p>
            ¹ Average final demand in the same sector, excluding this company. These comparisons are
            descriptive and are excluded from the strategy.
          </p>
        </Panel>
      </Gate>
    </>
  )
}
function initialChange(i?: IPO) {
  if (!i || sourceQuotes(i).length === 0) return 0
  const quote = currentGmp(i)
  return quote ? quote.gmp / 100 : NaN
}
export function Calculator() {
  const { s } = useApp(),
    [id, pick] = useState(selected(s.ipos)?.id || '')
  const i = s.ipos.find((i) => i.id === id)
  const [v, set] = useState({
    price: (i?.high || 0) / 100,
    lot: i?.lot || 1,
    lots: 1,
    gmp: initialChange(i),
    fees: 0,
    tax: 0,
    cash: 100000,
    other: 0,
    delta: 15,
  })
  const inputs = {
    price: 'Offer price ₹',
    lot: 'Shares per lot',
    lots: 'Number of lots',
    gmp: 'Assumed price change per share ₹',
    fees: 'Total charges ₹',
    tax: 'Tax on profit %',
    cash: 'Portfolio value ₹',
    other: 'Other applications ₹',
    delta: 'Scenario spread (pp)',
  }
  const buy = Math.round(v.price * 100),
    qty = v.lot * v.lots,
    amount = buy * qty,
    fees = Math.round(v.fees * 100),
    base = buy + Math.round(v.gmp * 100)
  const valid =
    Number.isSafeInteger(base) &&
    Number.isSafeInteger(amount) &&
    amount > 0 &&
    Number.isInteger(qty) &&
    v.lots > 0 &&
    v.lot > 0 &&
    v.tax <= 100 &&
    v.tax >= 0 &&
    v.fees >= 0
  return (
    <>
      <Title
        title="Investment calculator"
        sub="Illustrative outcomes with full allotment. Adjust taxes and charges for your situation."
      >
        <Pick
          id={id}
          set={(key) => {
            pick(key)
            const t = s.ipos.find((i) => i.id === key)!
            set({
              ...v,
              price: (t.high || 0) / 100,
              lot: t.lot || 1,
              gmp: initialChange(t),
            })
          }}
        />
      </Title>
      <Panel title="Application assumptions">
        {i && sourceQuotes(i).length > 0 && !currentGmp(i) && (
          <p>GMP quotes differ. Enter your own assumed change per share to see scenarios.</p>
        )}
        <div className="inset">
          <div className="thirds">
            {(Object.keys(v) as (keyof typeof v)[]).map((k) => (
              <Numeric
                key={k}
                label={inputs[k]}
                min={k === 'gmp' ? -1000000 : 0}
                max={k === 'tax' ? 100 : 100000000}
                step={k.startsWith('lot') ? '1' : '0.01'}
                v={v[k]}
                set={(n) => set({ ...v, [k]: n })}
              />
            ))}
          </div>
        </div>
      </Panel>
      {valid ? (
        <>
          <Cards
            data={{
              'One lot': rs(v.lot * buy),
              'Capital blocked': rs(amount + Math.round(v.other * 100)),
              'Portfolio allocation': pct(v.cash ? amount / v.cash : undefined, false),
              'Break-even per share': rs(buy + Math.ceil(fees / qty)),
            }}
          />
          <Panel title="Listing scenarios">
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {['Scenario', 'Shares', 'Selling price', 'Gross P/L', 'Tax', 'Net P/L'].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {['Pessimistic', 'Moderate', 'Optimistic'].map((n, k) => {
                    const sell = Math.max(
                        0,
                        new Decimal(buy)
                          .mul(v.delta || 0)
                          .div(100)
                          .mul(k - 1)
                          .plus(base || 0)
                          .round()
                          .toNumber(),
                      ),
                      r = metrics({
                        amount,
                        buy,
                        fees,
                        tax: v.tax,
                        sold: qty,
                        sell,
                        mark: sell,
                        shares: qty,
                        lots: v.lots,
                        date: ist(),
                        status: 'Allotted',
                        ipo: id,
                      })
                    return (
                      <tr key={n}>
                        <td>{n}</td>
                        <td>{qty}</td>
                        <td>{rs(sell)}</td>
                        <td>{rs(r.realized + fees)}</td>
                        <td>{rs(r.liability)}</td>
                        <td className={r.net < 0 ? 'negative' : 'mint'}>{rs(r.net)}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <p>
              The middle scenario adds your assumed change to the offer price. The other two apply your
              spread. Without a current GMP quote, the starting assumption is no change. All scenarios
              are hypothetical.
            </p>
          </Panel>
        </>
      ) : (
        <Empty>Enter a positive offer, whole shares, an assumed price change and valid charges.</Empty>
      )}
    </>
  )
}
export function Learn() {
  return (
    <>
      <Title title="Learning centre" sub="A first-time investor’s guide to Indian IPOs." />
      <div className="two">
        <Panel title="From application to listing">
          <div className="inset copy">
            {Object.entries({
              'How to apply':
                'Read the red herring prospectus. Choose the investor category and bid in lots through your own bank or broker. Approve the mandate only in your trusted payment app. Funds remain blocked until allocation.',
              'How allotment works':
                'When valid applications exceed supply you may receive fewer shares or none. A high subscription multiple does not translate directly into your individual odds. Check the official registrar.',
              'Listing day':
                'The opening auction sets the first exchange price. It may differ from informal quotes. Check actual liquidity before assuming you could sell at that price.',
              'Tax and costs':
                'Selling listed equity can create capital gains. Rates depend on holding period, transaction date, securities transaction tax and your circumstances. Include brokerage and statutory charges. Confirm current rules with a tax professional.',
              'Risk and misconceptions':
                'Review debt, cash flow, competitors, use of proceeds and litigation. Avoid committing emergency funds. GMP and institutional bids are uncertain signals. Neither ensures a profit.',
            }).map(([title, body]) => (
              <div key={title}>
                <h3>{title}</h3>
                <p>{body}</p>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Glossary">
          <div className="inset">
            {Object.entries(glossary).map(([k, v]) => (
              <details key={k}>
                <summary>{k}</summary>
                <p>{v}</p>
              </details>
            ))}
          </div>
        </Panel>
      </div>
    </>
  )
}
export function Information() {
  const { path } = useApp()
  const pages: Record<string, string[]> = {
    '/privacy': [
      'Privacy policy',
      'We store your verified email, preferences, saved companies, alert records, portfolio entries and subscription references. These support your account and requested notifications. Never supply PAN, UPI credentials or brokerage passwords.',
      'Supabase hosts the database and authentication. Resend processes opted-in emails and Razorpay handles enabled checkout. When AI ranking is configured, questions and relevant evidence go to the model provider. Avoid entering personal information.',
      'Settings lets you pause email, export data or delete the account. Operational logs expire after 30 days and alert history after 90. Unlinked transaction records may remain for accounting. Backups expire under the hosting plan.',
    ],
    '/risk': [
      'Risk disclosure',
      'IPO applications can lose capital. Informal premiums may be manipulated or outdated. Allocations and sale prices are uncertain.',
      'Scores are unvalidated heuristics. Strategy results omit issues without suitable data and can suffer survivorship bias. Verify dates and terms in official filings. This service does not execute trades or assess your suitability.',
    ],
    '/terms': [
      'Terms of service',
      'Use the service for personal education. Do not redistribute market data, abuse accounts or automate extraction. Verify information independently before acting. Alerts can be delayed or missed.',
      'If paid plans are enabled, review the price and renewal period before confirming with Razorpay. Cancel via Pricing before the next renewal. Legal review and merchant policies are required before commercial launch.',
    ],
  }
  const page = pages[path]
  if (page)
    return (
      <Panel title={page[0]}>
        <div className="inset copy">
          {page.slice(1).map((t) => (
            <p key={t}>{t}</p>
          ))}
        </div>
      </Panel>
    )
  return (
    <section className="hero panel">
      <span className="mint">IPO Sentinel</span>
      <h1>Understand an IPO before you apply.</h1>
      <p>
        Track Indian public issues, explore institutional demand and set email alerts around the numbers
        that matter to you.
      </p>
      <div className="actions">
        <Link className="primary" to="/">
          Explore dashboard <ArrowRight />
        </Link>
        <Link to="/learn" className="btn">
          Learn the basics
        </Link>
      </div>
    </section>
  )
}
