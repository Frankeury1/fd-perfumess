import { useRef, useState } from 'react'

export function useToast() {
  const [toast, setToast] = useState({ msg: '', type: 'ok' })
  const timer = useRef(null)
  function show(msg, type = 'ok') {
    setToast({ msg, type })
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setToast({ msg: '', type: 'ok' }), type === 'error' ? 5500 : 3000)
  }
  return { toast, show }
}

export function Toast({ toast }) {
  if (!toast.msg) return null
  const cls =
    toast.type === 'error' ? 'bg-red-950 border-red-800 text-red-300'
    : toast.type === 'warn' ? 'bg-amber-900 border-amber-700 text-amber-300'
    : 'bg-emerald-900 border-emerald-700 text-emerald-300'
  return (
    <div className={`fixed bottom-6 right-6 border px-4 py-3 rounded-xl text-sm z-50 shadow-lg max-w-sm ${cls}`}>
      {toast.msg}
    </div>
  )
}
