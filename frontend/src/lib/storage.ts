import type { PlanResponse } from '../types'

export interface SavedTrip {
  id: string
  savedAt: string
  from: string
  pickup: string
  to: string
  data: PlanResponse
}

function storageKey(email: string) {
  return `tl_trips_${email}`
}

export function loadTrips(email: string): SavedTrip[] {
  try { return JSON.parse(localStorage.getItem(storageKey(email)) ?? '[]') } catch { return [] }
}

export function saveTrip(email: string, data: PlanResponse): SavedTrip {
  const trips = loadTrips(email)
  const trip: SavedTrip = {
    id: Date.now().toString(),
    savedAt: new Date().toISOString(),
    from: data.places.current.display_name,
    pickup: data.places.pickup.display_name,
    to: data.places.dropoff.display_name,
    data,
  }
  trips.unshift(trip)
  localStorage.setItem(storageKey(email), JSON.stringify(trips.slice(0, 20)))
  return trip
}

export function deleteTrip(email: string, id: string) {
  const trips = loadTrips(email).filter((t) => t.id !== id)
  localStorage.setItem(storageKey(email), JSON.stringify(trips))
}
