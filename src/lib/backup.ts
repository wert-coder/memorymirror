import { DEFAULT_SETTINGS } from '@/lib/constants'
import { getDB } from '@/lib/db'
import type { AppSettings, FaceSample, Memory, MemoryType, Person } from '@/types'

interface BackupFile {
  app: 'memorymirror'
  version: 2
  exportedAt: string
  people: Person[]
  faces: FaceSample[]
  memories: Memory[]
  settings: AppSettings
}

export async function buildBackup(): Promise<string> {
  const db = await getDB()
  const [people, faces, memories, settings] = await Promise.all([
    db.getAll('people'),
    db.getAll('faces'),
    db.getAll('memories'),
    db.get('settings', 'app'),
  ])

  const consented = new Set(
    people.filter((person) => Boolean(person.consentAt)).map((person) => person.id),
  )
  const backup: BackupFile = {
    app: 'memorymirror',
    version: 2,
    exportedAt: new Date().toISOString(),
    people,
    faces: faces.filter((face) => consented.has(face.personId)),
    memories,
    settings: settings ?? {
      id: 'app',
      onboarded: true,
      recognitionThreshold: 0.5,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    },
  }
  return JSON.stringify(backup, null, 2)
}

export function downloadBackup(json: string): void {
  const blob = new Blob([json], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `memorymirror-backup-${new Date().toISOString().slice(0, 10)}.json`
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export async function importBackup(text: string): Promise<void> {
  if (text.length > 30 * 1024 * 1024) {
    throw new Error('That backup is too large.')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new Error('That file is not valid JSON.')
  }

  const backup = parsed as Partial<BackupFile>
  if (
    backup.app !== 'memorymirror' ||
    !Array.isArray(backup.people) ||
    !Array.isArray(backup.memories)
  ) {
    throw new Error('That does not look like a MemoryMirror backup.')
  }
  // A missing or unknown version used to be accepted and then normalised as
  // v2, which wipes the library on restore and drops fields it does not know.
  if (backup.version !== 2) {
    throw new Error('That backup was made by a different version of MemoryMirror.')
  }

  const people = backup.people
    .map(toPerson)
    .filter((person): person is Person => Boolean(person))
  const memories = backup.memories
    .map(toMemory)
    .filter((memory): memory is Memory => Boolean(memory))
  const personById = new Map(people.map((person) => [person.id, person]))
  const faces = (Array.isArray(backup.faces) ? backup.faces : [])
    .map(toFace)
    .filter((face): face is FaceSample => Boolean(face))
    .filter((face) => Boolean(personById.get(face.personId)?.consentAt))
  const now = Date.now()
  const settings = toSettings(backup.settings) ?? {
    id: 'app' as const,
    onboarded: true,
    recognitionThreshold: DEFAULT_SETTINGS.recognitionThreshold,
    createdAt: now,
    updatedAt: now,
  }

  // Clear and write in one transaction. If any record fails, the previous
  // library is still intact instead of being erased by a failed restore.
  const db = await getDB()
  const tx = db.transaction(['people', 'faces', 'memories', 'settings'], 'readwrite')
  void tx.objectStore('people').clear()
  void tx.objectStore('faces').clear()
  void tx.objectStore('memories').clear()
  void tx.objectStore('settings').clear()
  for (const person of people) void tx.objectStore('people').put(person)
  for (const face of faces) void tx.objectStore('faces').put(face)
  for (const memory of memories) void tx.objectStore('memories').put(memory)
  void tx.objectStore('settings').put(settings)
  await tx.done
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.length > 0)
    : []
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined
}

function toPerson(value: unknown): Person | null {
  const person = value as Partial<Person>
  if (!person || typeof person.id !== 'string' || typeof person.name !== 'string') return null

  const now = Date.now()
  return {
    id: person.id,
    name: person.name,
    relationship: typeof person.relationship === 'string' ? person.relationship : '',
    notes: typeof person.notes === 'string' ? person.notes : '',
    prompts: Array.isArray(person.prompts) ? stringList(person.prompts) : undefined,
    consentAt: finiteNumber(person.consentAt),
    avatar: typeof person.avatar === 'string' ? person.avatar : undefined,
    lastSeenAt: finiteNumber(person.lastSeenAt) ?? now,
    encounterCount: finiteNumber(person.encounterCount) ?? 0,
    createdAt: finiteNumber(person.createdAt) ?? now,
    updatedAt: finiteNumber(person.updatedAt) ?? now,
    isDemo: person.isDemo === true ? true : undefined,
  }
}

function toMemory(value: unknown): Memory | null {
  const memory = value as Partial<Memory>
  if (!memory || typeof memory.id !== 'string' || typeof memory.title !== 'string') return null

  const personIds = Array.from(
    new Set(
      [
        ...(Array.isArray(memory.personIds) ? memory.personIds : []),
        ...(typeof memory.personId === 'string' ? [memory.personId] : []),
      ].filter((id): id is string => typeof id === 'string' && id.length > 0),
    ),
  )
  const type: MemoryType =
    memory.type === 'note' || memory.type === 'observation' ? memory.type : 'conversation'
  const now = Date.now()
  return {
    id: memory.id,
    personIds,
    personId: personIds[0],
    type,
    title: memory.title,
    summary: typeof memory.summary === 'string' ? memory.summary : '',
    transcript: typeof memory.transcript === 'string' ? memory.transcript : undefined,
    highlights: stringList(memory.highlights),
    followUps: stringList(memory.followUps),
    tags: stringList(memory.tags),
    createdAt: finiteNumber(memory.createdAt) ?? now,
    updatedAt: finiteNumber(memory.updatedAt) ?? now,
    isDemo: memory.isDemo === true ? true : undefined,
  }
}

function toFace(value: unknown): FaceSample | null {
  const face = value as Partial<FaceSample>
  if (
    !face ||
    typeof face.id !== 'string' ||
    typeof face.personId !== 'string' ||
    !Array.isArray(face.embedding) ||
    face.embedding.length !== 128 ||
    !face.embedding.every(
      (item) => typeof item === 'number' && Number.isFinite(item),
    )
  ) {
    return null
  }

  return {
    id: face.id,
    personId: face.personId,
    embedding: [...face.embedding] as number[],
    embeddingVersion: finiteNumber(face.embeddingVersion),
    thumbnail: typeof face.thumbnail === 'string' ? face.thumbnail : '',
    createdAt: finiteNumber(face.createdAt) ?? Date.now(),
  }
}

function toSettings(value: unknown): AppSettings | null {
  const settings = value as Partial<AppSettings>
  if (!settings || settings.id !== 'app') return null

  const now = Date.now()
  const threshold =
    finiteNumber(settings.recognitionThreshold) ?? DEFAULT_SETTINGS.recognitionThreshold
  return {
    id: 'app',
    // A restored library should open even if an older backup omitted this flag.
    onboarded: settings.onboarded !== false,
    recognitionThreshold: Math.min(0.99, Math.max(0.01, threshold)),
    createdAt: finiteNumber(settings.createdAt) ?? now,
    updatedAt: finiteNumber(settings.updatedAt) ?? now,
  }
}
