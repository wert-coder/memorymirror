import { useEffect, useMemo, useRef, useState } from 'react'
import {
  BookHeart,
  Loader2,
  MessageCircle,
  Mic,
  NotebookPen,
  ScanFace,
  SwitchCamera,
  UserRoundPlus,
  X,
} from 'lucide-react'
import { FaceOverlay } from '@/components/FaceOverlay'
import { Avatar } from '@/components/Avatar'
import { EnrollmentSheet } from '@/components/EnrollmentSheet'
import { Logo } from '@/components/Logo'
import { useCamera } from '@/hooks/useCamera'
import { useFaceEngine } from '@/hooks/useFaceEngine'
import { memoryPersonIds } from '@/lib/memories'
import { formatRelative } from '@/lib/utils'
import { useToast } from '@/components/Toast'
import { FACE_MODELS } from '@/lib/constants'
import type { FaceTrack, Memory, Person } from '@/types'

interface MirrorProps {
  people: Person[]
  memories: Memory[]
  threshold: number
  overlayOpen?: boolean
  onOpenPerson: (personId: string) => void
  onOpenRecord: (personId?: string) => void
  onOpenNote: () => void
  onDataChanged: () => void
}

export function Mirror({
  people,
  memories,
  threshold,
  overlayOpen = false,
  onOpenPerson,
  onOpenRecord,
  onOpenNote,
  onDataChanged,
}: MirrorProps) {
  const camera = useCamera()
  const { showToast } = useToast()
  const cameraOn = camera.permission === 'granted' && camera.stream !== null
  const engine = useFaceEngine({
    video: cameraOn ? camera.videoElement : null,
    enabled: cameraOn,
    threshold,
  })

  const [enrollTrack, setEnrollTrack] = useState<FaceTrack | null>(null)
  const [savingEnrollment, setSavingEnrollment] = useState(false)
  const wasStreamingRef = useRef(false)

  // Release the camera while a sheet covers the mirror, then bring it back.
  // This also avoids fighting the microphone on iOS during recording.
  useEffect(() => {
    if (overlayOpen && cameraOn) {
      wasStreamingRef.current = true
      camera.stop()
      return
    }
    if (!overlayOpen && wasStreamingRef.current) {
      wasStreamingRef.current = false
      void camera.start()
    }
  }, [overlayOpen, cameraOn, camera.start, camera.stop])

  const refreshGallery = engine.refreshGallery
  useEffect(() => {
    void refreshGallery()
  }, [people, refreshGallery])

  const { recognized, unknown } = useMemo(() => {
    const visible = engine.tracks.filter((track) => !track.dismissed)
    const recognized = visible
      .filter((track) => track.status === 'recognized' && track.personId)
      .sort((a, b) => b.stableMs - a.stableMs)
    const unknown =
      engine.status.recognizer === 'ready'
        ? visible
            .filter(
              (track) =>
                track.status === 'unknown' &&
                track.stableMs >= FACE_MODELS.ENROLL_STABLE_MS &&
                track.bbox.width >= FACE_MODELS.ENROLL_MIN_FACE_WIDTH,
            )
            .sort((a, b) => b.stableMs - a.stableMs)
        : []
    return { recognized, unknown }
  }, [engine.tracks, engine.status.recognizer])

  const primary = recognized[0]
  const newFace = unknown[0]
  const primaryPerson = primary?.personId
    ? people.find((person) => person.id === primary.personId)
    : undefined

  const recall = useMemo(() => {
    if (!primaryPerson) return null
    const lastMemory = memories.find((memory) =>
      memoryPersonIds(memory).includes(primaryPerson.id),
    )
    const askAbout = lastMemory?.followUps[0] ?? primaryPerson.prompts?.[0]
    return { lastMemory, askAbout }
  }, [primaryPerson, memories])

  const alsoHere = recognized
    .slice(1, 4)
    .map((track) => people.find((person) => person.id === track.personId))
    .filter((person): person is Person => Boolean(person))

  const statusText = !cameraOn
    ? camera.permission === 'requesting'
      ? 'Opening the camera…'
      : 'Camera off'
    : engine.status.detector === 'loading'
      ? 'Waking the mirror…'
      : engine.status.detector === 'error'
        ? 'Face tracking unavailable'
        : engine.status.recognizer === 'loading'
          ? 'Learning names…'
          : engine.status.recognizer === 'error'
            ? 'Names unavailable'
            : recognized.length > 0
              ? 'Someone familiar'
              : `Mirror is awake${engine.status.fps ? ` · ${engine.status.fps} fps` : ''}`

  function handleStart() {
    void camera.start()
  }

  async function handleEnroll(
    track: FaceTrack,
    name: string,
    relationship: string,
    consent: boolean,
  ) {
    const person = await engine.enroll(track.id, { name, relationship, consent })
    setEnrollTrack(null)
    onDataChanged()
    showToast(`${person.name.split(' ')[0]} is remembered.`)
  }

  const showIntro = !cameraOn

  return (
    <div className="page">
      <div className="mirror-stage">
        {cameraOn && (
          <video
            ref={camera.setVideoElement}
            className="mirror-video is-front"
            muted
            playsInline
            autoPlay
          />
        )}

        {cameraOn && (
          <>
            <div className="mirror-vignette" />
            <div className="mirror-grain" />
            <FaceOverlay
              tracks={engine.tracks}
              videoWidth={camera.videoElement?.videoWidth ?? 0}
              videoHeight={camera.videoElement?.videoHeight ?? 0}
              mirrored={camera.facingMode === 'user'}
              onTrackClick={(track) => track.personId && onOpenPerson(track.personId)}
            />
          </>
        )}

        {showIntro && (
          <div className="mirror-permission">
            <div className="mirror-portrait">
              <div className="mirror-portrait-inner">
                <Logo size={64} />
              </div>
            </div>

            {camera.permission === 'requesting' ? (
              <>
                <h2 className="display text-[30px] leading-tight text-cream">Opening the mirror…</h2>
                <p className="mt-3 max-w-[280px] text-[13px] leading-relaxed text-muted">
                  If your browser asks, allow the camera so familiar faces can be recognized.
                </p>
                <Loader2 size={20} className="mt-6 animate-spin text-teal" />
              </>
            ) : (
              <>
                <div className="eyebrow mb-3">A gentle hello</div>
                <h2 className="display max-w-[300px] text-[32px] leading-[1.02] text-balance text-cream">
                  Let the mirror see.
                </h2>
                <p className="mt-3 max-w-[300px] text-[13px] leading-relaxed text-cream-dim">
                  Point your camera at someone. If they are already in your circle, their name and
                  relationship will appear quietly.
                </p>
                <button type="button" className="btn btn-primary mt-7" onClick={handleStart}>
                  <ScanFace size={17} />
                  Turn on the mirror
                </button>
                <p className="mt-4 flex items-center gap-2 text-[12px] text-muted">
                  <span className="h-1 w-1 rounded-full bg-teal" />
                  The camera is only used while this screen is open
                </p>
                {(camera.error || engine.error) && (
                  <p className="mt-5 max-w-[300px] rounded-2xl border border-coral/25 bg-coral/10 px-4 py-3 text-[12px] leading-relaxed text-coral">
                    {camera.error ?? engine.error}
                  </p>
                )}
              </>
            )}

            {camera.permission === 'denied' || camera.permission === 'error' ? (
              <button
                type="button"
                className="btn btn-secondary mt-3 min-h-10 px-4 text-[12px]"
                onClick={() => void camera.retry()}
              >
                Try again
              </button>
            ) : null}
          </div>
        )}

        <div className="mirror-top">
          <div className="status-pill">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                cameraOn && engine.status.detector === 'ready'
                  ? 'bg-teal shadow-[0_0_8px_rgba(119,230,209,0.9)]'
                  : 'bg-muted'
              }`}
            />
            {statusText}
          </div>
          <div className="flex gap-2">
            {cameraOn && camera.hasMultipleCameras && (
              <button
                type="button"
                className="icon-btn"
                onClick={() => void camera.switchCamera()}
                aria-label="Switch camera"
              >
                <SwitchCamera size={18} />
              </button>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={onOpenNote}
              aria-label="Write a note"
            >
              <NotebookPen size={18} />
            </button>
          </div>
        </div>

        <div className="mirror-bottom">
          <div className="space-y-3">
            {primary && primaryPerson ? (
              <>
                <div className="presence-card items-start">
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    onClick={() => onOpenPerson(primaryPerson.id)}
                  >
                    <Avatar name={primaryPerson.name} src={primaryPerson.avatar} size={52} ring />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[15px] font-semibold tracking-[-0.01em] text-cream">
                        {primary.confidence !== undefined && primary.confidence < 0.62
                          ? 'Looks like '
                          : ''}
                        {primaryPerson.name}
                      </div>
                      <div className="mt-0.5 truncate text-[12px] text-cream-dim">
                        {primaryPerson.relationship || 'Someone you know'}
                      </div>
                      {recall?.lastMemory && (
                        <div className="mt-2 flex items-start gap-1.5 text-[12px] leading-snug text-cream-dim">
                          <BookHeart size={12} className="mt-0.5 shrink-0 text-teal/70" />
                          <span className="line-clamp-2">
                            <span className="text-muted">
                              Last time · {formatRelative(recall.lastMemory.createdAt)}:
                            </span>{' '}
                            {recall.lastMemory.title}
                          </span>
                        </div>
                      )}
                      {recall?.askAbout && (
                        <div className="mt-1.5 flex items-start gap-1.5 text-[12px] leading-snug text-[#f5d9a8]">
                          <MessageCircle size={12} className="mt-0.5 shrink-0 text-amber/70" />
                          <span className="line-clamp-2">
                            <span className="text-amber/70">Ask about:</span> {recall.askAbout}
                          </span>
                        </div>
                      )}
                    </div>
                  </button>
                  <button
                    type="button"
                    className="icon-btn border-teal/30 bg-teal/15 text-teal"
                    onClick={() => onOpenRecord(primaryPerson.id)}
                    aria-label={`Record a moment with ${primaryPerson.name}`}
                  >
                    <Mic size={18} />
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {alsoHere.map((person) => (
                    <button
                      key={person.id}
                      type="button"
                      className="chip gap-1.5 pl-1"
                      onClick={() => onOpenPerson(person.id)}
                    >
                      <Avatar name={person.name} src={person.avatar} size={18} />
                      {person.name.split(' ')[0]}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="text-[12px] text-muted underline decoration-muted/40 underline-offset-2 transition hover:text-cream-dim"
                    onClick={() => {
                      engine.dismiss(primary.id)
                      showToast('Okay — who is this?')
                    }}
                  >
                    Not them?
                  </button>
                </div>
              </>
            ) : newFace ? (
              <div className="presence-card">
                <div className="flex min-w-0 flex-1 items-center gap-3">
                  {newFace.thumbnail ? (
                    <img
                      src={newFace.thumbnail}
                      alt=""
                      className="h-[52px] w-[52px] rounded-full border border-line object-cover"
                    />
                  ) : (
                    <div className="flex h-[52px] w-[52px] items-center justify-center rounded-full border border-dashed border-coral/40 bg-coral/10 text-coral">
                      <UserRoundPlus size={21} />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold text-cream">Someone new</div>
                    <div className="mt-0.5 text-[12px] text-cream-dim">
                      Would you like to remember them?
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className="btn btn-teal min-h-9 px-3.5 text-[12px]"
                    onClick={() => setEnrollTrack(newFace)}
                  >
                    Remember
                  </button>
                  <button
                    type="button"
                    className="icon-btn h-9 w-9"
                    onClick={() => engine.dismiss(newFace.id)}
                    aria-label="Not now"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
            ) : null}

            <div className="flex items-end justify-between gap-3">
              <div className="mirror-hint">
                {cameraOn && engine.status.detector === 'ready' ? (
                  <>
                    {recognized.length > 1
                      ? `${recognized.length} familiar faces in view`
                      : primary
                        ? 'Tap the frame to open their profile'
                        : 'Point the mirror at someone you know'}
                  </>
                ) : cameraOn ? (
                  engine.status.detector === 'error' ? (
                    'Face tracking could not start on this device'
                  ) : (
                    'Waking the mirror…'
                  )
                ) : (
                  'Once you turn on the camera, faces appear here'
                )}
              </div>
              <button
                type="button"
                className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border border-white/15 bg-cream text-night shadow-[0_14px_40px_-10px_rgba(247,240,228,0.4)] transition active:scale-95"
                onClick={() => onOpenRecord(primary?.personId)}
                aria-label="Record a memory"
              >
                <Mic size={22} strokeWidth={2.1} />
              </button>
            </div>

            {engine.status.recognizer === 'loading' && cameraOn && (
              <p className="text-center text-[11.5px] text-muted/80">
                Loading face memory on this device…
              </p>
            )}

            {engine.status.recognizer === 'error' && cameraOn && (
              <p className="text-center text-[11.5px] text-muted/80">
                Faces can be seen, but matching is unavailable on this device.
              </p>
            )}
          </div>
        </div>
      </div>

      <EnrollmentSheet
        open={Boolean(enrollTrack)}
        track={enrollTrack}
        people={people}
        onClose={() => {
          if (!savingEnrollment) setEnrollTrack(null)
        }}
        onSave={async (name, relationship, consent) => {
          if (!enrollTrack) return
          setSavingEnrollment(true)
          try {
            await handleEnroll(enrollTrack, name, relationship, consent)
          } finally {
            setSavingEnrollment(false)
          }
        }}
      />
    </div>
  )
}
