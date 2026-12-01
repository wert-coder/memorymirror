import { useDeferredValue, useMemo, useState } from 'react'
import { Search, UserPlus, Users, X } from 'lucide-react'
import { EmptyState } from '@/components/EmptyState'
import { PersonCard } from '@/components/PersonCard'
import type { Person } from '@/types'

interface PeopleProps {
  people: Person[]
  memoryCounts: Record<string, number>
  faceCounts: Record<string, number>
  onOpenPerson: (personId: string) => void
  onAddPerson: () => void
  onOpenMirror: () => void
}

export function People({
  people,
  memoryCounts,
  faceCounts,
  onOpenPerson,
  onAddPerson,
  onOpenMirror,
}: PeopleProps) {
  const [query, setQuery] = useState('')
  const deferredQuery = useDeferredValue(query)

  const filtered = useMemo(() => {
    const needle = deferredQuery.trim().toLowerCase()
    if (!needle) return people
    return people.filter((person) =>
      [person.name, person.relationship, person.notes].join(' ').toLowerCase().includes(needle),
    )
  }, [people, deferredQuery])

  const enrolled = people.filter((person) => (faceCounts[person.id] ?? 0) > 0).length

  return (
    <div className="page">
      <div className="page-scroll">
        <div className="top-bar items-end">
          <div className="min-w-0 flex-1">
            <div className="eyebrow mb-1.5">Your circle</div>
            <h1 className="display text-[30px] leading-none text-cream">People</h1>
          </div>
          <button type="button" className="icon-btn" onClick={onAddPerson} aria-label="Add a person">
            <UserPlus size={18} />
          </button>
        </div>

        <div className="px-5">
          {people.length > 3 && (
            <div className="relative mb-4">
              <Search
                size={16}
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                className="input pl-11 pr-10"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Find someone…"
                aria-label="Search people"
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
          )}

          {people.length > 0 && (
            <div className="mb-4 flex items-center justify-between rounded-2xl border border-line bg-white/[0.03] px-4 py-3">
              <div>
                <div className="text-[12px] font-medium text-cream-dim">
                  {people.length} {people.length === 1 ? 'person' : 'people'} in your circle
                </div>
                <div className="mt-0.5 text-[10.5px] text-muted">
                  {enrolled > 0
                    ? `${enrolled} with a remembered face`
                    : 'No faces remembered yet — meet them in the mirror'}
                </div>
              </div>
              <button
                type="button"
                className="chip min-h-8 px-3 py-1 text-[11px]"
                onClick={onOpenMirror}
              >
                Open mirror
              </button>
            </div>
          )}

          {people.length === 0 ? (
            <EmptyState
              icon={Users}
              title="The people who matter"
              description="Add the people you see often. Then, in the mirror, their face can be remembered and their name can find you."
              action={
                <button type="button" className="btn btn-primary" onClick={onAddPerson}>
                  <UserPlus size={16} />
                  Add someone
                </button>
              }
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No one by that name"
              description="Try a different name, or clear the search to see your whole circle."
              action={
                <button type="button" className="btn btn-secondary" onClick={() => setQuery('')}>
                  Clear search
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 pb-10">
              {filtered.map((person) => (
                <PersonCard
                  key={person.id}
                  person={person}
                  memoryCount={memoryCounts[person.id] ?? 0}
                  onClick={() => onOpenPerson(person.id)}
                />
              ))}
              {!query && (
                <button
                  type="button"
                  className="flex min-h-[168px] flex-col items-center justify-center gap-3 rounded-3xl border border-dashed border-line bg-white/[0.015] p-4 text-muted transition hover:border-cream/25 hover:text-cream-dim"
                  onClick={onAddPerson}
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full border border-line bg-white/[0.03]">
                    <UserPlus size={19} strokeWidth={1.7} />
                  </span>
                  <span className="text-[12px] font-medium">Add someone</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
