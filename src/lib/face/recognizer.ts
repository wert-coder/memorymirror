import type * as OrtNamespace from 'onnxruntime-web'
import { FACE_MODELS } from '@/lib/constants'
import type { EnrolledFace } from '@/lib/faces'

type OrtModule = typeof import('onnxruntime-web')

let ort: OrtModule | null = null
let session: OrtNamespace.InferenceSession | null = null
let inputName = ''
let outputName = ''
let initPromise: Promise<boolean> | null = null
let ready = false

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms),
    ),
  ])
}

export async function initFaceRecognizer(): Promise<boolean> {
  if (ready) return true
  if (initPromise) return initPromise

  const attempt = (async () => {
    try {
      ort = await import('onnxruntime-web')
      ort.env.wasm.wasmPaths = FACE_MODELS.ORT_WASM_PATH
      ort.env.wasm.numThreads = 1
      ort.env.wasm.proxy = false
      ort.env.logLevel = 'error'

      session = await withTimeout(
        ort.InferenceSession.create(FACE_MODELS.SFACE_URL, {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'all',
        }),
        90_000,
        'Face model',
      )
      inputName = session.inputNames[0]
      outputName = session.outputNames[0]
      if (!inputName || !outputName) throw new Error('Face model has no inputs/outputs')
      ready = true
      return true
    } catch (error) {
      console.error('[face] recognizer failed to load', error)
      session = null
      ready = false
      // Allow a later camera session to retry instead of failing for the whole visit.
      initPromise = null
      return false
    }
  })()

  initPromise = attempt
  return attempt
}

export function isFaceRecognizerReady(): boolean {
  return ready && session !== null
}

/** SFace preprocessing: RGB in 0–255, NCHW (matches OpenCV's blobFromImage scale of 1). */
export async function embedFace(imageData: ImageData): Promise<Float32Array | null> {
  if (!ready || !session || !ort) return null

  try {
    const size = FACE_MODELS.INPUT_SIZE
    const pixels = imageData.data
    const data = new Float32Array(3 * size * size)
    const plane = size * size

    for (let i = 0; i < plane; i++) {
      const p = i * 4
      data[i] = pixels[p]
      data[plane + i] = pixels[p + 1]
      data[plane * 2 + i] = pixels[p + 2]
    }

    const tensor = new ort.Tensor('float32', data, [1, 3, size, size])
    const output = await session.run({ [inputName]: tensor })
    const result = output[outputName]
    if (!result) return null

    const raw =
      result.data instanceof Float32Array
        ? result.data
        : Float32Array.from(result.data as ArrayLike<number>)

    return l2Normalize(raw)
  } catch (error) {
    console.error('[face] embedding failed', error)
    return null
  }
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) return -1
  let dot = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    normA += a[i] * a[i]
    normB += b[i] * b[i]
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB)
  return denom === 0 ? 0 : dot / denom
}

export interface FaceMatchResult {
  personId: string | null
  score: number
  margin: number
}

/**
 * Finds the best person match, requiring both an absolute threshold and a
 * margin over the runner-up so two similar-looking people are never confused.
 */
export function findBestMatch(
  embedding: Float32Array,
  faces: EnrolledFace[],
  threshold: number,
  minMargin: number,
): FaceMatchResult {
  const bestByPerson = new Map<string, number>()
  for (const face of faces) {
    const score = cosineSimilarity(embedding, face.embedding)
    const previous = bestByPerson.get(face.personId)
    if (previous === undefined || score > previous) {
      bestByPerson.set(face.personId, score)
    }
  }

  const ranked = [...bestByPerson.entries()].sort((a, b) => b[1] - a[1])
  if (ranked.length === 0) return { personId: null, score: 0, margin: 0 }

  const [bestId, bestScore] = ranked[0]
  const secondScore = ranked[1]?.[1] ?? -1
  const margin = ranked.length > 1 ? bestScore - secondScore : 1
  const accepted = bestScore >= threshold && margin >= minMargin

  return {
    personId: accepted ? bestId : null,
    score: bestScore,
    margin,
  }
}

function l2Normalize(vector: Float32Array): Float32Array {
  let sum = 0
  for (let i = 0; i < vector.length; i++) sum += vector[i] * vector[i]
  const norm = Math.sqrt(sum)
  if (norm > 0) {
    for (let i = 0; i < vector.length; i++) vector[i] /= norm
  }
  return vector
}
