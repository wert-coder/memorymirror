import { Clock3, ScanFace, Settings, Users } from 'lucide-react'
import type { TabId } from '@/types'

const items = [
  { id: 'mirror' as const, label: 'Mirror', icon: ScanFace },
  { id: 'timeline' as const, label: 'Moments', icon: Clock3 },
  { id: 'people' as const, label: 'People', icon: Users },
  { id: 'settings' as const, label: 'Settings', icon: Settings },
]

interface BottomNavProps {
  active: TabId
  onChange: (tab: TabId) => void
}

export function BottomNav({ active, onChange }: BottomNavProps) {
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {items.map((item) => {
        const Icon = item.icon
        return (
          <button
            key={item.id}
            className="nav-item"
            data-active={active === item.id}
            onClick={() => onChange(item.id)}
            aria-current={active === item.id ? 'page' : undefined}
            type="button"
          >
            <Icon size={21} strokeWidth={active === item.id ? 2.2 : 1.8} />
            <span>{item.label}</span>
          </button>
        )
      })}
    </nav>
  )
}
