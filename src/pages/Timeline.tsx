import { useDeferredValue, useMemo, useState } from 'react'
import { BookHeart, Mic, NotebookPen, Search, X } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { MemoryCard } from '@/components/MemoryCard'
import { MEMORY_TYPE_LABELS } from '@/lib/constants'
import { memoryPersonIds } from '@/lib/memories'
import { formatDay, groupByDay } from '@/lib/utils'
import type { Memory, MemoryType, Person } from '@/types'

interface TimelineProps {
  memories: Memory[]
  people: Person[]
  onOpenMemory: (memory: Memory) => void
  onRecord: () => void
  onNote: () => void
}

type Filter = 'all' | MemoryType

const filters: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'conversation', label: 'Talks' },
  { id: 'note', label: 'Notes' },
  { id: 'observation', label: 'Moments' },
]

export function Timeline({
  memories,
  people,
  onOpenMemory,
  onRecord,
  onNote,
}: TimelineProps) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const deferredQuery = useDeferredValue(query)

  const peopleById = useMemo(
    () => new Map(people.map((person) => [person.id, person])),
    [people],
  )

  const filtered = useMemo(() => {
    const needle = deferredQuery.trim().toLowerCase()
    return memories.filter((memory) => {
      if (filter !== 'all' && memory.type !== filter) return false
      if (!needle) return true
      const participants = memoryPersonIds(memory)
        .map((id) => peopleById.get(id))
        .filter((person): person is Person => Boolean(person))
      const haystack = [
        memory.title,
        memory.summary,
        memory.transcript ?? '',
        memory.tags.join(' '),
        memory.highlights.join(' '),
        memory.followUps.join(' '),
        ...participants.map((person) => `${person.name} ${person.relationship}`),
      ]
        .join(' ')
        .toLowerCase()
      return haystack.includes(needle)
    })
  }, [memories, filter, deferredQuery, peopleById])

  const groups = useMemo(() => groupByDay(filtered, (memory) => memory.createdAt), [filtered])
  const searching = query.trim().length > 0 || filter !== 'all'

  return (
    <div className="page">
      <div className="page-scroll">
        <div className="top-bar items-end">
          <div className="min-w-0 flex-1">
            <div className="eyebrow mb-1.5">Your library</div>
            <h1 className="display text-[30px] leading-none text-cream">Moments</h1>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className="icon-btn"
              onClick={onNote}
              aria-label="Write a note"
            >
              <NotebookPen size={18} />
            </button>
            <button
              type="button"
              className="icon-btn border-teal/25 bg-teal/10 text-teal"
              onClick={onRecord}
              aria-label="Record a conversation"
            >
              <Mic size={18} />
            </button>
          </div>
        </div>

        <div className="px-5">
          <div className="relative">
            <Search
              size={16}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"
            />
            <input
              className="input pl-11 pr-10"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search a name, a detail, a feeling…"
              aria-label="Search memories"
              type="search"
              autoComplete="off"
            />
            {query && (
              <button
                type="button"
                className="absolute right-2.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-white/5"
                onClick={() => setQuery('')}
                aria-label="Clear search"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-1">
            {filters.map((item) => (
              <button
                key={item.id}
                type="button"
                className="chip shrink-0"
                data-active={filter === item.id}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="mt-1 flex items-baseline justify-between px-0.5">
            <p className="text-[12px] text-muted">
              {memories.length === 0
                ? 'Nothing kept yet'
                : searching
                  ? `${filtered.length} ${filtered.length === 1 ? 'match' : 'matches'}`
                  : `${memories.length} ${memories.length === 1 ? 'moment' : 'moments'} kept`}
            </p>
            {filter !== 'all' && (
              <span className="text-[11.5px] uppercase tracking-[0.12em] text-muted/70">
                {MEMORY_TYPE_LABELS[filter]}
              </span>
            )}
          </div>

          {memories.length === 0 ? (
            <EmptyState
              icon={BookHeart}
              title="A blank page, for now"
              description="Record a conversation or write a small note. The details worth keeping will find their way here."
              action={
                <div className="flex gap-2">
                  <button type="button" className="btn btn-primary" onClick={onRecord}>
                    <Mic size={16} />
                    Record
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={onNote}>
                    <NotebookPen size={16} />
                    Note
                  </button>
                </div>
              }
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Search}
              title="Nothing matches"
              description="Try a name, a place, or a word you remember. Or look through everything again."
              action={
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    setQuery('')
                    setFilter('all')
                  }}
                >
                  Clear filters
                </button>
              }
            />
          ) : (
            <div className="pb-10">
              {groups.map((group) => (
                <section key={group.key}>
                  <h2 className="day-heading">{formatDay(group.timestamp)}</h2>
                  <div className="space-y-2.5">
                    {group.items.map((memory) => (
                      <MemoryCard
                        key={memory.id}
                        memory={memory}
                        person={peopleById.get(memoryPersonIds(memory)[0] ?? '')}
                        onClick={() => onOpenMemory(memory)}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
