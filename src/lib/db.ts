import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import { DB_NAME, DB_VERSION } from './constants'
import type { AppSettings, FaceSample, Memory, Person } from '@/types'

interface MemoryMirrorDB extends DBSchema {
  people: {
    key: string
    value: Person
    indexes: { 'by-name': string; 'by-last-seen': number }
  }
  faces: {
    key: string
    value: FaceSample
    indexes: { 'by-person': string }
  }
  memories: {
    key: string
    value: Memory
    indexes: { 'by-person': string; 'by-created': number; 'by-type': string }
  }
  settings: {
    key: string
    value: AppSettings
  }
}

let dbPromise: Promise<IDBPDatabase<MemoryMirrorDB>> | null = null

export function getDB(): Promise<IDBPDatabase<MemoryMirrorDB>> {
  if (!dbPromise) {
    dbPromise = openDB<MemoryMirrorDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('people')) {
          const store = db.createObjectStore('people', { keyPath: 'id' })
          store.createIndex('by-name', 'name')
          store.createIndex('by-last-seen', 'lastSeenAt')
        }
        if (!db.objectStoreNames.contains('faces')) {
          const store = db.createObjectStore('faces', { keyPath: 'id' })
          store.createIndex('by-person', 'personId')
        }
        if (!db.objectStoreNames.contains('memories')) {
          const store = db.createObjectStore('memories', { keyPath: 'id' })
          store.createIndex('by-person', 'personId')
          store.createIndex('by-created', 'createdAt')
          store.createIndex('by-type', 'type')
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'id' })
        }
      },
      blocked() {
        console.warn('[db] Upgrade blocked by another open tab.')
      },
      blocking() {
        // Let a newer tab take over instead of blocking it forever.
        void getDB().then((db) => db.close())
        dbPromise = null
      },
    })
  }
  return dbPromise
}

export async function clearAllData(): Promise<void> {
  const db = await getDB()
  const tx = db.transaction(['people', 'faces', 'memories', 'settings'], 'readwrite')
  await Promise.all([
    tx.objectStore('people').clear(),
    tx.objectStore('faces').clear(),
    tx.objectStore('memories').clear(),
    tx.objectStore('settings').clear(),
    tx.done,
  ])
}
