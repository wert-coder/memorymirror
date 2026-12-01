import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { AlertCircle, CheckCircle2 } from 'lucide-react'

type ToastTone = 'default' | 'error'

interface ToastItem {
  id: number
  message: string
  tone: ToastTone
}

interface ToastContextValue {
  showToast: (message: string, tone?: ToastTone) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastItem | null>(null)
  const timerRef = useRef<number | undefined>(undefined)
  const idRef = useRef(0)

  const showToast = useCallback((message: string, tone: ToastTone = 'default') => {
    idRef.current++
    setToast({ id: idRef.current, message, tone })
    window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setToast(null), 3400)
  }, [])

  const value = useMemo(() => ({ showToast }), [showToast])

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && (
        <div className="toast" data-tone={toast.tone} role="status" key={toast.id}>
          {toast.tone === 'error' ? (
            <AlertCircle size={16} className="text-coral" />
          ) : (
            <CheckCircle2 size={16} className="text-teal" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used inside ToastProvider')
  return context
}
