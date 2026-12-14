import { getDB } from '@/lib/db'
import { DEFAULT_SETTINGS } from './constants'
import type { AppSettings } from '@/types'

export async function getSettings(): Promise<AppSettings> {
  const db = await getDB()
  // Read and seed in one transaction so a concurrent save is never overwritten
  // by the default row written during first boot.
  const tx = db.transaction('settings', 'readwrite')
  const existing = await tx.store.get('app')
  if (existing) {
    await tx.done
    return existing
  }

  const now = Date.now()
  const settings: AppSettings = {
    id: 'app',
    ...DEFAULT_SETTINGS,
    createdAt: now,
    updatedAt: now,
  }
  await tx.store.put(settings)
  await tx.done
  return settings
}

export async function saveSettings(
  patch: Partial<Omit<AppSettings, 'id' | 'createdAt'>>,
): Promise<AppSettings> {
  const db = await getDB()
  // Merge inside the write transaction: reading first in a separate
  // transaction lets two tabs overwrite each other's changes.
  const tx = db.transaction('settings', 'readwrite')
  const now = Date.now()
  const existing = (await tx.store.get('app')) ?? {
    id: 'app' as const,
    ...DEFAULT_SETTINGS,
    createdAt: now,
    updatedAt: now,
  }
  const updated: AppSettings = {
    ...existing,
    ...patch,
    id: 'app',
    createdAt: existing.createdAt,
    updatedAt: now,
  }
  await tx.store.put(updated)
  await tx.done
  return updated
}

export async function resetSettings(): Promise<AppSettings> {
  return saveSettings({
    onboarded: false,
    recognitionThreshold: DEFAULT_SETTINGS.recognitionThreshold,
  })
}
