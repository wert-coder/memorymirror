import { getDB, clearAllData } from '@/lib/db'
import type { AppSettings, FaceSample, Memory, Person } from '@/types'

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
  if (backup.app !== 'memorymirror' || !Array.isArray(backup.people) || !Array.isArray(backup.memories)) {
    throw new Error('That does not look like a MemoryMirror backup.')
  }

  const people = backup.people.filter(isPerson)
  const memories = backup.memories.filter(isMemory).map((memory) => {
    const personIds = Array.isArray(memory.personIds)
      ? memory.personIds.filter((id): id is string => typeof id === 'string')
      : memory.personId
        ? [memory.personId]
        : []
    return { ...memory, personIds, personId: personIds[0] }
  })
  const personById = new Map(people.map((person) => [person.id, person]))
  const faces = (Array.isArray(backup.faces) ? backup.faces.filter(isFace) : []).filter(
    (face) => Boolean(personById.get(face.personId)?.consentAt),
  )
  const settings = isSettings(backup.settings) ? backup.settings : null

  await clearAllData()
  const db = await getDB()
  const tx = db.transaction(['people', 'faces', 'memories', 'settings'], 'readwrite')
  for (const person of people) void tx.objectStore('people').put(person)
  for (const face of faces) void tx.objectStore('faces').put(face)
  for (const memory of memories) void tx.objectStore('memories').put(memory)
  if (settings) void tx.objectStore('settings').put(settings)
  await tx.done
}

function isPerson(value: unknown): value is Person {
  const person = value as Person
  return Boolean(person) && typeof person.id === 'string' && typeof person.name === 'string'
}

function isMemory(value: unknown): value is Memory {
  const memory = value as Memory
  return Boolean(memory) && typeof memory.id === 'string' && typeof memory.title === 'string'
}

function isFace(value: unknown): value is FaceSample {
  const face = value as FaceSample
  return (
    Boolean(face) &&
    typeof face.id === 'string' &&
    typeof face.personId === 'string' &&
    Array.isArray(face.embedding)
  )
}

function isSettings(value: unknown): value is AppSettings {
  const settings = value as AppSettings
  return Boolean(settings) && settings.id === 'app' && typeof settings.recognitionThreshold === 'number'
}
