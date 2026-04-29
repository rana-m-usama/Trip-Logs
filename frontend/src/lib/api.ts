import axios from 'axios'
import type { PlanResponse, TripFormValues } from '../types'

const baseURL = import.meta.env.VITE_API_BASE || ''

export const api = axios.create({
  baseURL: baseURL + '/api',
  headers: { 'Content-Type': 'application/json' },
  timeout: 60000,
})

export async function planTrip(values: TripFormValues): Promise<PlanResponse> {
  const { data } = await api.post<PlanResponse>('/plan-trip/', values)
  return data
}
