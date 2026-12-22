import { Info, ArrowUpRight } from 'lucide-react'
import { last, pct, premium, rs, stamp, type IPO } from '@/lib/model'
import { currentGmp } from '@/lib/filings'

const advisory =
  'https://www.sebi.gov.in/legal/advisory-guidance/dec-2026/advisory-on-publication-and-dissemination-of-information-relating-to-grey-market-premium_106308.html'

export function PremiumNotice({ available }: { available: boolean }) {
  return (
    <div className="premium-notice">
      <Info size={14} aria-hidden />
      <span>
        {available
          ? 'GMP is unofficial. A dash means no current quote.'
          : 'A dash means no current GMP quote is available from an authorised source.'}{' '}
        <a href={advisory} target="_blank" rel="noopener noreferrer">
          SEBI advisory <ArrowUpRight size={13} aria-hidden />
        </a>
      </span>
    </div>
  )
}

export function PremiumValue({ i, compact = false }: { i: IPO; compact?: boolean }) {
  const quote = currentGmp(i)
  if (!quote) {
    const status = last(i)?.disputed ? 'Disputed' : last(i) ? 'Outdated' : 'Unavailable'
    return (
      <span className="missing-quote" title={'GMP · ' + status} aria-label={'GMP ' + status}>
        {compact && !last(i) ? '—' : status}
      </span>
    )
  }
  const ratio = premium(i, quote.gmp)
  const credit = quote.source + ' · ' + stamp(quote.at)
  return (
    <span className="quoted" title={credit}>
      <b>{rs(quote.gmp)}</b>
      {ratio != null && (
        <small className={ratio < 0 ? 'negative' : ratio > 0 ? 'mint' : ''}>{pct(ratio)}</small>
      )}
      {!compact && <small>{credit}</small>}
    </span>
  )
}
