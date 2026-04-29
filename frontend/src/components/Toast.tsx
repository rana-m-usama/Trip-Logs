import { useEffect } from 'react'

interface Props {
  message: string
  onClose: () => void
  duration?: number
}

export function Toast({ message, onClose, duration = 5000 }: Props) {
  useEffect(() => {
    const t = window.setTimeout(onClose, duration)
    return () => window.clearTimeout(t)
  }, [onClose, duration])

  return (
    <div className="fixed top-6 right-6 z-50 max-w-sm w-[calc(100%-3rem)] sm:w-auto animate-[slideIn_0.2s_ease-out]">
      <div className="bg-rose-600 text-white rounded-xl shadow-lg px-4 py-3 flex items-start gap-3">
        <span className="text-lg leading-none mt-0.5">⚠</span>
        <div className="flex-1 text-sm">{message}</div>
        <button
          onClick={onClose}
          className="text-white/70 hover:text-white text-lg leading-none flex-shrink-0"
          aria-label="Dismiss"
        >
          ×
        </button>
      </div>
      <style>{`
        @keyframes slideIn {
          from { opacity: 0; transform: translateX(12px); }
          to   { opacity: 1; transform: translateX(0); }
        }
      `}</style>
    </div>
  )
}
