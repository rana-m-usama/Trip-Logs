import type { DailyLog, PlanResponse, Status } from '../types'

const ROW_ORDER: Status[] = ['OFF', 'SB', 'D', 'ON']
const ROW_LABELS: Record<Status, string> = {
  OFF: 'Off Duty',
  SB: 'Sleeper Berth',
  D: 'Driving',
  ON: 'On Duty (Not Driving)',
}

const STATUS_COLORS: Record<Status, string> = {
  OFF: '#94a3b8',
  SB: '#818cf8',
  D: '#2563eb',
  ON: '#f59e0b',
}

interface Props {
  data: PlanResponse
}

export function LogSheets({ data }: Props) {
  if (data.daily_logs.length === 0) return null
  return (
    <div className="space-y-4">
      {data.daily_logs.map((day) => (
        <LogSheet key={day.date} day={day} />
      ))}
    </div>
  )
}

function LogSheet({ day }: { day: DailyLog }) {
  const W = 720
  const H = 200
  const LEFT = 90
  const RIGHT = 30
  const TOP = 30
  const BOTTOM = 30
  const gridW = W - LEFT - RIGHT
  const gridH = H - TOP - BOTTOM
  const rowH = gridH / 4

  const xOf = (hour: number) => LEFT + (hour / 24) * gridW
  const yOfRow = (status: Status) => TOP + ROW_ORDER.indexOf(status) * rowH + rowH / 2

  // Build polyline points across all entries
  const points: { x: number; y: number }[] = []
  for (const e of day.entries) {
    const y = yOfRow(e.status)
    points.push({ x: xOf(e.start_hour), y })
    points.push({ x: xOf(e.end_hour), y })
  }
  const pathD = points
    .map((p, i) => {
      if (i === 0) return `M ${p.x} ${p.y}`
      const prev = points[i - 1]
      if (prev.y !== p.y && prev.x === p.x) return `L ${p.x} ${p.y}`
      return `L ${p.x} ${p.y}`
    })
    .join(' ')

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5">
      <div className="flex items-baseline justify-between mb-3">
        <h3 className="font-semibold text-slate-900">{fmtDate(day.date)}</h3>
        <p className="text-xs text-slate-500">{day.total_miles.toFixed(0)} miles driven</p>
      </div>

      <div className="overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[720px]" style={{ minWidth: 600 }}>
          {/* row separators + labels */}
          {ROW_ORDER.map((s, i) => {
            const y = TOP + i * rowH
            return (
              <g key={s}>
                <line x1={LEFT} y1={y} x2={W - RIGHT} y2={y} stroke="#cbd5e1" strokeWidth={1} />
                <text x={LEFT - 8} y={y + rowH / 2 + 4} textAnchor="end" fontSize={10} fill="#475569">
                  {ROW_LABELS[s]}
                </text>
              </g>
            )
          })}
          <line x1={LEFT} y1={TOP + 4 * rowH} x2={W - RIGHT} y2={TOP + 4 * rowH} stroke="#cbd5e1" />

          {/* hour grid */}
          {Array.from({ length: 25 }).map((_, h) => {
            const x = xOf(h)
            const isMidnight = h === 0 || h === 24
            const isNoon = h === 12
            return (
              <g key={h}>
                <line
                  x1={x}
                  y1={TOP}
                  x2={x}
                  y2={TOP + 4 * rowH}
                  stroke={isMidnight ? '#475569' : isNoon ? '#94a3b8' : '#e2e8f0'}
                  strokeWidth={isMidnight ? 1.5 : 1}
                />
                {h % 2 === 0 && (
                  <text x={x} y={TOP - 6} textAnchor="middle" fontSize={9} fill="#64748b">
                    {h === 0 ? 'Mid' : h === 12 ? 'Noon' : h === 24 ? 'Mid' : h > 12 ? h - 12 : h}
                  </text>
                )}
              </g>
            )
          })}

          {/* status path */}
          <path d={pathD} stroke="#0f172a" strokeWidth={2.5} fill="none" strokeLinejoin="miter" />

          {/* colored hour spans per row */}
          {day.entries.map((e, i) => {
            const x1 = xOf(e.start_hour)
            const x2 = xOf(e.end_hour)
            const y = TOP + ROW_ORDER.indexOf(e.status) * rowH
            return (
              <rect
                key={i}
                x={x1}
                y={y + 1}
                width={Math.max(0, x2 - x1)}
                height={rowH - 2}
                fill={STATUS_COLORS[e.status]}
                opacity={0.18}
              />
            )
          })}

          {/* remarks */}
          {day.remarks.map((r, i) => {
            const x = xOf(r.hour)
            return (
              <g key={i}>
                <line x1={x} y1={TOP + 4 * rowH} x2={x} y2={TOP + 4 * rowH + 8} stroke="#0f172a" strokeWidth={1} />
                <text
                  x={x + 2}
                  y={TOP + 4 * rowH + 18}
                  fontSize={9}
                  fill="#0f172a"
                  transform={`rotate(20 ${x + 2} ${TOP + 4 * rowH + 18})`}
                >
                  {r.label.split(',')[0]}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 text-sm">
        <Total label="Off duty" value={day.totals.off_duty} color={STATUS_COLORS.OFF} />
        <Total label="Sleeper" value={day.totals.sleeper_berth} color={STATUS_COLORS.SB} />
        <Total label="Driving" value={day.totals.driving} color={STATUS_COLORS.D} />
        <Total label="On duty" value={day.totals.on_duty_not_driving} color={STATUS_COLORS.ON} />
      </div>
    </div>
  )
}

function Total({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-2.5 h-2.5 rounded-sm" style={{ background: color }} />
      <div>
        <p className="text-xs text-slate-400">{label}</p>
        <p className="font-semibold text-slate-800">{value.toFixed(1)} hrs</p>
      </div>
    </div>
  )
}

function fmtDate(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}
