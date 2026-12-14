import { useCallback, useEffect, useMemo, useState } from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'
import { BottomNav } from '@/components/BottomNav'
import { Logo, Wordmark } from '@/components/Logo'
import { MemoryEditSheet } from '@/components/MemoryEditSheet'
import { MemorySheet } from '@/components/MemorySheet'
import { NoteSheet } from '@/components/NoteSheet'
import { PersonFormSheet } from '@/components/PersonFormSheet'
import { RecordSheet } from '@/components/RecordSheet'
import { ToastProvider, useToast } from '@/components/Toast'
import { Welcome } from '@/pages/Welcome'
import { Mirror } from '@/pages/Mirror'
import { Timeline } from '@/pages/Timeline'
import { People } from '@/pages/People'
import { PersonDetail } from '@/pages/PersonDetail'
import { Settings } from '@/pages/Settings'
import { listMemories, memoryPersonIds } from '@/lib/memories'
import { listPeople, memoryCountsByPerson, faceCountsByPerson } from '@/lib/people'
import { getSettings, saveSettings } from '@/lib/settings'
import { seedDemoData } from '@/lib/demo'
import { notifyDataChanged, subscribeToDataChanges } from '@/lib/sync'
import type { AppSettings, Memory, Person, TabId } from '@/types'

export default function App() {
  return (
    <div className="app-shell">
      <ToastProvider>
        <AppContent />
      </ToastProvider>
    </div>
  )
}

