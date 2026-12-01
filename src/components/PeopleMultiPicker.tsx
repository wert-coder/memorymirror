import { Check } from 'lucide-react'
import { Avatar } from './Avatar'
import type { Person } from '@/types'

interface PeopleMultiPickerProps {
  people: Person[]
  value: string[]
  onChange: (personIds: string[]) => void
}

/** Pick everyone who was part of a moment, not just one person. */
export function PeopleMultiPicker({ people, value, onChange }: PeopleMultiPickerProps) {
  function toggle(personId: string) {
    onChange(
      value.includes(personId)
        ? value.filter((id) => id !== personId)
        : [...value, personId],
    )
  }

  return (
    <div>
      <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        <button
          type="button"
          className="chip shrink-0"
          data-active={value.length === 0}
          onClick={() => onChange([])}
        >
          No one in particular
        </button>
        {people.map((person) => {
          const selected = value.includes(person.id)
          return (
            <button
              key={person.id}
              type="button"
              className="chip shrink-0 gap-2 pl-1.5"
              data-active={selected}
              aria-pressed={selected}
              onClick={() => toggle(person.id)}
            >
              <Avatar name={person.name} src={person.avatar} size={26} />
              {person.name.split(' ')[0]}
              {selected && <Check size={12} />}
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-[12px] text-muted">
        {value.length === 0
          ? 'No one in particular'
          : value.length === 1
            ? 'One person in this moment'
            : `${value.length} people in this moment`}
      </p>
    </div>
  )
}
