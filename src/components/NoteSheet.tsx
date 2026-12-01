import { useEffect, useState } from 'react'
import { Loader2, NotebookPen } from 'lucide-react'
import { Sheet } from './Sheet'
import { PeopleMultiPicker } from './PeopleMultiPicker'
import { saveMemory } from '@/lib/memories'
import type { Memory, Person } from '@/types'

interface NoteSheetProps {
  open: boolean
  people: Person[]
  defaultPersonId?: string
  onClose: () => void
  onSaved: (memory: Memory) => void
}

export function NoteSheet({ open, people, defaultPersonId, onClose, onSaved }: NoteSheetProps) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [personIds, setPersonIds] = useState<string[]>(
    defaultPersonId ? [defaultPersonId] : [],
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setTitle('')
    setBody('')
    setPersonIds(defaultPersonId ? [defaultPersonId] : [])
    setBusy(false)
    setError(null)
  }, [open, defaultPersonId])

  async function handleSave() {
    const clean = body.trim()
    if (!clean || busy) return
    setBusy(true)
    setError(null)
    try {
      const memory = await saveMemory({
        personIds,
        type: 'note',
        title: title.trim() || clean.split(/\s+/).slice(0, 7).join(' '),
        summary: clean,
        highlights: [],
        followUps: [],
        tags: [],
      })
      onSaved(memory)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this note.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      eyebrow="Write it down"
      title="A note to keep"
      closable={!busy}
      footer={
        <button
          type="button"
          className="btn btn-primary w-full"
          onClick={handleSave}
          disabled={!body.trim() || busy}
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <NotebookPen size={16} />}
          Save note
        </button>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="field-label" htmlFor="note-title">
            Title <span className="normal-case tracking-normal text-muted/70">(optional)</span>
          </label>
          <input
            id="note-title"
            className="input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="e.g. Likes chamomile tea"
            autoComplete="off"
          />
        </div>
        <div>
          <label className="field-label" htmlFor="note-body">
            What would you like to remember?
          </label>
          <textarea
            id="note-body"
            className="input min-h-[140px]"
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="A detail, a preference, a small thing that matters…"
            autoFocus
          />
        </div>
        <div>
          <span className="field-label">About</span>
          <PeopleMultiPicker
            people={people}
            value={personIds}
            onChange={setPersonIds}
          />
        </div>
        {error && (
          <div className="rounded-2xl border border-coral/25 bg-coral/10 px-4 py-3 text-[12px] text-coral">
            {error}
          </div>
        )}
      </div>
    </Sheet>
  )
}