function AppContent() {
  const { showToast } = useToast()
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [people, setPeople] = useState<Person[]>([])
  const [memories, setMemories] = useState<Memory[]>([])
  const [counts, setCounts] = useState<Record<string, number>>({})
  const [faceCounts, setFaceCounts] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  const [tab, setTab] = useState<TabId>('mirror')
  const [personId, setPersonId] = useState<string | null>(null)

  const [recordOpen, setRecordOpen] = useState(false)
  const [recordPersonId, setRecordPersonId] = useState<string | undefined>()
  const [noteOpen, setNoteOpen] = useState(false)
  const [notePersonId, setNotePersonId] = useState<string | undefined>()
  const [personFormOpen, setPersonFormOpen] = useState(false)
  const [editingPerson, setEditingPerson] = useState<Person | null>(null)
  // Keep IDs, not object snapshots: a background refresh would otherwise leave
  // an open sheet showing stale content and saving it back over a newer edit.
  const [selectedMemoryId, setSelectedMemoryId] = useState<string | null>(null)
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    Promise.all([
      getSettings(),
      listPeople(),
      listMemories(),
      memoryCountsByPerson(),
      faceCountsByPerson(),
    ])
      .then(([nextSettings, nextPeople, nextMemories, nextCounts, nextFaceCounts]) => {
        if (cancelled) return
        setSettings(nextSettings)
        setPeople(nextPeople)
        setMemories(nextMemories)
        setCounts(nextCounts)
        setFaceCounts(nextFaceCounts)
        setLoadError(null)
        setLoading(false)
      })
      .catch((error: unknown) => {
        if (cancelled) return
        console.error('[app] could not load the library', error)
        setLoadError('MemoryMirror could not open its local library. Please reload the page.')
        setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [refreshKey])

  const reload = useCallback(() => setRefreshKey((key) => key + 1), [])

  const refresh = useCallback(() => {
    reload()
    notifyDataChanged()
  }, [reload])

  // A second tab should not keep recognising someone whose consent was just
  // withdrawn, or show a person who was just removed, until it is reloaded.
  useEffect(() => subscribeToDataChanges(reload), [reload])

  // BroadcastChannel can be unavailable or a tab may have been asleep; a
  // return to the app is the other safe moment to pick up library changes.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') reload()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
    }
  }, [reload])

  const activePerson = useMemo(
    () => (personId ? people.find((person) => person.id === personId) ?? null : null),
    [personId, people],
  )

  const personMemories = useMemo(
    () =>
      activePerson
        ? memories.filter((memory) => memoryPersonIds(memory).includes(activePerson.id))
        : [],
    [activePerson, memories],
  )

  useEffect(() => {
    if (personId && !people.some((person) => person.id === personId)) {
      setPersonId(null)
    }
  }, [people, personId])

  async function begin(mode: 'fresh' | 'demo') {
    if (mode === 'demo') await seedDemoData()
    const next = await saveSettings({ onboarded: true })
    setSettings(next)
    refresh()
  }

  function openRecord(person?: string) {
    setRecordPersonId(person)
    setRecordOpen(true)
  }

  function openNote(person?: string) {
    setNotePersonId(person)
    setNoteOpen(true)
  }

  function openPerson(person: string) {
    setSelectedMemoryId(null)
    setPersonId(person)
  }

  function openMemory(memory: Memory) {
    setSelectedMemoryId(memory.id)
  }

  function openAddPerson() {
    setEditingPerson(null)
    setPersonFormOpen(true)
  }

  function openEditPerson(person: Person) {
    setEditingPerson(person)
    setPersonFormOpen(true)
  }

  function changeTab(next: TabId) {
    setTab(next)
    setPersonId(null)
  }

  const selectedMemory = selectedMemoryId
    ? (memories.find((memory) => memory.id === selectedMemoryId) ?? null)
    : null
  const editingMemory = editingMemoryId
    ? (memories.find((memory) => memory.id === editingMemoryId) ?? null)
    : null

  const selectedMemoryPersonIds = selectedMemory ? memoryPersonIds(selectedMemory) : []
  const selectedMemoryPeople = people.filter((person) =>
    selectedMemoryPersonIds.includes(person.id),
  )
  const selectedMemoryPerson = selectedMemoryPeople[0]

  const onboarded = settings?.onboarded ?? false
  const showShell = !loading && !loadError && Boolean(settings) && onboarded

  return (
    <>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {loading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-5 px-8">
            <div className="relative flex h-20 w-20 items-center justify-center">
              <span className="absolute inset-0 animate-ping rounded-full border border-teal/20" />
              <Logo size={64} />
            </div>
            <Wordmark />
            <div className="flex items-center gap-2 text-[12px] text-muted">
              <Loader2 size={13} className="animate-spin" />
              Opening your library…
            </div>
          </div>
        ) : loadError ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full border border-coral/25 bg-coral/10 text-coral">
              <AlertCircle size={24} />
            </span>
            <h1 className="display text-[24px] text-cream">The library did not open</h1>
            <p className="max-w-[280px] text-[12.5px] leading-relaxed text-muted">{loadError}</p>
            <button type="button" className="btn btn-primary mt-2" onClick={refresh}>
              Try again
            </button>
          </div>
        ) : !onboarded ? (
          <Welcome onBegin={begin} />
        ) : !settings ? null : activePerson ? (
          <PersonDetail
            person={activePerson}
            memories={personMemories}
            onBack={() => setPersonId(null)}
            onEdit={() => openEditPerson(activePerson)}
            onRecord={() => openRecord(activePerson.id)}
            onNote={() => openNote(activePerson.id)}
            onOpenMirror={() => {
              setPersonId(null)
              setTab('mirror')
            }}
            onOpenMemory={openMemory}
            onDataChanged={refresh}
          />
        ) : tab === 'mirror' ? (
          <Mirror
            people={people}
            memories={memories}
            threshold={settings.recognitionThreshold}
            overlayOpen={recordOpen || noteOpen || personFormOpen || Boolean(selectedMemory)}
            onOpenPerson={openPerson}
            onOpenRecord={openRecord}
            onOpenNote={() => openNote()}
            onDataChanged={refresh}
          />
        ) : tab === 'timeline' ? (
          <Timeline
            memories={memories}
            people={people}
            onOpenMemory={openMemory}
            onRecord={() => openRecord()}
            onNote={() => openNote()}
          />
        ) : tab === 'people' ? (
          <People
            people={people}
            memoryCounts={counts}
            faceCounts={faceCounts}
            onOpenPerson={openPerson}
            onAddPerson={openAddPerson}
            onOpenMirror={() => setTab('mirror')}
          />
        ) : (
          <Settings
            settings={settings}
            people={people}
            memories={memories}
            onUpdate={async (patch) => {
              const next = await saveSettings(patch)
              setSettings(next)
            }}
            onDataChanged={refresh}
            onOpenMirror={() => setTab('mirror')}
          />
        )}
      </div>

      {showShell && !activePerson && <BottomNav active={tab} onChange={changeTab} />}

      <RecordSheet
        open={recordOpen}
        people={people}
        defaultPersonId={recordPersonId}
        onClose={() => {
          setRecordOpen(false)
          setRecordPersonId(undefined)
        }}
        onSaved={(_memory, warning) => {
          refresh()
          showToast(warning ?? 'The moment is kept.')
        }}
      />

      <NoteSheet
        open={noteOpen}
        people={people}
        defaultPersonId={notePersonId}
        onClose={() => {
          setNoteOpen(false)
          setNotePersonId(undefined)
        }}
        onSaved={() => {
          refresh()
          showToast('The note is kept.')
        }}
      />

      <PersonFormSheet
        open={personFormOpen}
        person={editingPerson}
        onClose={() => {
          setPersonFormOpen(false)
          setEditingPerson(null)
        }}
        onSaved={(person) => {
          refresh()
          showToast(editingPerson ? 'The profile is updated.' : `${person.name} is in your circle.`)
        }}
        onDeleted={(deletedId) => {
          if (deletedId === personId) setPersonId(null)
          refresh()
          showToast('The person and their moments were removed.')
        }}
      />

      <MemorySheet
        open={Boolean(selectedMemory)}
        memory={selectedMemory}
        person={selectedMemoryPerson}
        participants={selectedMemoryPeople}
        onClose={() => setSelectedMemoryId(null)}
        onDeleted={() => {
          refresh()
          showToast('The moment was removed.')
        }}
        onEdit={() => {
          if (!selectedMemory) return
          setEditingMemoryId(selectedMemory.id)
          setSelectedMemoryId(null)
        }}
        onOpenPerson={(id) => {
          setSelectedMemoryId(null)
          openPerson(id)
        }}
      />

      <MemoryEditSheet
        memory={editingMemory}
        people={people}
        onClose={() => setEditingMemoryId(null)}
        onSaved={() => {
          refresh()
          showToast('The moment was updated.')
        }}
      />
    </>
  )
}
