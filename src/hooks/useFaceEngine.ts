import { useCallback, useEffect, useRef, useState } from 'react'
import { FACE_MODELS } from '@/lib/constants'
import { extractAlignedFace } from '@/lib/face/align'
import {
  detectFaceLandmarks,
  initFaceLandmarker,
  isFaceLandmarkerReady,
} from '@/lib/face/landmarker'
import {
  embedFace,
  findBestMatch,
  initFaceRecognizer,
  isFaceRecognizerReady,
} from '@/lib/face/recognizer'
import { migrateFaceEmbeddings } from '@/lib/face/migrate'
import { isSameFace } from '@/lib/face/tracking'
import { addFace, listEnrolledFaces, type EnrolledFace } from '@/lib/faces'
import { createPerson, listPeople, touchPerson, updatePerson } from '@/lib/people'
import { subscribeToDataChanges } from '@/lib/sync'
import type { FaceEngineStatus, FaceTrack, Person, Point, Rect, TrackStatus } from '@/types'

interface InternalTrack {
  id: number
  bbox: Rect
  alignment: Point[]
  firstSeenAt: number
  lastSeenAt: number
  nextRecognizeAt: number
  recognizing: boolean
  status: TrackStatus
  personId?: string
  personName?: string
  relationship?: string
  confidence?: number
  thumbnail?: string
  dismissed: boolean
  rejectedPersonId?: string
  lastEmbedding?: Float32Array
}

export interface EnrollInput {
  name: string
  relationship: string
  consent: boolean
}

export interface UseFaceEngineOptions {
  video: HTMLVideoElement | null
  enabled: boolean
  threshold: number
}

export interface UseFaceEngineResult {
  tracks: FaceTrack[]
  status: FaceEngineStatus
  error: string | null
  refreshGallery: () => Promise<void>
  enroll: (trackId: number, input: EnrollInput) => Promise<Person>
  dismiss: (trackId: number) => void
}

const SNAPSHOT_MS = 140
const TRACK_TIMEOUT_MS = 1200
const MIN_TRACK_WIDTH = 54

