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
        // Another tab is upgrading. Close our handle and drop the cache so the
        // next call reopens at the new version instead of reusing the old one.
        const current = dbPromise
        dbPromise = null
        void current?.then((db) => db.close()).catch(() => {})
      },
    }).catch((error) => {
      // A failed open (blocked storage, a version change in another tab) must
      // not be cached forever, or "Try again" can never recover.
      dbPromise = null
      throw error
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
