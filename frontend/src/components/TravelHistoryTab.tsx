import { useEffect, useState } from 'react'
import { loadTrips, deleteTrip, type SavedTrip } from '../lib/storage'
import { useAuth } from '../lib/auth'
import type { PlanResponse } from '../types'

interface Props {
  onLoad: (data: PlanResponse) => void
  refreshKey: number
}

export function TravelHistoryTab({ onLoad, refreshKey }: Props) {
  const { user } = useAuth()
  const [trips, setTrips] = useState<SavedTrip[]>(() => (user ? loadTrips(user.email) : []))

  useEffect(() => {
    if (user) setTrips(loadTrips(user.email))
  }, [refreshKey, user])

  function remove(id: string) {
    deleteTrip(user!.email, id)
    setTrips((prev) => prev.filter((t) => t.id !== id))
  }

  if (trips.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-16 text-center">
        <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 flex items-center justify-center text-slate-400 text-xl mb-3">
          🗺
        </div>
        <h2 className="text-lg font-semibold text-slate-900">No trips yet</h2>
        <p className="text-sm text-slate-500 mt-1">
          Plan a trip and it will appear here automatically.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {trips.map((t) => (
        <TripCard key={t.id} trip={t} onLoad={onLoad} onDelete={remove} />
      ))}
    </div>
  )
}

function TripCard({
  trip,
  onLoad,
  onDelete,
}: {
  trip: SavedTrip
  onLoad: (data: PlanResponse) => void
  onDelete: (id: string) => void
}) {
  const summary = trip.data.summary
  const miles = summary.total_distance_miles.toFixed(0)
  const drive = summary.total_driving_hours.toFixed(1)
  const stops = trip.data.stops.length

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-start gap-4 hover:border-brand-500 transition-colors">
      <div className="w-10 h-10 rounded-xl bg-brand-50 flex items-center justify-center text-brand-600 text-lg flex-shrink-0 mt-0.5">
        🚛
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 truncate">
              {short(trip.from)}
            </p>
            <p className="text-xs text-slate-500 truncate">
              via {short(trip.pickup)} → {short(trip.to)}
            </p>
          </div>
          <p className="text-xs text-slate-400 whitespace-nowrap flex-shrink-0">{fmtDate(trip.savedAt)}</p>
        </div>

        <div className="flex items-center gap-4 mt-2.5">
          <Stat label="Miles" value={miles} />
          <Stat label="Drive hrs" value={drive} />
          <Stat label="Stops" value={String(stops)} />
        </div>

        <div className="flex items-center gap-2 mt-3">
          <button
            onClick={() => onLoad(trip.data)}
            className="text-xs px-3 py-1.5 rounded-md bg-brand-600 hover:bg-brand-700 text-white font-medium transition-colors"
          >
            Load trip
          </button>
          <button
            onClick={() => onDelete(trip.id)}
            className="text-xs px-3 py-1.5 rounded-md bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-500 transition-colors"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-slate-400">{label}</p>
      <p className="text-sm font-semibold text-slate-800">{value}</p>
    </div>
  )
}

function short(loc: string) {
  return loc.split(',').slice(0, 2).join(',')
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}
