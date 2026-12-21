import { useState } from 'react'
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { type IPO, premium, day, dt, num, ist } from '@/lib/model'
import { Empty } from './ui'
const colors = ['var(--mint)', 'var(--violet)', 'var(--blue)', 'var(--gold)']
export default function Lines({
  issues,
  span,
  metric,
  compact = false,
}: {
  issues: IPO[]
  span: string
  metric: string
  compact?: boolean
}) {
  const [hidden, set] = useState<number[]>([])
  const demand = metric === 'Demand'
  const lines = demand ? ['Total', 'QIB', 'NII', 'Retail'] : issues.map((i) => i.name)
  const series = new Map<number, Record<string, number>>()
  const cutoff = span === 'All' ? Infinity : day * (span === '24H' ? 1 : parseInt(span))
  const ends = issues
    .map((i) => Date.parse((demand ? i.s : i.g).at(-1)?.at || ''))
    .filter(Number.isFinite)
  const end = Math.max(...ends)
  function emit(t: number, k: number, n?: number) {
    if (n == null || t < end - cutoff) return
    if (!series.has(t)) series.set(t, { t })
    series.get(t)![k] = Number(n.toFixed(2))
  }
  issues.forEach((i, k) => {
    if (demand)
      i.s.forEach((p) =>
        [p.total, p.qib, p.nii, p.retail].forEach((v, j) => emit(Date.parse(p.at), j, v)),
      )
    else
      i.g.forEach((p, j) => {
        const prev = i.g[j - 1]?.gmp,
          window = i.g.slice(Math.max(0, j - 7), j + 1).map((p) => p.gmp)
        emit(
          Date.parse(p.at),
          k,
          metric === 'GMP %'
            ? premium(i, p.gmp)
            : metric === 'Estimated price'
              ? i.high
                ? (i.high + p.gmp) / 100
                : undefined
              : metric === 'Momentum'
                ? prev != null
                  ? premium(i, p.gmp - prev)
                  : undefined
                : metric === 'Volatility'
                  ? premium(i, Math.max(...window) - Math.min(...window))
                  : p.gmp / 100,
        )
      })
  })
  const data = Array.from(series.values()).sort((a, b) => a.t - b.t)
  const ticks = Array.from(
    { length: compact ? 5 : 6 },
    (_, k) => data[Math.round((k * (data.length - 1)) / (compact ? 4 : 5))]?.t,
  )
  const unit = demand
    ? '×'
    : metric === 'GMP %'
      ? '%'
      : metric === 'Volatility' || metric === 'Momentum'
        ? ' pp'
        : ''
  if (!data.length) return <Empty>Historical readings unavailable.</Empty>
  return (
    <>
      <div className={compact ? 'chart compactchart' : 'chart'}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <LineChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--grid)" strokeDasharray="3 4" />
            <XAxis
              tick={{ fill: 'var(--sub)' }}
              dataKey="t"
              type="number"
              scale="time"
              domain={['dataMin', 'dataMax']}
              axisLine={false}
              tickLine={false}
              tickMargin={9}
              ticks={Array.from(new Set(ticks))}
              tickFormatter={(v) =>
                dt(
                  v,
                  span === '24H'
                    ? { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
                    : { day: 'numeric', month: 'short' },
                )
              }
            />
            <YAxis
              tick={{ fill: 'var(--sub)' }}
              axisLine={false}
              tickLine={false}
              width={compact ? 43 : 65}
              tickFormatter={(v) => (!unit ? '₹' : '') + num(v, 1) + unit}
            />
            <Tooltip
              cursor={{ stroke: 'var(--line)' }}
              contentStyle={{
                background: 'var(--panel)',
                border: '1px solid var(--line)',
                borderRadius: 10,
              }}
              labelFormatter={(v) =>
                dt(Number(v), { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
              }
              formatter={(v) => String(v) + unit}
            />
            {lines.map((name, k) => (
              <Line
                key={k}
                type="linear"
                stroke={colors[k]}
                strokeWidth={2.2}
                name={name}
                dataKey={String(k)}
                hide={hidden.includes(k)}
                dot={data.length === 1}
                isAnimationActive={false}
                connectNulls
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="legend">
        {lines.map((v, k) => (
          <button
            key={v}
            aria-pressed={!hidden.includes(k)}
            onClick={() => set(hidden.includes(k) ? hidden.filter((t) => t !== k) : [...hidden, k])}
          >
            <b style={{ background: colors[k] }} />
            {compact ? v.split(' ')[0] : v}
          </button>
        ))}
      </div>
    </>
  )
}
