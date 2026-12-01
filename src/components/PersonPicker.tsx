import { Plus } from 'lucide-react'
import { Avatar } from './Avatar'
import type { Person } from '@/types'

interface PersonPickerProps {
  people: Person[]
  value: string | undefined
  onChange: (personId: string | undefined) => void
  allowNone?: boolean
  onAddPerson?: () => void
}

export function PersonPicker({
  people,
  value,
  onChange,
  allowNone = true,
  onAddPerson,
}: PersonPickerProps) {
  return (
    <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
      {allowNone && (
        <button
          type="button"
          className="chip shrink-0"
          data-active={!value}
          onClick={() => onChange(undefined)}
        >
          No one in particular
        </button>
      )}
      {people.map((person) => (
        <button
          key={person.id}
          type="button"
          className="chip shrink-0 gap-2 pl-1.5"
          data-active={value === person.id}
          onClick={() => onChange(person.id)}
        >
          <Avatar name={person.name} src={person.avatar} size={26} />
          {person.name.split(' ')[0]}
        </button>
      ))}
      {onAddPerson && (
        <button
          type="button"
          className="chip shrink-0"
          onClick={onAddPerson}
          aria-label="Add a person"
        >
          <Plus size={14} />
          New
        </button>
      )}
    </div>
  )
}
