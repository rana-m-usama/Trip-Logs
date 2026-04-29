import { useEffect } from 'react'
import { MapContainer, TileLayer, Polyline, Marker, Popup, useMap } from 'react-leaflet'
import L, { type LatLngExpression, type LatLngBoundsExpression } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { PlanResponse, StopKind } from '../types'

delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
})

const KIND_COLORS: Record<StopKind | 'start', string> = {
  start: '#16a34a',
  pickup: '#2563eb',
  dropoff: '#dc2626',
  fuel: '#f59e0b',
  rest: '#8b5cf6',
  break: '#0891b2',
  restart: '#475569',
}

const KIND_LABELS: Record<StopKind | 'start', string> = {
  start: 'S',
  pickup: 'P',
  dropoff: 'D',
  fuel: 'F',
  rest: 'R',
  break: 'B',
  restart: '34',
}

function stopIcon(kind: StopKind | 'start') {
  return L.divIcon({
    className: 'custom-stop-icon',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div style="
      width: 28px; height: 28px;
      background: ${KIND_COLORS[kind]};
      color: white;
      border: 2px solid white;
      border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      font-weight: 700; font-size: 12px;
      box-shadow: 0 2px 6px rgba(0,0,0,0.3);
    ">${KIND_LABELS[kind]}</div>`,
  })
}

function FitBounds({ bounds }: { bounds: LatLngBoundsExpression }) {
  const map = useMap()
  useEffect(() => {
    map.fitBounds(bounds, { padding: [40, 40] })
  }, [map, bounds])
  return null
}

interface Props {
  data: PlanResponse
}

export function RouteMap({ data }: Props) {
  const path = data.route.coordinates as LatLngExpression[]
  if (path.length === 0) return null

  const lats = path.map((p) => (p as [number, number])[0])
  const lons = path.map((p) => (p as [number, number])[1])
  const bounds: LatLngBoundsExpression = [
    [Math.min(...lats), Math.min(...lons)],
    [Math.max(...lats), Math.max(...lons)],
  ]

  const start = data.places.current

  return (
    <div className="h-[500px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
      <MapContainer center={path[0]} zoom={5} scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
          url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
          subdomains={['a', 'b', 'c', 'd']}
          maxZoom={19}
        />
        <FitBounds bounds={bounds} />

        <Polyline positions={path} pathOptions={{ color: '#2563eb', weight: 4, opacity: 0.85 }} />

        <Marker position={[start.lat, start.lon]} icon={stopIcon('start')}>
          <Popup>
            <div className="text-sm">
              <div className="font-semibold mb-1">Start</div>
              <div className="text-slate-600">{start.display_name}</div>
            </div>
          </Popup>
        </Marker>

        {data.stops.map((stop, i) => (
          <Marker key={i} position={[stop.lat, stop.lon]} icon={stopIcon(stop.kind)}>
            <Popup>
              <div className="text-sm">
                <div className="font-semibold mb-1">{labelFor(stop.kind)}</div>
                <div className="text-slate-600">{stop.label}</div>
                <div className="text-slate-500 text-xs mt-1">
                  {fmt(stop.start)}
                  {stop.start !== stop.end && <> → {fmt(stop.end)}</>}
                </div>
                {stop.location && <div className="text-slate-500 text-xs">{stop.location}</div>}
              </div>
            </Popup>
          </Marker>
        ))}
      </MapContainer>
    </div>
  )
}

function labelFor(kind: StopKind) {
  return ({
    pickup: 'Pickup',
    dropoff: 'Drop-off',
    fuel: 'Fuel stop',
    rest: '10-hour rest',
    break: '30-minute break',
    restart: '34-hour restart',
  } as const)[kind]
}

function fmt(iso: string) {
  return new Date(iso).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}
