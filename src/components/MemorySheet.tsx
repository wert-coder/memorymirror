import { useEffect, useState } from 'react'
import {
  BookOpen,
  ChevronRight,
  Eye,
  Loader2,
  MessageCircle,
  NotebookPen,
  Pencil,
  Quote,
  Trash2,
  UserRound,
  X,
} from 'lucide-react'
import { Sheet } from './Sheet'
import { Avatar } from './Avatar'
import { deleteMemory } from '@/lib/memories'
import { formatDate, formatTime } from '@/lib/utils'
import type { Memory, Person } from '@/types'

const TYPE_META = {
  conversation: { label: 'Conversation', Icon: MessageCircle },
  note: { label: 'Note', Icon: NotebookPen },
  observation: { label: 'Moment', Icon: Eye },
} as const

interface MemorySheetProps {
  open: boolean
  memory: Memory | null
  person?: Person
  /** Everyone linked to this moment. Falls back to `person`. */
  participants?: Person[]
  onClose: () => void
  onDeleted: (memoryId: string) => void
  onEdit: () => void
  onOpenPerson?: (personId: string) => void
}

export function MemorySheet({
  open,
  memory,
  person,
  participants,
  onClose,
  onDeleted,
  onEdit,
  onOpenPerson,
}: MemorySheetProps) {
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setConfirmDelete(false)
      setBusy(false)
      setError(null)
    }
  }, [open, memory?.id])

  if (!memory) return null

  const meta = TYPE_META[memory.type]
  const Icon = meta.Icon
  const everyone = participants && participants.length > 0 ? participants : person ? [person] : []

  async function handleDelete() {
    if (!memory || busy) return
    setBusy(true)
    setError(null)
    try {
      await deleteMemory(memory.id)
      onDeleted(memory.id)
      onClose()
    } catch (err) {
      // Without this the failure is an unhandled rejection and the sheet just
      // silently stays open.
      setError(err instanceof Error ? err.message : 'Could not remove that moment.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onClose={onClose} className="pt-2">
      <div className="flex items-center gap-3">
        <div className="memory-type-icon" data-type={memory.type}>
          <Icon size={17} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-semibold uppercase tracking-[0.13em] text-teal/80">
            {meta.label}
          </div>
          <div className="text-[12px] text-muted">
            {formatDate(memory.createdAt)} · {formatTime(memory.createdAt)}
          </div>
        </div>
        {everyone.length > 0 && (
          <div className="flex flex-wrap items-center justify-end gap-1.5">
            {everyone.slice(0, 3).map((participant) => (
              <button
                key={participant.id}
                type="button"
                className="chip gap-2 pl-1.5"
                onClick={() => onOpenPerson?.(participant.id)}
              >
                <Avatar name={participant.name} src={participant.avatar} size={24} />
                {participant.name.split(' ')[0]}
                <ChevronRight size={12} />
              </button>
            ))}
            {everyone.length > 3 && (
              <span className="text-[12px] text-muted">+{everyone.length - 3}</span>
            )}
          </div>
        )}
        <button
          type="button"
          className="icon-btn -mt-1 shrink-0"
          onClick={onEdit}
          aria-label="Edit this moment"
        >
          <Pencil size={16} />
        </button>
        <button
          type="button"
          className="icon-btn -mr-1 -mt-1 shrink-0"
          onClick={onClose}
          aria-label="Close"
        >
          <X size={18} />
        </button>
      </div>

      <h2 className="display mt-5 text-[30px] leading-[1.08] text-balance text-cream">
        {memory.title}
      </h2>
      <p className="mt-3 text-[14px] leading-relaxed text-cream-dim">{memory.summary}</p>

      {memory.highlights.length > 0 && (
        <section className="mt-7">
          <div className="eyebrow mb-3">Worth keeping</div>
          <div className="space-y-2.5">
            {memory.highlights.map((highlight, index) => (
              <div
                key={`${highlight}-${index}`}
                className="flex gap-3 rounded-2xl border border-line bg-white/[0.035] p-3.5"
              >
                <Quote size={15} className="mt-0.5 shrink-0 text-teal/70" />
                <p className="text-[13px] leading-relaxed text-cream-dim">{highlight}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {memory.followUps.length > 0 && (
        <section className="mt-7">
          <div className="eyebrow mb-3">Remember next time</div>
          <div className="space-y-2">
            {memory.followUps.map((item, index) => (
              <div
                key={`${item}-${index}`}
                className="flex items-start gap-2.5 rounded-xl bg-amber/[0.07] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#f5d9a8]"
              >
                <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-amber" />
                {item}
              </div>
            ))}
          </div>
        </section>
      )}

      {memory.transcript && (
        <details className="group mt-7 rounded-2xl border border-line bg-white/[0.025]">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-[12px] font-semibold text-cream-dim">
            <span className="flex items-center gap-2">
              <BookOpen size={14} className="text-lilac" />
              Full transcript
            </span>
            <ChevronRight size={14} className="transition-transform group-open:rotate-90" />
          </summary>
          <div className="max-h-64 overflow-y-auto border-t border-line px-4 py-3.5 text-[12.5px] leading-relaxed text-muted">
            {memory.transcript}
          </div>
        </details>
      )}

      {memory.tags.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {memory.tags.map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-line px-2.5 py-1 text-[11.5px] font-medium text-muted"
            >
              #{tag}
            </span>
          ))}
        </div>
      )}

      <div className="mt-8 space-y-2.5">
        {person && onOpenPerson && (
          <button
            type="button"
            className="btn btn-secondary w-full"
            onClick={() => onOpenPerson(person.id)}
          >
            <UserRound size={15} />
            See {person.name.split(' ')[0]}'s profile
          </button>
        )}
        {confirmDelete ? (
          <div className="rounded-2xl border border-coral/25 bg-coral/10 p-3.5">
            <p className="text-[12px] leading-relaxed text-coral">
              Remove this moment? This cannot be undone.
            </p>
            {error && <p className="mt-2 text-[11.5px] leading-relaxed text-coral">{error}</p>}
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                className="btn btn-danger min-h-10 flex-1 text-[12px]"
                onClick={handleDelete}
                disabled={busy}
              >
                {busy ? <Loader2 size={14} className="animate-spin" /> : 'Remove'}
              </button>
              <button
                type="button"
                className="btn btn-secondary min-h-10 flex-1 text-[12px]"
                onClick={() => setConfirmDelete(false)}
                disabled={busy}
              >
                Keep
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="btn btn-ghost w-full text-coral"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={15} />
            Remove this moment
          </button>
        )}
      </div>
    </Sheet>
  )
}
