import { avatarGradient, initials } from '@/lib/utils'

interface AvatarProps {
  name: string
  src?: string
  size?: number
  className?: string
  ring?: boolean
}

export function Avatar({ name, src, size = 48, className = '', ring = false }: AvatarProps) {
  return (
    <span
      className={`avatar ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(11, size * 0.34),
        background: src ? '#101a2b' : avatarGradient(name || '?'),
        boxShadow: ring
          ? '0 0 0 2px rgba(7,11,20,0.9), 0 0 0 3px rgba(119,230,209,0.45)'
          : undefined,
      }}
      aria-hidden="true"
    >
      {src ? <img src={src} alt="" /> : initials(name)}
    </span>
  )
}
