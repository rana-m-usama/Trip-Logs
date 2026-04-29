import { useEffect, useRef, useState } from 'react'
import { api } from '../lib/api'

interface Suggestion {
  label: string
  lat: number
  lon: number
}

interface Props {
  label: string
  value: string
  onChange: (v: string) => void
  required?: boolean
  placeholder?: string
}

export function LocationAutocomplete({ label, value, onChange, required, placeholder }: Props) {
  const [results, setResults] = useState<Suggestion[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(0)
  const wrapRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const reqIdRef = useRef(0)

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  useEffect(() => {
    if (!value.trim()) {
      setResults([])
      setOpen(false)
    }
  }, [value])

  async function fetchSuggestions() {
    const q = value.trim()
    if (q.length < 2) return
    const myReq = ++reqIdRef.current
    setLoading(true)
    try {
      const { data } = await api.get<{ results: Suggestion[] }>('/geocode/suggest/', {
        params: { q },
      })
      if (reqIdRef.current === myReq) {
        setResults(data.results)
        setOpen(data.results.length > 0)
        setActive(0)
      }
    } catch {
      // ignore
    } finally {
      if (reqIdRef.current === myReq) setLoading(false)
    }
  }

  function pick(s: Suggestion) {
    onChange(s.label)
    setOpen(false)
    setResults([])
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      setOpen(false)
      return
    }
    if (e.key === 'Enter') {
      e.preventDefault()
      if (open && results.length > 0) {
        pick(results[active])
      } else {
        fetchSuggestions()
      }
      return
    }
    if (!open || results.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => (a + 1) % results.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => (a - 1 + results.length) % results.length)
    }
  }

  return (
    <div ref={wrapRef} className="relative">
      <label className="block">
        <span className="text-sm font-medium text-slate-700">
          {label}
          {required && <span className="text-rose-500 ml-0.5">*</span>}
        </span>
        <div className="mt-1.5 relative">
          <input
            ref={inputRef}
            required={required}
            type="text"
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
            onFocus={() => {
              if (results.length > 0) setOpen(true)
            }}
            onKeyDown={onKeyDown}
            autoComplete="off"
            className="input pr-9"
          />
          {loading && (
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs">
              …
            </span>
          )}
        </div>
      </label>

      {open && results.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-20 mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg max-h-64 overflow-auto"
        >
          {results.map((r, i) => (
            <li
              key={`${r.lat},${r.lon}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault()
                pick(r)
              }}
              onMouseEnter={() => setActive(i)}
              className={`px-3 py-2 text-sm cursor-pointer flex items-start gap-2 ${
                i === active ? 'bg-brand-50 text-brand-700' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className="text-slate-400 mt-0.5">📍</span>
              <span className="flex-1 leading-snug">{r.label}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
