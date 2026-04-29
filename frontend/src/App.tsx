import { useEffect, useRef, useState } from 'react'
import axios from 'axios'
import { planTrip } from './lib/api'
import { useAuth } from './lib/auth'
import { saveTrip } from './lib/storage'
import { TripForm } from './components/TripForm'
import { RouteMap } from './components/RouteMap'
import { LogSheets } from './components/LogSheet'
import { Summary } from './components/Summary'
import { StopsList } from './components/StopsList'
import { AuthPage } from './components/AuthPage'
import { TravelHistoryTab } from './components/TravelHistoryTab'
import { Toast } from './components/Toast'
import type { PlanResponse, TripFormValues } from './types'

type Tab = 'map' | 'logs' | 'history'

function App() {
  const { user, logout } = useAuth()
  const [data, setData] = useState<PlanResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('map')
  const [historyKey, setHistoryKey] = useState(0)

  useEffect(() => {
    setData(null)
    setError(null)
    setTab('map')
  }, [user?.email])

  if (!user) return <AuthPage />

  async function handleSubmit(values: TripFormValues) {
    setLoading(true)
    setError(null)
    try {
      const result = await planTrip(values)
      setData(result)
      setTab('map')
      saveTrip(user!.email, result)
      setHistoryKey((k) => k + 1)
    } catch (e) {
      let msg = 'Something went wrong while planning the trip.'
      if (axios.isAxiosError(e)) {
        const raw = e.response?.data?.error ?? e.message
        msg = typeof raw === 'string' ? raw : JSON.stringify(raw)
      } else if (e instanceof Error) {
        msg = e.message
      }
      if (/routing service failed|400 Client Error/i.test(msg)) {
        msg = "Couldn't find a driving route between these locations. Make sure all points are reachable by road on the same continent."
      }
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  function loadSaved(saved: PlanResponse) {
    setData(saved)
    setTab('map')
    setError(null)
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {error && <Toast message={error} onClose={() => setError(null)} />}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10 shadow-sm">
        <div className="max-w-7xl mx-auto px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-600 flex items-center justify-center text-white text-lg font-bold shadow">
              ✺
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-brand-600 leading-tight">
                Trip Logs
              </h1>
              <p className="text-xs text-slate-500 leading-tight">HOS-compliant ELD planner</p>
            </div>
          </div>

          <UserMenu name={user.name} email={user.email} onLogout={logout} />
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-[360px_1fr] gap-6">
          <aside className="space-y-4">
            <TripForm onSubmit={handleSubmit} loading={loading} />
          </aside>

          <section className="min-w-0">
            <div className="space-y-5">
              <Tabs tab={tab} setTab={setTab} />

              {tab === 'history' ? (
                <TravelHistoryTab onLoad={loadSaved} refreshKey={historyKey} />
              ) : !data ? (
                <Empty />
              ) : tab === 'map' ? (
                <>
                  <Summary data={data} />
                  <StopsList data={data} />
                  <RouteMap data={data} />
                </>
              ) : (
                <>
                  <Summary data={data} />
                  <LogSheets data={data} />
                </>
              )}
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-slate-200 py-4 text-center text-xs text-slate-500">
        Routing &amp; tiles © OpenStreetMap contributors · Geocoding via Nominatim
      </footer>
    </div>
  )
}

function UserMenu({ name, email, onLogout }: { name: string; email: string; onLogout: () => void }) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  const initials = name
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 pl-1 pr-3 py-1 rounded-full bg-slate-100 hover:bg-slate-200 transition-colors"
      >
        <span className="w-7 h-7 rounded-full bg-brand-600 text-white text-xs font-bold flex items-center justify-center">
          {initials || '·'}
        </span>
        <span className="text-sm font-medium text-slate-700">{name}</span>
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-30">
          <div className="px-4 py-3 border-b border-slate-100">
            <p className="text-sm font-semibold text-slate-900 truncate">{name}</p>
            <p className="text-xs text-slate-500 truncate">{email}</p>
          </div>
          <button
            onClick={onLogout}
            className="w-full text-left px-4 py-2.5 text-sm text-slate-700 hover:bg-slate-50 transition-colors"
          >
            Log out
          </button>
        </div>
      )}
    </div>
  )
}

function Tabs({ tab, setTab }: { tab: Tab; setTab: (t: Tab) => void }) {
  const tabs: { id: Tab; label: string }[] = [
    { id: 'map', label: 'Route map' },
    { id: 'logs', label: 'Daily log sheets' },
    { id: 'history', label: 'Travel history' },
  ]
  return (
    <div className="inline-flex bg-slate-200/70 p-1 rounded-lg">
      {tabs.map((t) => (
        <button
          key={t.id}
          onClick={() => setTab(t.id)}
          className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
            tab === t.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

function Empty() {
  return (
    <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-16 text-center">
      <div className="w-12 h-12 mx-auto rounded-full bg-brand-50 flex items-center justify-center text-brand-600 text-xl mb-3">
        ➤
      </div>
      <h2 className="text-lg font-semibold text-slate-900">Plan a trip to get started</h2>
      <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
        Enter your current location, pickup, drop-off, and the hours you've used in
        the current 70-hr/8-day cycle. We'll route the trip, schedule mandatory
        rests, and draw the daily ELD logs.
      </p>
    </div>
  )
}

export default App
