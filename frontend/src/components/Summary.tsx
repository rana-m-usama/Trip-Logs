import type { PlanResponse } from '../types'

interface Props {
  data: PlanResponse
}

export function Summary({ data }: Props) {
  const s = data.summary
  const stats = [
    { label: 'Total distance', value: `${s.total_distance_miles.toFixed(0)} mi` },
    { label: 'Driving time', value: `${s.total_driving_hours.toFixed(1)} hrs` },
    { label: 'On duty', value: `${s.total_on_duty_hours.toFixed(1)} hrs` },
    { label: 'Days', value: String(s.days) },
    { label: 'Fuel stops', value: String(s.fuel_stops) },
    { label: 'Rest breaks', value: String(s.rest_breaks) },
  ]
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5">
      <div className="flex items-center gap-2 text-sm mb-4 flex-wrap">
        <RouteCity color="#16a34a" name={short(data.places.current.display_name)} />
        <Arrow />
        <RouteCity color="#2563eb" name={short(data.places.pickup.display_name)} />
        <Arrow />
        <RouteCity color="#dc2626" name={short(data.places.dropoff.display_name)} />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-4 border-t border-slate-100">
        {stats.map((st) => (
          <div key={st.label}>
            <p className="text-xs text-slate-400 uppercase tracking-wide">{st.label}</p>
            <p className="text-xl font-semibold text-slate-900 mt-0.5">{st.value}</p>
          </div>
        ))}
      </div>
      <div className="mt-4 pt-4 border-t border-slate-100 text-xs text-slate-500">
        Cycle hours used: {s.cycle_used_at_start.toFixed(1)} → {s.cycle_used_at_end.toFixed(1)} of 70
      </div>
    </div>
  )
}

function RouteCity({ color, name }: { color: string; name: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 max-w-[200px]">
      <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: color }} />
      <span className="font-medium text-slate-800 truncate" title={name}>{name}</span>
    </span>
  )
}

function Arrow() {
  return <span className="text-slate-300">→</span>
}

function short(name: string): string {
  if (!name) return ''
  return name.split(',')[0].trim()
}
