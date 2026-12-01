import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Camera,
  Mic,
  NotebookPen,
  Pencil,
  ScanFace,
  Sparkles,
} from 'lucide-react'
import { Avatar } from '@/components/Avatar'
import { MemoryCard } from '@/components/MemoryCard'
import { listFaces } from '@/lib/faces'
import { formatDate, formatDay, formatRelative, groupByDay } from '@/lib/utils'
import type { FaceSample, Memory, Person } from '@/types'

interface PersonDetailProps {
  person: Person
  memories: Memory[]
  onBack: () => void
  onEdit: () => void
  onRecord: () => void
  onNote: () => void
  onOpenMirror: () => void
  onOpenMemory: (memory: Memory) => void
}

export function PersonDetail({
  person,
  memories,
  onBack,
  onEdit,
  onRecord,
  onNote,
  onOpenMirror,
  onOpenMemory,
}: PersonDetailProps) {
  const [faces, setFaces] = useState<FaceSample[]>([])

  useEffect(() => {
    let cancelled = false
    listFaces(person.id)
      .then((samples) => {
        if (!cancelled) {
          setFaces([...samples].sort((a, b) => b.createdAt - a.createdAt))
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [person.id, person.updatedAt])

  const groups = useMemo(() => groupByDay(memories, (memory) => memory.createdAt), [memories])
  const followUps = memories.reduce((sum, memory) => sum + memory.followUps.length, 0)

  return (
    <div className="page">
      <div className="page-scroll">
        <div className="top-bar">
          <button type="button" className="icon-btn" onClick={onBack} aria-label="Back">
            <ArrowLeft size={19} />
          </button>
          <div className="flex-1" />
          <button
            type="button"
            className="icon-btn"
            onClick={onEdit}
            aria-label={`Edit ${person.name}`}
          >
            <Pencil size={17} />
          </button>
        </div>

        <div className="detail-hero">
          <Avatar name={person.name} src={person.avatar} size={96} ring />
          <h1 className="display mt-5 text-[32px] leading-none text-balance text-cream">
            {person.name}
          </h1>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
            {person.relationship && (
              <span className="rounded-full border border-teal/25 bg-teal/10 px-3 py-1 text-[11px] font-medium text-teal">
                {person.relationship}
              </span>
            )}
            <span className="text-[11px] text-muted">
              Seen {formatRelative(person.lastSeenAt)}
            </span>
          </div>

          <div className="stat-grid">
            <div className="stat">
              <div className="stat-value">{memories.length}</div>
              <div className="stat-label">Memories</div>
            </div>
            <div className="stat">
              <div className="stat-value">{faces.length}</div>
              <div className="stat-label">Face views</div>
            </div>
            <div className="stat">
              <div className="stat-value">{followUps}</div>
              <div className="stat-label">To remember</div>
            </div>
          </div>
        </div>

        <div className="space-y-7 px-5 pb-10">
          <div className="flex gap-2">
            <button type="button" className="btn btn-primary flex-1" onClick={onRecord}>
              <Mic size={16} />
              Record
            </button>
            <button type="button" className="btn btn-secondary flex-1" onClick={onNote}>
              <NotebookPen size={16} />
              Note
            </button>
            <button
              type="button"
              className="icon-btn border-teal/25 bg-teal/10 text-teal"
              onClick={onOpenMirror}
              aria-label="Open the mirror"
            >
              <ScanFace size={18} />
            </button>
          </div>

          <section className="card p-5">
            <div className="eyebrow mb-2.5">About {person.name.split(' ')[0]}</div>
            {person.notes ? (
              <p className="text-[13.5px] leading-relaxed text-cream-dim">{person.notes}</p>
            ) : (
              <p className="text-[12.5px] leading-relaxed text-muted">
                No notes yet. Small details — a favourite mug, a name they mention, how they take
                their tea — are often the ones worth keeping.
              </p>
            )}
            <div className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-[10.5px] text-muted">
              <Sparkles size={12} className="text-amber/80" />
              In your circle since {formatDate(person.createdAt)}
            </div>
          </section>

          <section>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="eyebrow">Remembered faces</h2>
              <button
                type="button"
                className="text-[11px] font-medium text-teal/80 hover:text-teal"
                onClick={onOpenMirror}
              >
                {faces.length > 0 ? 'Add another view' : 'Meet in mirror'}
              </button>
            </div>
            {faces.length > 0 ? (
              <div className="no-scrollbar -mx-5 flex gap-2.5 overflow-x-auto px-5 pb-1">
                {faces.map((face) => (
                  <figure key={face.id} className="shrink-0">
                    <img
                      src={face.thumbnail}
                      alt={`Remembered face of ${person.name}`}
                      className="h-[84px] w-[84px] rounded-[20px] border border-line object-cover"
                    />
                    <figcaption className="mt-1.5 text-center text-[9px] text-muted">
                      {formatRelative(face.createdAt)}
                    </figcaption>
                  </figure>
                ))}
              </div>
            ) : (
              <div className="card-soft flex items-center gap-3.5 p-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-dashed border-teal/30 bg-teal/10 text-teal">
                  <Camera size={18} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-medium text-cream">
                    No face remembered yet
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted">
                    Open the mirror and let their face be added to this profile.
                  </p>
                </div>
                <button
                  type="button"
                  className="chip min-h-8 shrink-0 px-3 py-1 text-[11px]"
                  onClick={onOpenMirror}
                >
                  Open
                </button>
              </div>
            )}
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="eyebrow">Moments together</h2>
              <span className="text-[10.5px] tabular-nums text-muted">
                {memories.length} {memories.length === 1 ? 'memory' : 'memories'}
              </span>
            </div>

            {memories.length === 0 ? (
              <div className="card-soft flex flex-col items-center px-6 py-9 text-center">
                <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white/[0.03] text-lilac">
                  <NotebookPen size={18} />
                </div>
                <h3 className="display text-[19px] text-cream">Nothing here yet</h3>
                <p className="mt-1.5 max-w-[250px] text-[12px] leading-relaxed text-muted">
                  The next conversation can be the first thing you keep.
                </p>
                <button type="button" className="btn btn-secondary mt-4 min-h-10" onClick={onRecord}>
                  <Mic size={14} />
                  Record a moment
                </button>
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.key}>
                  <h3 className="day-heading">{formatDay(group.timestamp)}</h3>
                  <div className="space-y-2.5">
                    {group.items.map((memory) => (
                      <MemoryCard
                        key={memory.id}
                        memory={memory}
                        showPerson={false}
                        onClick={() => onOpenMemory(memory)}
                      />
                    ))}
                  </div>
                </div>
              ))
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
