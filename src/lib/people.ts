import { getDB } from '@/lib/db'
import { memoryPersonIds } from '@/lib/memories'
import { uid } from '@/lib/utils'
import type { Person } from '@/types'

export async function listPeople(): Promise<Person[]> {
  const db = await getDB()
  const people = await db.getAll('people')
  return people.sort((a, b) => {
    if (b.lastSeenAt !== a.lastSeenAt) return b.lastSeenAt - a.lastSeenAt
    return a.name.localeCompare(b.name)
  })
}

export async function getPerson(id: string): Promise<Person | undefined> {
  const db = await getDB()
  return db.get('people', id)
}

export interface NewPersonInput {
  name: string
  relationship?: string
  notes?: string
  prompts?: string[]
  consentAt?: number
  avatar?: string
}

export async function createPerson(input: NewPersonInput): Promise<Person> {
  const db = await getDB()
  const now = Date.now()
  const person: Person = {
    id: uid(),
    name: input.name.trim(),
    relationship: input.relationship?.trim() ?? '',
    notes: input.notes?.trim() ?? '',
    prompts: input.prompts?.filter(Boolean),
    consentAt: input.consentAt,
    avatar: input.avatar,
    lastSeenAt: now,
    encounterCount: 0,
    createdAt: now,
    updatedAt: now,
  }
  await db.add('people', person)
  return person
}

export async function updatePerson(
  id: string,
  patch: Partial<Omit<Person, 'id' | 'createdAt'>>,
  options: { forgetFaces?: boolean } = {},
): Promise<Person | undefined> {
  const db = await getDB()
  const now = Date.now()

  if (options.forgetFaces) {
    // Consent withdrawal and face removal must land together, so the person is
    // never left marked as unconsented while their face samples still match.
    const tx = db.transaction(['people', 'faces'], 'readwrite')
    const existing = await tx.objectStore('people').get(id)
    if (!existing) {
      await tx.done
      return undefined
    }
    const updated: Person = {
      ...existing,
      ...patch,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: now,
    }
    await tx.objectStore('people').put(updated)
    const faceKeys = await tx.objectStore('faces').index('by-person').getAllKeys(id)
    for (const key of faceKeys) await tx.objectStore('faces').delete(key)
    await tx.done
    return updated
  }

  const existing = await db.get('people', id)
  if (!existing) return undefined
  const updated: Person = {
    ...existing,
    ...patch,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: now,
  }
  await db.put('people', updated)
  return updated
}

/** Record that we saw this person, without spamming writes. */
export async function touchPerson(
  id: string,
  minIntervalMs = 5 * 60 * 1000,
): Promise<Person | undefined> {
  const db = await getDB()
  const existing = await db.get('people', id)
  if (!existing) return undefined
  const now = Date.now()
  if (now - existing.lastSeenAt < minIntervalMs) return existing
  const updated: Person = {
    ...existing,
    lastSeenAt: now,
    encounterCount: existing.encounterCount + 1,
    updatedAt: now,
  }
  await db.put('people', updated)
  return updated
}

export async function deletePerson(id: string): Promise<void> {
  const db = await getDB()
  const tx = db.transaction(['people', 'faces', 'memories'], 'readwrite')
  const faces = await tx.objectStore('faces').index('by-person').getAllKeys(id)
  const memories = await tx.objectStore('memories').getAll()

  for (const memory of memories) {
    const linked = memoryPersonIds(memory)
    if (!linked.includes(id)) continue
    const remaining = linked.filter((personId) => personId !== id)
    if (remaining.length === 0) {
      await tx.objectStore('memories').delete(memory.id)
    } else {
      await tx.objectStore('memories').put({
        ...memory,
        personIds: remaining,
        personId: remaining[0],
        updatedAt: Date.now(),
      })
    }
  }

  await Promise.all([
    ...faces.map((key) => tx.objectStore('faces').delete(key)),
    tx.objectStore('people').delete(id),
    tx.done,
  ])
}

/** Memory counts for every person, keyed by person id. */
export async function memoryCountsByPerson(): Promise<Record<string, number>> {
  const db = await getDB()
  const memories = await db.getAll('memories')
  const counts: Record<string, number> = {}
  for (const memory of memories) {
    for (const personId of memoryPersonIds(memory)) {
      counts[personId] = (counts[personId] ?? 0) + 1
    }
  }
  return counts
}

export async function faceCountsByPerson(): Promise<Record<string, number>> {
  const db = await getDB()
  const faces = await db.getAll('faces')
  const counts: Record<string, number> = {}
  for (const face of faces) {
    counts[face.personId] = (counts[face.personId] ?? 0) + 1
  }
  return counts
}
