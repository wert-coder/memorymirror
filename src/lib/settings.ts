import { getDB } from '@/lib/db'
import { DEFAULT_SETTINGS } from './constants'
import type { AppSettings } from '@/types'

export async function getSettings(): Promise<AppSettings> {
  const db = await getDB()
  const existing = await db.get('settings', 'app')
  if (existing) return existing

  const now = Date.now()
  const settings: AppSettings = {
    id: 'app',
    ...DEFAULT_SETTINGS,
    createdAt: now,
    updatedAt: now,
  }
  await db.put('settings', settings)
  return settings
}

export async function saveSettings(
  patch: Partial<Omit<AppSettings, 'id' | 'createdAt'>>,
): Promise<AppSettings> {
  const db = await getDB()
  const existing = await getSettings()
  const updated: AppSettings = {
    ...existing,
    ...patch,
    id: 'app',
    createdAt: existing.createdAt,
    updatedAt: Date.now(),
  }
  await db.put('settings', updated)
  return updated
}

export async function resetSettings(): Promise<AppSettings> {
  return saveSettings({
    onboarded: false,
    recognitionThreshold: DEFAULT_SETTINGS.recognitionThreshold,
    autoEnroll: DEFAULT_SETTINGS.autoEnroll,
    sttLanguage: DEFAULT_SETTINGS.sttLanguage,
  })
}
