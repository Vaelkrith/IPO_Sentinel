import { Info, ArrowUpRight, ChevronDown } from 'lucide-react'
import { last, pct, premium, rs, stamp, type IPO } from '@/lib/model'
import { sourceQuotes } from '@/lib/filings'
import { Link, useApp } from './ui'

const advisory =
  'https://www.sebi.gov.in/legal/advisory-guidance/dec-2026/advisory-on-publication-and-dissemination-of-information-relating-to-grey-market-premium_106308.html'

// Dated checks of publishers' statements. These are not connected quote feeds.
const reviewed = [
  ['IPO Guru', 'Stopped publishing GMP', 'https://www.ipoguru.in/llms.txt'],
  ['ipoalerts', 'Archived quotes only', 'https://ipoalerts.in/pricing'],
  ['IPO Ji', 'Does not publish GMP', 'https://www.ipoji.com/ipo-gmp'],
]

export function PremiumNotice({ available, detail = false }: { available: boolean; detail?: boolean }) {
  const { s } = useApp()
  return (
    <div className="premium-info">
      <div className="premium-notice">
        <Info size={14} aria-hidden />
        <span>
          {!available && <strong>No current GMP quotes. </strong>}
          GMP is unofficial. IPO Sentinel does not verify these figures. Quotes may differ by source and
          time and do not predict listing returns.{' '}
          <a href={advisory} target="_blank" rel="noopener noreferrer">
            SEBI advisory <ArrowUpRight size={13} aria-hidden />
          </a>
        </span>
      </div>
      <details className="source-checks" open={detail && !available}>
        <summary>
          GMP sources <ChevronDown size={14} aria-hidden />
        </summary>
        {s.quoteConfigError && (
          <p>Quote feeds could not be loaded. The filing data is still available.</p>
        )}
        {s.quoteSources?.map((x) => (
          <div className="feed-check" key={x.name}>
            <strong>{x.name}</strong>
            <span>
              {x.ok ? 'Feed reached' : 'Feed unavailable'} · {stamp(x.checkedAt)}
            </span>
          </div>
        ))}
        <p>Publisher notices checked 22 Dec 2026</p>
        {reviewed.map(([name, status, url]) => (
          <a className="feed-check" key={name} href={url} target="_blank" rel="noopener noreferrer">
            <strong>
              {name} <ArrowUpRight size={12} aria-hidden />
            </strong>
            <span>{status}</span>
          </a>
        ))}
        <p>
          A dash means no current quote. Each provider’s latest valid quote is shown for up to 60
          minutes.
        </p>
      </details>
    </div>
  )
}

export function PremiumValue({ i, compact = false }: { i: IPO; compact?: boolean }) {
  const quotes = sourceQuotes(i)
  if (!quotes.length) {
    const status = last(i)?.disputed ? 'Disputed' : last(i) ? 'Outdated' : 'Unavailable'
    return (
      <span className="missing-quote" title={'GMP · ' + status} aria-label={'GMP ' + status}>
        {compact && !last(i) ? '—' : status}
      </span>
    )
  }
  const prices = quotes.map((q) => q.gmp)
  const difference = Math.max(...prices) - Math.min(...prices)
  if (compact) {
    const credit = quotes.map((q) => q.source + ' · ' + rs(q.gmp) + ' · ' + stamp(q.at)).join('\n')
    return (
      <Link
        to={'/ipo/' + i.id}
        className="quoted"
        title={credit}
        aria-label={'View GMP sources for ' + i.name + ' · ' + credit}
      >
        {quotes.map((q) => (
          <b key={q.source}>{rs(q.gmp)}</b>
        ))}
        <small>{quotes.length === 1 ? '1 source' : quotes.length + ' sources'} ↗</small>
      </Link>
    )
  }
  return (
    <span className="quote-list">
      {quotes.map((q) => {
        const ratio = premium(i, q.gmp)
        return (
          <span className="quote-line" key={q.source}>
            <span>
              <strong>{q.source}</strong>
              <small>{stamp(q.at)}</small>
            </span>
            <span>
              <b>{rs(q.gmp)}</b>
              {ratio != null && (
                <small className={ratio < 0 ? 'negative' : ratio > 0 ? 'mint' : ''}>{pct(ratio)}</small>
              )}
            </span>
          </span>
        )
      })}
      {difference > 0 && (
        <small className="quote-difference">Quotes differ by {rs(difference)} per share.</small>
      )}
    </span>
  )
}
