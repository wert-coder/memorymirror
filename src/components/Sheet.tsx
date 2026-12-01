import { useEffect, type ReactNode } from 'react'
import { X } from 'lucide-react'

interface SheetProps {
  open: boolean
  onClose: () => void
  title?: string
  eyebrow?: string
  children: ReactNode
  footer?: ReactNode
  closable?: boolean
  className?: string
}

export function Sheet({
  open,
  onClose,
  title,
  eyebrow,
  children,
  footer,
  closable = true,
  className = '',
}: SheetProps) {
  useEffect(() => {
    if (!open || !closable) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, closable, onClose])

  if (!open) return null

  return (
    <div
      className="sheet-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && closable) onClose()
      }}
    >
      <div className={`sheet ${className}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-handle" />
        {(title || eyebrow) && (
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              {eyebrow && <div className="eyebrow mb-2">{eyebrow}</div>}
              {title && <h2 className="sheet-title text-balance">{title}</h2>}
            </div>
            {closable && (
              <button className="icon-btn -mr-1 -mt-1" onClick={onClose} aria-label="Close" type="button">
                <X size={18} />
              </button>
            )}
          </div>
        )}
        <div>{children}</div>
        {footer && <div className="mt-6">{footer}</div>}
      </div>
    </div>
  )
}