export function useFaceEngine({
  video,
  enabled,
  threshold,
}: UseFaceEngineOptions): UseFaceEngineResult {
  const [tracks, setTracks] = useState<FaceTrack[]>([])
  const [detectorState, setDetectorState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [recognizerState, setRecognizerState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [detectorError, setDetectorError] = useState<string | undefined>()
  const [recognizerError, setRecognizerError] = useState<string | undefined>()
  const [fps, setFps] = useState(0)
  const [initError, setInitError] = useState<string | null>(null)

  const tracksRef = useRef(new Map<number, InternalTrack>())
  const nextIdRef = useRef(1)
  const galleryRef = useRef<EnrolledFace[]>([])
  const peopleRef = useRef(new Map<string, Person>())
  const thresholdRef = useRef(threshold)
  const lastSnapshotRef = useRef(0)
  const fpsRef = useRef({ frames: 0, since: performance.now() })

  useEffect(() => {
    thresholdRef.current = threshold
  }, [threshold])

  const refreshGallery = useCallback(async () => {
    const [faces, people] = await Promise.all([listEnrolledFaces(), listPeople()])
    galleryRef.current = faces
    peopleRef.current = new Map(people.map((person) => [person.id, person]))
  }, [])

  useEffect(() => {
    void refreshGallery()
  }, [refreshGallery])

  // A second tab may have withdrawn consent or changed a person. Refresh this
  // tab's recognition gallery immediately instead of waiting for a reload.
  useEffect(() => {
    const refresh = () => void refreshGallery()
    const stop = subscribeToDataChanges(refresh)
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      stop()
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [refreshGallery])

  // Bring face samples created by older builds into the current embedding space.
  useEffect(() => {
    if (recognizerState !== 'ready') return
    let cancelled = false
    void migrateFaceEmbeddings().then((updated) => {
      if (!cancelled && updated > 0) void refreshGallery()
    })
    return () => {
      cancelled = true
    }
  }, [recognizerState, refreshGallery])

  // Start both models when the camera is live.
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    setInitError(null)

    if (!isFaceLandmarkerReady()) setDetectorState('loading')
    if (!isFaceRecognizerReady()) setRecognizerState('loading')

    void initFaceLandmarker().then((ok) => {
      if (cancelled) return
      setDetectorState(ok ? 'ready' : 'error')
      if (!ok) setDetectorError('The face tracker could not start.')
    })

    void initFaceRecognizer().then((ok) => {
      if (cancelled) return
      setRecognizerState(ok ? 'ready' : 'error')
      if (!ok) setRecognizerError('Face memory is unavailable on this device.')
    })

    return () => {
      cancelled = true
    }
  }, [enabled])

  const makeSnapshot = useCallback(() => {
    const now = Date.now()
    const list: FaceTrack[] = []
    for (const track of tracksRef.current.values()) {
      list.push({
        id: track.id,
        bbox: track.bbox,
        score: 1,
        alignment: track.alignment,
        status: track.status,
        personId: track.personId,
        personName: track.personName,
        relationship: track.relationship,
        confidence: track.confidence,
        thumbnail: track.thumbnail,
        firstSeenAt: track.firstSeenAt,
        lastSeenAt: track.lastSeenAt,
        stableMs: now - track.firstSeenAt,
        dismissed: track.dismissed,
      })
    }
    return list.sort((a, b) => a.bbox.x - b.bbox.x)
  }, [])

  const recognizeTrack = useCallback(
    async (track: InternalTrack) => {
      if (!video || track.recognizing) return
      track.recognizing = true
      track.nextRecognizeAt = Date.now() + FACE_MODELS.RECOGNIZE_INTERVAL_MS

      try {
        const aligned = extractAlignedFace(video, track.alignment, FACE_MODELS.INPUT_SIZE)
        if (!aligned) return

        track.thumbnail = aligned.thumbnail
        const embedding = await embedFace(aligned.imageData)
        if (!embedding) return
        track.lastEmbedding = embedding

        const faces = galleryRef.current
        if (faces.length === 0) {
          track.status = 'unknown'
          track.personId = undefined
          track.personName = undefined
          track.relationship = undefined
          track.confidence = undefined
          return
        }

        const result = findBestMatch(
          embedding,
          faces,
          thresholdRef.current,
          FACE_MODELS.MIN_MARGIN,
        )
        const matched = result.personId ? peopleRef.current.get(result.personId) : undefined
        // A rejected match stays unknown while this face is in view, but the
        // person can still be enrolled from the "Someone new" card.
        const person = matched?.id === track.rejectedPersonId ? undefined : matched

        if (person) {
          track.status = 'recognized'
          track.personId = person.id
          track.personName = person.name
          track.relationship = person.relationship
          track.confidence = result.score
          track.dismissed = false
          void touchPerson(person.id, FACE_MODELS.LAST_SEEN_THROTTLE_MS)
        } else {
          track.status = 'unknown'
          track.personId = undefined
          track.personName = undefined
          track.relationship = undefined
          track.confidence = result.score
        }

        if (import.meta.env.DEV) {
          // Development-only calibration log; stripped from production builds.
          const debugWindow = window as Window & {
            __mirrorFaceDebug?: Array<Record<string, unknown>>
          }
          const log = (debugWindow.__mirrorFaceDebug ??= [])
          log.push({
            at: Date.now(),
            trackId: track.id,
            score: Number(result.score.toFixed(4)),
            margin: Number(result.margin.toFixed(4)),
            matched: person?.name ?? null,
            threshold: thresholdRef.current,
          })
          if (log.length > 200) log.shift()
        }
      } finally {
        track.recognizing = false
      }
    },
    [video],
  )

  const detectOnce = useCallback(() => {
    if (!video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return
    if (!isFaceLandmarkerReady()) return

    const now = performance.now()
    const wall = Date.now()
    const detections = detectFaceLandmarks(video, now)
    const active = tracksRef.current
    const used = new Set<number>()

    for (const detection of detections) {
      let best: InternalTrack | undefined
      let bestScore = 0
      for (const track of active.values()) {
        if (used.has(track.id)) continue
        if (!isSameFace(track.bbox, detection.bbox)) continue
        const score =
          Math.min(track.bbox.width, detection.bbox.width) /
          Math.max(track.bbox.width, detection.bbox.width)
        if (score > bestScore) {
          bestScore = score
          best = track
        }
      }

      if (best) {
        const gap = wall - best.lastSeenAt
        if (gap > 900) best.firstSeenAt = wall
        best.bbox = detection.bbox
        best.alignment = detection.alignment
        best.lastSeenAt = wall
        used.add(best.id)
      } else {
        const track: InternalTrack = {
          id: nextIdRef.current++,
          bbox: detection.bbox,
          alignment: detection.alignment,
          firstSeenAt: wall,
          lastSeenAt: wall,
          nextRecognizeAt: 0,
          recognizing: false,
          status: 'unknown',
          dismissed: false,
        }
        active.set(track.id, track)
        used.add(track.id)
      }
    }

    for (const [id, track] of active) {
      if (wall - track.lastSeenAt > TRACK_TIMEOUT_MS) active.delete(id)
    }

    for (const track of active.values()) {
      if (track.bbox.width < MIN_TRACK_WIDTH || track.recognizing) continue
      if (wall >= track.nextRecognizeAt) void recognizeTrack(track)
    }

    // FPS estimate.
    fpsRef.current.frames++
    if (now - fpsRef.current.since > 1000) {
      setFps(Math.round((fpsRef.current.frames * 1000) / (now - fpsRef.current.since)))
      fpsRef.current = { frames: 0, since: now }
    }

    if (now - lastSnapshotRef.current >= SNAPSHOT_MS) {
      lastSnapshotRef.current = now
      setTracks(makeSnapshot())
    }
  }, [video, makeSnapshot, recognizeTrack])

  useEffect(() => {
    if (!enabled || !video || detectorState !== 'ready') {
      setTracks([])
      return
    }

    let cancelled = false
    let timer: number | undefined
    let lastDetect = 0
    const interval = 1000 / FACE_MODELS.DETECT_FPS

    const loop = () => {
      if (cancelled) return
      const now = performance.now()
      if (now - lastDetect >= interval) {
        lastDetect = now
        try {
          detectOnce()
        } catch (error) {
          console.warn('[mirror] detection loop error', error)
        }
      }
      timer = window.setTimeout(loop, 32)
    }

    loop()
    return () => {
      cancelled = true
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [enabled, video, detectorState, detectOnce])

  const enroll = useCallback(
    async (trackId: number, input: EnrollInput): Promise<Person> => {
      if (!input.consent) throw new Error('Ask before saving a face memory.')
      const track = tracksRef.current.get(trackId)
      if (!track) throw new Error('That face is no longer in view. Please look again.')

      let embedding = track.lastEmbedding
      let thumbnail = track.thumbnail

      if (!embedding || !thumbnail) {
        if (!video) throw new Error('The camera is not ready.')
        const aligned = extractAlignedFace(video, track.alignment, FACE_MODELS.INPUT_SIZE)
        if (!aligned) throw new Error('Could not capture that face. Please try again.')
        const fresh = await embedFace(aligned.imageData)
        if (!fresh) throw new Error('Could not build a face memory. Please try again.')
        embedding = fresh
        thumbnail = aligned.thumbnail
      }

      const cleanName = input.name.trim()
      const existing = [...peopleRef.current.values()].find(
        (person) => person.name.toLowerCase() === cleanName.toLowerCase(),
      )

      let person: Person
      if (existing) {
        const updated = await updatePerson(existing.id, {
          relationship: input.relationship || existing.relationship,
          avatar: existing.avatar || thumbnail,
          consentAt: existing.consentAt ?? Date.now(),
          lastSeenAt: Date.now(),
        })
        person = updated ?? existing
      } else {
        person = await createPerson({
          name: cleanName,
          relationship: input.relationship,
          consentAt: Date.now(),
          avatar: thumbnail,
        })
      }

      await addFace({ personId: person.id, embedding, thumbnail })
      await refreshGallery()

      track.status = 'recognized'
      track.personId = person.id
      track.personName = person.name
      track.relationship = person.relationship
      track.confidence = 1
      track.thumbnail = thumbnail
      track.dismissed = false
      track.rejectedPersonId = undefined
      setTracks(makeSnapshot())
      return person
    },
    [video, refreshGallery, makeSnapshot],
  )

  const dismiss = useCallback((trackId: number) => {
    const track = tracksRef.current.get(trackId)
    if (!track) return

    if (track.status === 'recognized') {
      // "Not them?" is a correction, not a request to hide the face. Keep the
      // face visible as someone new so it can be enrolled under the right name.
      track.rejectedPersonId = track.personId
      track.status = 'unknown'
      track.personId = undefined
      track.personName = undefined
      track.relationship = undefined
      track.confidence = undefined
      track.dismissed = false
    } else {
      track.dismissed = true
    }
    setTracks(makeSnapshot())
  }, [makeSnapshot])

  return {
    tracks,
    status: {
      detector: detectorState,
      recognizer: recognizerState,
      detectorError,
      recognizerError,
      fps,
    },
    error: initError,
    refreshGallery,
    enroll,
    dismiss,
  }
}
