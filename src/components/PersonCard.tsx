import { Avatar } from './Avatar'
import type { Person } from '@/types'
import { formatRelative } from '@/lib/utils'

interface PersonCardProps {
  person: Person
  memoryCount: number
  onClick: () => void
}

export function PersonCard({ person, memoryCount, onClick }: PersonCardProps) {
  return (
    <button className="person-card" onClick={onClick} type="button">
      <div className="flex w-full items-start justify-between gap-2">
        <Avatar name={person.name} src={person.avatar} size={58} ring />
        <span className="rounded-full border border-line px-2 py-1 text-[9.5px] font-semibold tabular-nums text-muted">
          {memoryCount} {memoryCount === 1 ? 'memory' : 'memories'}
        </span>
      </div>
      <div className="min-w-0">
        <div className="display truncate text-[18px] leading-tight text-cream">{person.name}</div>
        <div className="mt-1 truncate text-[11.5px] font-medium text-teal/80">
          {person.relationship || 'Someone you know'}
        </div>
      </div>
      <div className="text-[10.5px] text-muted">Seen {formatRelative(person.lastSeenAt)}</div>
    </button>
  )
}
