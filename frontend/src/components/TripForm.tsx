import { useState, type FormEvent } from 'react'
import type { TripFormValues } from '../types'
import { LocationAutocomplete } from './LocationAutocomplete'

interface Props {
  onSubmit: (values: TripFormValues) => void
  loading: boolean
}

const initial: TripFormValues = {
  current_location: '',
  pickup_location: '',
  dropoff_location: '',
  current_cycle_used_hours: 0,
}

const examples: TripFormValues[] = [
  {
    current_location: 'Richmond, VA',
    pickup_location: 'Baltimore, MD',
    dropoff_location: 'Newark, NJ',
    current_cycle_used_hours: 10,
  },
  {
    current_location: 'Los Angeles, CA',
    pickup_location: 'Dallas, TX',
    dropoff_location: 'New York, NY',
    current_cycle_used_hours: 0,
  },
  {
    current_location: 'Chicago, IL',
    pickup_location: 'Denver, CO',
    dropoff_location: 'Seattle, WA',
    current_cycle_used_hours: 20,
  },
]

export function TripForm({ onSubmit, loading }: Props) {
  const [values, setValues] = useState<TripFormValues>(initial)

  function update<K extends keyof TripFormValues>(key: K, value: TripFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }))
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    onSubmit(values)
  }

  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Plan a trip</h2>
        <p className="text-sm text-slate-500 mt-0.5">
          Enter locations as city + state (e.g. "Richmond, VA"). Routing uses OpenStreetMap.
        </p>
      </div>

      <LocationAutocomplete
        label="Current location"
        required
        value={values.current_location}
        onChange={(v) => update('current_location', v)}
        placeholder="Richmond, VA"
      />

      <LocationAutocomplete
        label="Pickup location"
        required
        value={values.pickup_location}
        onChange={(v) => update('pickup_location', v)}
        placeholder="Baltimore, MD"
      />

      <LocationAutocomplete
        label="Drop-off location"
        required
        value={values.dropoff_location}
        onChange={(v) => update('dropoff_location', v)}
        placeholder="Newark, NJ"
      />

      <div>
        <div className="flex items-baseline justify-between mb-1.5">
          <span className="text-sm font-medium text-slate-700">Current cycle used</span>
          <span className="text-sm font-semibold text-brand-600">
            {values.current_cycle_used_hours} <span className="text-slate-400 font-normal">/ 70 hrs</span>
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={70}
          step={0.25}
          value={values.current_cycle_used_hours}
          onChange={(e) => update('current_cycle_used_hours', Number(e.target.value))}
          className="w-full accent-brand-600 cursor-pointer"
        />
        <div className="flex justify-between text-xs text-slate-400 mt-1">
          <span>0</span>
          <span>35</span>
          <span>70</span>
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-brand-600 hover:bg-brand-700 disabled:bg-slate-400 text-white font-medium py-2.5 rounded-lg transition-colors"
      >
        {loading ? 'Planning trip…' : 'Plan trip'}
      </button>

      <div className="pt-2 border-t border-slate-100">
        <p className="text-xs uppercase tracking-wide text-slate-400 mb-2">Try an example</p>
        <div className="flex flex-wrap gap-2">
          {examples.map((ex) => (
            <button
              key={ex.current_location + ex.dropoff_location}
              type="button"
              onClick={() => setValues(ex)}
              className="text-xs px-2.5 py-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
            >
              {short(ex.current_location)} → {short(ex.pickup_location)} → {short(ex.dropoff_location)}
            </button>
          ))}
        </div>
      </div>
    </form>
  )
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700">
        {label}
        {hint && <span className="ml-2 text-xs text-slate-400 font-normal">{hint}</span>}
      </span>
      <div className="mt-1.5">{children}</div>
    </label>
  )
}

function short(loc: string) {
  return loc.split(',')[0]
}
