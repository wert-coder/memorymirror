import { FACE_MODELS } from '@/lib/constants'
import {
  listFacesNeedingEmbeddingRefresh,
  updateFaceEmbedding,
} from '@/lib/faces'
import { embedFace } from '@/lib/face/recognizer'

let migration: Promise<number> | null = null

/**
 * Older builds scaled SFace inputs to 0–1 instead of 0–255, which made
 * different people look alike. Face samples keep their aligned thumbnail, so
 * we can rebuild the embedding in the corrected space without asking anyone
 * to enrol again.
 */
export function migrateFaceEmbeddings(): Promise<number> {
  if (migration) return migration

  migration = runMigration()
    .catch((error) => {
      console.error('[face] embedding refresh failed', error)
      return 0
    })
    .finally(() => {
      migration = null
    })
  return migration
}

async function runMigration(): Promise<number> {
  const faces = await listFacesNeedingEmbeddingRefresh()
  let updated = 0

  for (const face of faces) {
    const imageData = await thumbnailToImageData(face.thumbnail)
    if (!imageData) continue
    const embedding = await embedFace(imageData)
    if (!embedding) continue
    await updateFaceEmbedding(face.id, embedding)
    updated++
  }

  if (updated > 0) {
    console.info(`[face] refreshed ${updated} face ${updated === 1 ? 'sample' : 'samples'}`)
  }
  return updated
}

async function thumbnailToImageData(dataUrl: string): Promise<ImageData | null> {
  const image = new Image()
  image.src = dataUrl
  try {
    await image.decode()
  } catch {
    return null
  }

  const size = FACE_MODELS.INPUT_SIZE
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return null

  ctx.drawImage(image, 0, 0, size, size)
  return ctx.getImageData(0, 0, size, size)
}
