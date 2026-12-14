import { getDB } from '@/lib/db'
import { uid } from '@/lib/utils'
import type { Memory, MemoryType } from '@/types'

/** Older records only have `personId`; treat it as a one-person list. */
export function memoryPersonIds(memory: Memory): string[] {
  if (Array.isArray(memory.personIds) && memory.personIds.length > 0) {
    return memory.personIds
  }
  return memory.personId ? [memory.personId] : []
}

function normalizeMemory(memory: Memory): Memory {
  const personIds = memoryPersonIds(memory)
  return {
    ...memory,
    personIds,
    personId: personIds[0],
  }
}

export async function listMemories(personId?: string): Promise<Memory[]> {
  const db = await getDB()
  const memories = (await db.getAll('memories')).map(normalizeMemory)
  return memories
    .filter((memory) => !personId || memory.personIds.includes(personId))
    .sort((a, b) => b.createdAt - a.createdAt)
}

export async function getMemory(id: string): Promise<Memory | undefined> {
  const db = await getDB()
  const memory = await db.get('memories', id)
  return memory ? normalizeMemory(memory) : undefined
}

export interface NewMemoryInput {
  personIds?: string[]
  /** Legacy single-person input. Merged into personIds. */
  personId?: string
  type: MemoryType
  title: string
  summary: string
  transcript?: string
  highlights?: string[]
  followUps?: string[]
  tags?: string[]
  createdAt?: number
}

export async function saveMemory(input: NewMemoryInput): Promise<Memory> {
  const db = await getDB()
  const now = Date.now()
  const personIds = Array.from(
    new Set(
      (input.personIds ?? (input.personId ? [input.personId] : [])).filter(
        (id): id is string => typeof id === 'string' && id.length > 0,
      ),
    ),
  )
  const memory: Memory = {
    id: uid(),
    personIds,
    personId: personIds[0],
    type: input.type,
    title: input.title.trim() || 'A moment',
    summary: input.summary.trim(),
    transcript: input.transcript?.trim() || undefined,
    highlights: input.highlights?.filter(Boolean) ?? [],
    followUps: input.followUps?.filter(Boolean) ?? [],
    tags: input.tags?.filter(Boolean) ?? [],
    createdAt: input.createdAt ?? now,
    updatedAt: now,
  }
  await db.add('memories', memory)
  return memory
}

export async function updateMemory(
  id: string,
  patch: Partial<Omit<Memory, 'id' | 'createdAt'>>,
  options: { expectedUpdatedAt?: number } = {},
): Promise<Memory | undefined> {
  const db = await getDB()
  const tx = db.transaction('memories', 'readwrite')
  const existing = await tx.store.get(id)
  if (!existing) {
    await tx.done
    return undefined
  }
  // Compare-and-set inside the write transaction, so a form opened before
  // another tab's edit cannot silently overwrite it with the older fields.
  if (
    options.expectedUpdatedAt !== undefined &&
    existing.updatedAt !== options.expectedUpdatedAt
  ) {
    await tx.done
    throw new Error('That moment changed in another tab. Reopen it to see the latest version.')
  }

  const existingIds = memoryPersonIds(existing)
  const patchIds = Array.isArray(patch.personIds)
    ? patch.personIds
    : patch.personId !== undefined
      ? patch.personId
        ? [patch.personId]
        : []
      : existingIds
  const personIds = Array.from(new Set(patchIds.filter(Boolean)))

  const updated: Memory = {
    ...existing,
    ...patch,
    personIds,
    personId: personIds[0],
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: Date.now(),
  }
  await tx.store.put(updated)
  await tx.done
  return updated
}

export async function deleteMemory(id: string): Promise<void> {
  const db = await getDB()
  await db.delete('memories', id)
}

export async function totalMemoryCount(): Promise<number> {
  const db = await getDB()
  return db.count('memories')
}
