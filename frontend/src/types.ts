export type Status = 'OFF' | 'SB' | 'D' | 'ON'

export type StopKind = 'pickup' | 'dropoff' | 'fuel' | 'rest' | 'break' | 'restart'

export interface Place {
  query: string
  lat: number
  lon: number
  display_name: string
}

export interface RouteData {
  coordinates: [number, number][]
  distance_miles: number
  duration_hours: number
  leg_distances_miles: number[]
}

export interface Summary {
  total_distance_miles: number
  total_driving_hours: number
  total_on_duty_hours: number
  total_off_duty_hours: number
  fuel_stops: number
  rest_breaks: number
  days: number
  cycle_used_at_start: number
  cycle_used_at_end: number
}

export interface Stop {
  kind: StopKind
  label: string
  start: string
  end: string
  duration_hours: number
  miles_from_start: number
  location: string | null
  lat: number
  lon: number
}

export interface Segment {
  start: string
  end: string
  status: Status
  note: string
  miles: number
  miles_from_start: number
  location: string | null
  hours: number
}

export interface DailyLogEntry {
  status: Status
  start_hour: number
  end_hour: number
  note: string
}

export interface DailyLog {
  date: string
  entries: DailyLogEntry[]
  totals: {
    off_duty: number
    sleeper_berth: number
    driving: number
    on_duty_not_driving: number
  }
  total_miles: number
  remarks: { hour: number; label: string }[]
}

export interface PlanResponse {
  places: {
    current: Place
    pickup: Place
    dropoff: Place
  }
  route: RouteData
  summary: Summary
  stops: Stop[]
  segments: Segment[]
  daily_logs: DailyLog[]
}

export interface TripFormValues {
  current_location: string
  pickup_location: string
  dropoff_location: string
  current_cycle_used_hours: number
}
