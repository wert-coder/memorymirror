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
  const faces = await db.getAll('faces')
  return faces.map((face) => ({
    id: face.id,
    personId: face.personId,
    embedding: new Float32Array(face.embedding),
  }))
}
