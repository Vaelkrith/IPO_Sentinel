import { stale, phase, type Gmp, type IPO, type State } from './model'

export const filingsOnly = (s: State) =>
  s.limited && s.ipos.every((i) => i.filingUrl && !i.s.length && !i.listing)

export const sourceId = (name: string) =>
  name.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ')
export const retiredSource = (name: string) =>
  /^(?:www\.)?(?:ipoalerts(?:\.in)?|ipo ?guru(?:\.in)?|ipo ?ji(?:\.com)?)\b/i.test(name)

// Compare each publisher's latest observation. Reject ambiguous corrections instead
// of falling back to a superseded quote or counting the same publisher twice.
export function sourceQuotes(i: IPO, now = Date.now()) {
  if (i.listed || i.listing) return []
  const latest = new Map<string, Gmp>()
  for (const q of i.displayQuotes ? [...i.g, ...i.displayQuotes] : i.g) {
    const key = sourceId(q.source ?? '')
    const at = Date.parse(q.at)
    if (!key || retiredSource(key) || !Number.isFinite(at) || at > now || stale(q.at, now)) continue
    const prev = latest.get(key)
    if (!prev || Date.parse(prev.at) < at) latest.set(key, q)
    else if (Date.parse(prev.at) === at && (prev.gmp !== q.gmp || q.disputed))
      latest.set(key, { ...prev, disputed: true })
  }
  return [...latest.values()]
    .filter((q) => !q.disputed && Number.isSafeInteger(q.gmp))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || a.source.localeCompare(b.source))
    .slice(0, 3)
}

// A calculator must not silently pick one publisher when quotes differ.
export function currentGmp(i: IPO, now = Date.now()) {
  const quotes = sourceQuotes(i, now)
  return quotes.every((q) => q.gmp === quotes[0].gmp) ? quotes[0] : undefined
}

export function publicIssue(i: IPO): IPO {
  if (i.source !== 'Approved public summary' || !i.filingUrl) return i
  const source = 'Issuer filing on SEBI'
  const docs = [{ kind: 'Red herring prospectus', url: i.filingUrl, source, at: i.observed }]
  if (i.noticeUrl)
    docs.push({
      kind: i.final ? 'Final prospectus' : 'Price band notice',
      url: i.noticeUrl,
      source: i.final ? source : 'Issuer',
      at: i.observed,
    })
  return {
    ...i,
    source,
    docs: [...docs, ...i.docs.filter((d) => !docs.some((ref) => ref.url === d.url))],
  }
}

const rank = { Open: 0, Upcoming: 1, Closed: 2, Listed: 3 }
export function offerOrder(a: IPO, b: IPO, now = Date.now()) {
  const l = phase(a, now),
    r = phase(b, now)
  if (l !== r) return rank[l] - rank[r]
  const date = (i: IPO) => {
    const t = l === 'Upcoming' ? i.open : l === 'Listed' ? i.listing?.at || i.list : i.close
    return t ? Date.parse(t) * (rank[l] > 1 ? -1 : 1) : Infinity
  }
  return date(a) - date(b) || a.name.localeCompare(b.name)
}
