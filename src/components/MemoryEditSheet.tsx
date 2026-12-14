import { useEffect, useState } from 'react'
import { Loader2, Pencil } from 'lucide-react'
import { Sheet } from './Sheet'
import { PeopleMultiPicker } from './PeopleMultiPicker'
import { updateMemory } from '@/lib/memories'
import type { Memory, Person } from '@/types'

interface MemoryEditSheetProps {
  memory: Memory | null
  people: Person[]
  onClose: () => void
  onSaved: (memory: Memory) => void
}

export function MemoryEditSheet({ memory, people, onClose, onSaved }: MemoryEditSheetProps) {
  const [title, setTitle] = useState('')
  const [summary, setSummary] = useState('')
  const [transcript, setTranscript] = useState('')
  const [followUps, setFollowUps] = useState('')
  const [tags, setTags] = useState('')
  const [personIds, setPersonIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!memory) return
    setTitle(memory.title)
    setSummary(memory.summary)
    setTranscript(memory.transcript ?? '')
    setFollowUps(memory.followUps.join('\n'))
    setTags(memory.tags.join(', '))
    setPersonIds(memory.personIds ?? (memory.personId ? [memory.personId] : []))
    setBusy(false)
    setError(null)
  }, [memory])

  async function handleSave() {
    if (!memory || !summary.trim() || busy) return
    setBusy(true)
    setError(null)
    try {
      const updated = await updateMemory(
        memory.id,
        {
          title: title.trim() || memory.title,
          summary: summary.trim(),
          transcript: transcript.trim() || undefined,
          followUps: followUps
            .split('\n')
            .map((item) => item.trim())
            .filter(Boolean)
            .slice(0, 6),
          tags: tags
            .split(',')
            .map((tag) => tag.trim().toLowerCase())
            .filter(Boolean)
            .slice(0, 8),
          personIds,
        },
        { expectedUpdatedAt: memory.updatedAt },
      )
      if (!updated) throw new Error('That moment could not be found.')
      onSaved(updated)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this moment.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={Boolean(memory)}
      onClose={onClose}
      eyebrow="Edit moment"
      title={memory?.title}
      closable={!busy}
      footer={
        <button
          type="button"
          className="btn btn-primary w-full"
          onClick={() => void handleSave()}
          disabled={!summary.trim() || busy}
        >
          {busy ? <Loader2 size={16} className="animate-spin" /> : <Pencil size={16} />}
          Save changes
        </button>
      }
    >
      <div className="space-y-4">
        <div>
          <label className="field-label" htmlFor="edit-title">
            Title
          </label>
          <input
            id="edit-title"
            className="input"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            autoComplete="off"
          />
        </div>
        <div>
          <label className="field-label" htmlFor="edit-summary">
            What to remember
          </label>
          <textarea
            id="edit-summary"
            className="input min-h-[120px]"
            value={summary}
            onChange={(event) => setSummary(event.target.value)}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="edit-transcript">
            Full transcript <span className="normal-case tracking-normal text-muted/70">(optional)</span>
          </label>
          <textarea
            id="edit-transcript"
            className="input min-h-[120px]"
            value={transcript}
            onChange={(event) => setTranscript(event.target.value)}
            placeholder="No transcript for this moment."
          />
        </div>
        <div>
          <label className="field-label" htmlFor="edit-followups">
            Remember next time <span className="normal-case tracking-normal text-muted/70">(one per line)</span>
          </label>
          <textarea
            id="edit-followups"
            className="input min-h-[90px]"
            value={followUps}
            onChange={(event) => setFollowUps(event.target.value)}
            placeholder="Ask about the garden…"
          />
        </div>
        <div>
          <label className="field-label" htmlFor="edit-tags">
            Tags <span className="normal-case tracking-normal text-muted/70">(comma separated)</span>
          </label>
          <input
            id="edit-tags"
            className="input"
            value={tags}
            onChange={(event) => setTags(event.target.value)}
            placeholder="garden, family"
            autoComplete="off"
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
