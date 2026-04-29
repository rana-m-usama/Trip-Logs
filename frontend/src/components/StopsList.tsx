import type { PlanResponse, StopKind } from '../types'

const KIND_INFO: Record<StopKind | 'start', { letter: string; bg: string; label: string }> = {
  start:   { letter: 'S',  bg: '#16a34a', label: 'Start' },
  pickup:  { letter: 'P',  bg: '#2563eb', label: 'Pickup' },
  dropoff: { letter: 'D',  bg: '#dc2626', label: 'Drop-off' },
  fuel:    { letter: 'F',  bg: '#f59e0b', label: 'Fuel' },
  rest:    { letter: 'R',  bg: '#8b5cf6', label: 'Rest' },
  break:   { letter: 'B',  bg: '#0891b2', label: 'Break' },
  restart: { letter: '34', bg: '#475569', label: 'Restart' },
}

interface Props {
  data: PlanResponse
}

export function StopsList({ data }: Props) {
  const startTime = data.segments[0]?.start
  const rows = [
    { kind: 'start' as const, time: startTime, miles: 0 },
    ...data.stops.map((s) => ({ kind: s.kind, time: s.start, miles: s.miles_from_start })),
  ]

  return (
    <div className="bg-white rounded-2xl border border-slate-200 px-4 py-4 overflow-x-auto">
      <ol className="flex items-start gap-0 min-w-max">
        {rows.map((r, i) => {
          const info = KIND_INFO[r.kind]
          const isLast = i === rows.length - 1
          return (
            <li key={i} className="flex items-start">
              <div className="flex flex-col items-center min-w-[88px] px-1">
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[11px] font-bold"
                  style={{ background: info.bg }}
                >
                  {info.letter}
                </span>
                <span className="text-xs font-semibold text-slate-800 mt-1.5">{info.label}</span>
                <span className="text-[11px] text-slate-500 mt-0.5 whitespace-nowrap">
                  {r.time && fmt(r.time)}
                </span>
                <span className="text-[11px] text-slate-400 tabular-nums">{r.miles.toFixed(0)} mi</span>
              </div>
              {!isLast && (
                <span className="h-0.5 w-6 bg-slate-200 mt-[14px] flex-shrink-0" />
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function fmt(iso: string) {
  return new Date(iso).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}
