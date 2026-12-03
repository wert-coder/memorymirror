import type { FaceLandmarker } from '@mediapipe/tasks-vision'
import { FACE_MODELS } from '@/lib/constants'
import type { Point, Rect } from '@/types'

let landmarker: FaceLandmarker | null = null
let initPromise: Promise<boolean> | null = null
let ready = false

export interface DetectedFace {
  bbox: Rect
  score: number
  alignment: Point[]
  landmarks: Point[]
}

export async function initFaceLandmarker(): Promise<boolean> {
  if (ready) return true
  if (initPromise) return initPromise

  const attempt = (async () => {
    try {
      const vision = await import('@mediapipe/tasks-vision')
      const fileset = await vision.FilesetResolver.forVisionTasks(FACE_MODELS.MEDIAPIPE_WASM)

      const create = (delegate: 'GPU' | 'CPU') =>
        vision.FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: FACE_MODELS.LANDMARKER_URL,
            delegate,
          },
          runningMode: 'VIDEO',
          numFaces: FACE_MODELS.MAX_FACES,
          minFaceDetectionConfidence: 0.5,
          minFacePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        })

      try {
        landmarker = await create('GPU')
      } catch (gpuError) {
        console.warn('[face] GPU delegate unavailable, using CPU', gpuError)
        landmarker = await create('CPU')
      }

      ready = true
      return true
    } catch (error) {
      console.error('[face] landmarker failed to load', error)
      landmarker = null
      ready = false
      // A transient network failure should not disable face tracking until
      // the app is reloaded; allow the next camera session to try again.
      initPromise = null
      return false
    }
  })()

  initPromise = attempt
  return attempt
}

export function isFaceLandmarkerReady(): boolean {
  return ready && landmarker !== null
}

export function detectFaceLandmarks(
  video: HTMLVideoElement,
  timestamp: number,
): DetectedFace[] {
  if (!ready || !landmarker || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
    return []
  }

  try {
    const result = landmarker.detectForVideo(video, timestamp)
    const width = video.videoWidth
    const height = video.videoHeight
    if (!width || !height) return []

    return result.faceLandmarks.map((landmarks) => {
      let minX = Infinity
      let minY = Infinity
      let maxX = -Infinity
      let maxY = -Infinity
      const points: Point[] = []
      const landmarkCount = landmarks.length

      for (let i = 0; i < landmarkCount; i++) {
        const point = landmarks[i]
        const x = point.x * width
        const y = point.y * height
        points.push({ x, y })
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }

      const boxWidth = maxX - minX
      const boxHeight = maxY - minY
      const padX = boxWidth * 0.18
      const padY = boxHeight * 0.24
      const bbox: Rect = {
        x: Math.max(0, minX - padX),
        y: Math.max(0, minY - padY),
        width: Math.min(width - Math.max(0, minX - padX), boxWidth + padX * 2),
        height: Math.min(height - Math.max(0, minY - padY), boxHeight + padY * 2),
      }

      return {
        bbox,
        score: 1,
        alignment: [
          midpoint(points[33], points[133]),
          midpoint(points[362], points[263]),
          points[1],
          points[61],
          points[291],
        ],
        landmarks: points,
      }
    })
  } catch (error) {
    console.warn('[face] detection failed', error)
    return []
  }
}

function midpoint(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}
