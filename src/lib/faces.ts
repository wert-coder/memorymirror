import { FACE_EMBEDDING_VERSION } from '@/lib/constants'
import { getDB } from '@/lib/db'
import { uid } from '@/lib/utils'
import type { FaceSample } from '@/types'

export async function listFaces(personId?: string): Promise<FaceSample[]> {
  const db = await getDB()
  if (personId) {
    return db.getAllFromIndex('faces', 'by-person', personId)
  }
  return db.getAll('faces')
}

export async function addFace(input: {
  personId: string
  embedding: Float32Array
  thumbnail: string
}): Promise<FaceSample> {
  const db = await getDB()
  const face: FaceSample = {
    id: uid(),
    personId: input.personId,
    embedding: Array.from(input.embedding),
    embeddingVersion: FACE_EMBEDDING_VERSION,
    thumbnail: input.thumbnail,
    createdAt: Date.now(),
  }
  await db.add('faces', face)
  return face
}

export async function deleteFace(id: string): Promise<void> {
  const db = await getDB()
  await db.delete('faces', id)
}

export interface EnrolledFace {
  id: string
  personId: string
  embedding: Float32Array
}

export async function listEnrolledFaces(): Promise<EnrolledFace[]> {
  const db = await getDB()
  const tx = db.transaction(['people', 'faces'], 'readonly')
  const [people, faces] = await Promise.all([
    tx.objectStore('people').getAll(),
    tx.objectStore('faces').getAll(),
  ])
  await tx.done

  // Consent is the gate for recognition, not merely a note on the profile.
  // This also protects against face samples restored from an old backup.
  const consented = new Set(
    people.filter((person) => Boolean(person.consentAt)).map((person) => person.id),
  )
  return faces
    .filter(
      (face) =>
        face.embeddingVersion === FACE_EMBEDDING_VERSION && consented.has(face.personId),
    )
    .map((face) => ({
      id: face.id,
      personId: face.personId,
      embedding: new Float32Array(face.embedding),
    }))
}

/** Face samples created before a preprocessing upgrade, with a thumbnail to rebuild them from. */
export async function listFacesNeedingEmbeddingRefresh(): Promise<FaceSample[]> {
  const db = await getDB()
  const faces = await db.getAll('faces')
  return faces.filter(
    (face) => face.embeddingVersion !== FACE_EMBEDDING_VERSION && Boolean(face.thumbnail),
  )
}

export async function updateFaceEmbedding(id: string, embedding: Float32Array): Promise<void> {
  const db = await getDB()
  const face = await db.get('faces', id)
  if (!face) return
  await db.put('faces', {
    ...face,
    embedding: Array.from(embedding),
    embeddingVersion: FACE_EMBEDDING_VERSION,
  })
}
