import { ArrowUpRight, Eye, MessageCircle, NotebookPen } from 'lucide-react'
import { Avatar } from './Avatar'
import type { Memory, Person } from '@/types'
import { formatTime } from '@/lib/utils'

const typeIcons = {
  conversation: MessageCircle,
  note: NotebookPen,
  observation: Eye,
} as const

interface MemoryCardProps {
  memory: Memory
  person?: Person
  onClick?: () => void
  showPerson?: boolean
}

export function MemoryCard({ memory, person, onClick, showPerson = true }: MemoryCardProps) {
  const Icon = typeIcons[memory.type]
  const followUps = memory.followUps.length

  return (
    <button className="memory-card" onClick={onClick} type="button">
      <div className="flex flex-col items-center gap-2">
        <div className="memory-type-icon" data-type={memory.type}>
          <Icon size={16} strokeWidth={2} />
        </div>
        {showPerson && person && (
          <Avatar name={person.name} src={person.avatar} size={28} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <h4 className="line-clamp-2 text-[14.5px] font-semibold leading-snug tracking-[-0.01em] text-cream">
            {memory.title}
          </h4>
          <span className="shrink-0 pt-0.5 text-[10.5px] tabular-nums text-muted">
            {formatTime(memory.createdAt)}
          </span>
        </div>
        {showPerson && person && (
          <div className="mt-0.5 text-[11px] font-medium text-teal/80">{person.name}</div>
        )}
        <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-muted">
          {memory.summary || 'A moment saved without notes.'}
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {followUps > 0 && (
            <span className="memory-followup">
              <ArrowUpRight size={10} />
              {followUps} to remember
            </span>
          )}
          {memory.tags.slice(0, 2).map((tag) => (
            <span
              key={tag}
              className="rounded-full border border-line px-2 py-0.5 text-[9.5px] font-medium text-muted"
            >
              {tag}
            </span>
          ))}
        </div>
      </div>
    </button>
  )
}
