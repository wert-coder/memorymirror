import { useEffect, useRef, useState } from 'react'
import type { FaceTrack } from '@/types'

interface FaceOverlayProps {
  tracks: FaceTrack[]
  videoWidth: number
  videoHeight: number
  mirrored: boolean
  onTrackClick?: (track: FaceTrack) => void
}

export function FaceOverlay({
  tracks,
  videoWidth,
  videoHeight,
  mirrored,
  onTrackClick,
}: FaceOverlayProps) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const update = () => setSize({ width: element.clientWidth, height: element.clientHeight })
    update()
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  if (!size.width || !size.height || !videoWidth || !videoHeight) {
    return <div ref={ref} className="pointer-events-none absolute inset-0" />
  }

  const scale = Math.max(size.width / videoWidth, size.height / videoHeight)
  const offsetX = (size.width - videoWidth * scale) / 2
  const offsetY = (size.height - videoHeight * scale) / 2

  return (
    <div ref={ref} className="pointer-events-none absolute inset-0 z-10">
      {tracks.map((track) => {
        const rawLeft = offsetX + track.bbox.x * scale
        const width = track.bbox.width * scale
        const height = track.bbox.height * scale
        const left = mirrored ? size.width - rawLeft - width : rawLeft
        const top = offsetY + track.bbox.y * scale

        const showLabel =
          track.status === 'recognized' || (track.status === 'unknown' && track.stableMs > 1200)
        const labelBelow = top < 58
        const confidence = track.confidence ? Math.round(track.confidence * 100) : null

        return (
          <button
            key={track.id}
            type="button"
            className="face-box pointer-events-auto"
            data-status={track.status}
            style={{ left, top, width, height }}
            onClick={() => track.status === 'recognized' && onTrackClick?.(track)}
            aria-label={
              track.personName
                ? `${track.personName}${confidence ? `, ${confidence}% match` : ''}`
                : 'New face'
            }
          >
            <span className="face-corner tl" />
            <span className="face-corner tr" />
            <span className="face-corner bl" />
            <span className="face-corner br" />
            {track.status === 'recognized' && <span className="face-ring" />}
            {showLabel && (
              <span className={`face-label ${labelBelow ? 'below' : ''}`}>
                <span className="dot" />
                <span className="truncate">
                  {track.status === 'recognized' ? track.personName : 'New face'}
                </span>
                {track.status === 'recognized' && track.relationship && (
                  <span className="hidden text-[11.5px] font-normal text-cream-dim/70 sm:inline">
                    · {track.relationship}
                  </span>
                )}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
