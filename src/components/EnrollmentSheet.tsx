import { useEffect, useState } from 'react'
import { Loader2, Sparkles } from 'lucide-react'
import { Sheet } from './Sheet'
import type { FaceTrack, Person } from '@/types'
import { RELATIONSHIPS } from '@/lib/constants'

interface EnrollmentSheetProps {
  open: boolean
  track: FaceTrack | null
  people: Person[]
  onClose: () => void
  onSave: (name: string, relationship: string, consent: boolean) => Promise<void>
}

export function EnrollmentSheet({ open, track, people, onClose, onSave }: EnrollmentSheetProps) {
  const [name, setName] = useState('')
  const [relationship, setRelationship] = useState('')
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setName('')
      setRelationship('')
      setConsent(false)
      setBusy(false)
      setError(null)
    }
  }, [open, track?.id])

  const existing = people.find(
    (person) => person.name.trim().toLowerCase() === name.trim().toLowerCase(),
  )

  async function handleSave() {
    const clean = name.trim()
    if (!clean || !consent || busy) return
    setBusy(true)
    setError(null)
    try {
      await onSave(clean, relationship, consent)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remember this person.')
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      eyebrow="A new face"
      title="Who is this?"
      closable={!busy}
      footer={
        <div className="space-y-2.5">
          <button
            type="button"
            className="btn btn-primary w-full"
            onClick={handleSave}
            disabled={!name.trim() || !consent || busy}
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
            {existing ? `Add another view of ${existing.name.split(' ')[0]}` : 'Remember this person'}
          </button>
          <button type="button" className="btn btn-ghost w-full" onClick={onClose} disabled={busy}>
            Not now
          </button>
        </div>
      }
    >
      <div className="flex items-center gap-4">
        {track?.thumbnail ? (
          <img
            src={track.thumbnail}
            alt="The new face"
            className="h-[76px] w-[76px] rounded-[22px] border border-line object-cover"
          />
        ) : (
          <div className="h-[76px] w-[76px] rounded-[22px] border border-line bg-white/5" />
        )}
        <div className="min-w-0">
          <p className="text-[13px] leading-relaxed text-cream-dim">
            The mirror noticed someone new. Give them a name, and their face will be remembered on
            this device only.
          </p>
        </div>
      </div>

      <div className="mt-6 space-y-4">
        <div>
          <label className="field-label" htmlFor="enroll-name">
            Their name
          </label>
          <input
            id="enroll-name"
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. their name"
            autoFocus
            autoComplete="off"
            onKeyDown={(event) => {
              if (event.key === 'Enter') void handleSave()
            }}
          />
          {existing && (
            <p className="mt-2 text-[12.5px] leading-relaxed text-teal/80">
              You already know {existing.name}. This adds another view to help recognize them.
            </p>
          )}
        </div>

        <div>
          <span className="field-label">Who are they to you?</span>
          <div className="flex flex-wrap gap-2">
            {RELATIONSHIPS.map((option) => (
              <button
                key={option}
                type="button"
                className="chip"
                data-active={relationship === option}
                onClick={() => setRelationship(relationship === option ? '' : option)}
              >
                {option}
              </button>
            ))}
          </div>
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-white/[0.025] p-3.5">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-[#77e6d1]"
            checked={consent}
            onChange={(event) => setConsent(event.target.checked)}
          />
          <span className="text-[12.5px] leading-relaxed text-cream-dim">
            They know their face is remembered here.
            <span className="mt-0.5 block text-[12px] text-muted">
              Ask before saving a face. This stays on your device.
            </span>
          </span>
        </label>

        {error && (
          <div className="rounded-2xl border border-coral/25 bg-coral/10 px-4 py-3 text-[12px] text-coral">
            {error}
          </div>
        )}
      </div>
    </Sheet>
  )
}
