import { last, stale, phase, type IPO, type State } from './model'

export const filingsOnly = (s: State) =>
  s.limited && s.ipos.every((i) => i.filingUrl && !i.s.length && !i.listing)

// A filing review date is never a quote timestamp. Suppress archived or unconfirmed observations.
export function currentGmp(i: IPO, now = Date.now()) {
  const q = last(i)
  if (!q || q.disputed || !q.source?.trim() || /^ipoalerts\.in\b/i.test(q.source)) return
  if (
    !Number.isSafeInteger(q.gmp) ||
    !Number.isFinite(Date.parse(q.at)) ||
    Date.parse(q.at) > now ||
    stale(q.at, now)
  )
    return
  return q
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
