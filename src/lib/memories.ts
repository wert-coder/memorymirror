import { getDB } from '@/lib/db'
import { uid } from '@/lib/utils'
import type { Memory, MemoryType } from '@/types'

export async function listMemories(personId?: string): Promise<Memory[]> {
  const db = await getDB()
  const memories = personId
    ? await db.getAllFromIndex('memories', 'by-person', personId)
    : await db.getAll('memories')
  return memories.sort((a, b) => b.createdAt - a.createdAt)
}

export async function getMemory(id: string): Promise<Memory | undefined> {
  const db = await getDB()
  return db.get('memories', id)
}

export interface NewMemoryInput {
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
  const memory: Memory = {
    id: uid(),
    personId: input.personId,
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
): Promise<Memory | undefined> {
  const db = await getDB()
  const existing = await db.get('memories', id)
  if (!existing) return undefined
  const updated: Memory = {
    ...existing,
    ...patch,
    id: existing.id,
    createdAt: existing.createdAt,
    updatedAt: Date.now(),
  }
  await db.put('memories', updated)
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
