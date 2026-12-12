import { useEffect, useRef, useState } from 'react'
import { Camera, Loader2, Trash2 } from 'lucide-react'
import { Sheet } from './Sheet'
import { Avatar } from './Avatar'
import { RELATIONSHIPS } from '@/lib/constants'
import { createPerson, deletePerson, updatePerson } from '@/lib/people'
import { resizeImageFile } from '@/lib/utils'
import type { Person } from '@/types'

interface PersonFormSheetProps {
  open: boolean
  person?: Person | null
  onClose: () => void
  onSaved: (person: Person) => void
  onDeleted?: (personId: string) => void
}

export function PersonFormSheet({
  open,
  person,
  onClose,
  onSaved,
  onDeleted,
}: PersonFormSheetProps) {
  const [name, setName] = useState('')
  const [relationship, setRelationship] = useState('')
  const [notes, setNotes] = useState('')
  const [prompts, setPrompts] = useState('')
  const [consent, setConsent] = useState(false)
  const [avatar, setAvatar] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement | null>(null)

  const editing = Boolean(person)

  useEffect(() => {
    if (!open) return
    setName(person?.name ?? '')
    setRelationship(person?.relationship ?? '')
    setNotes(person?.notes ?? '')
    setPrompts((person?.prompts ?? []).join('\n'))
    setConsent(Boolean(person?.consentAt))
    setAvatar(person?.avatar)
    setBusy(false)
    setConfirmDelete(false)
    setError(null)
  }, [open, person])

  async function handlePhoto(file: File | undefined) {
    if (!file) return
    try {
      setAvatar(await resizeImageFile(file))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not use that photo.')
    }
  }

  async function handleSave() {
    const clean = name.trim()
    if (!clean || busy) return
    setBusy(true)
    setError(null)
    const cleanPrompts = prompts
      .split(/\n|,/)
      .map((prompt) => prompt.trim())
      .filter(Boolean)
      .slice(0, 6)
    const withdrawConsent = Boolean(person?.consentAt) && !consent
    try {
      const saved = person
        ? await updatePerson(
            person.id,
            {
              name: clean,
              relationship,
              notes,
              prompts: cleanPrompts,
              consentAt: consent ? (person.consentAt ?? Date.now()) : undefined,
              avatar,
            },
            { forgetFaces: withdrawConsent },
          )
        : await createPerson({
            name: clean,
            relationship,
            notes,
            prompts: cleanPrompts,
            consentAt: consent ? Date.now() : undefined,
            avatar,
          })
      if (!saved) throw new Error('That person could not be found.')
      onSaved(saved)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this person.')
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!person || busy) return
    setBusy(true)
    try {
      await deletePerson(person.id)
      onDeleted?.(person.id)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove this person.')
      setBusy(false)
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      eyebrow={editing ? 'Edit person' : 'New person'}
      title={editing ? person?.name : 'Someone you know'}
      closable={!busy}
      footer={
        <div className="space-y-2.5">
          <button
            type="button"
            className="btn btn-primary w-full"
            onClick={handleSave}
            disabled={!name.trim() || busy}
          >
            {busy ? <Loader2 size={16} className="animate-spin" /> : null}
            {editing ? 'Save changes' : 'Add this person'}
          </button>
          {editing &&
            (confirmDelete ? (
              <div className="rounded-2xl border border-coral/25 bg-coral/10 p-3">
                <p className="text-[12px] leading-relaxed text-coral">
                  Remove {person?.name} and everything you have saved with them? This cannot be
                  undone.
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    className="btn btn-danger min-h-10 flex-1 px-4 text-[12px]"
                    onClick={handleDelete}
                    disabled={busy}
                  >
                    Remove
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary min-h-10 flex-1 px-4 text-[12px]"
                    onClick={() => setConfirmDelete(false)}
                    disabled={busy}
                  >
                    Keep
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-ghost w-full text-coral"
                onClick={() => setConfirmDelete(true)}
                disabled={busy}
              >
                <Trash2 size={15} />
                Remove person
              </button>
            ))}
        </div>
      }
    >
      <div className="flex items-center gap-4">
        <Avatar name={name || '?'} src={avatar} size={76} />
        <div>
          <button
            type="button"
            className="btn btn-secondary min-h-10 px-4 text-[12px]"
            onClick={() => fileRef.current?.click()}
          >
            <Camera size={15} />
            {avatar ? 'Change photo' : 'Add a photo'}
          </button>
          <p className="mt-2 text-[12px] text-muted">
            Profile photo only · face memory is added in the mirror
          </p>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              void handlePhoto(event.target.files?.[0])
              event.target.value = ''
            }}
          />
        </div>
      </div>

      <div className="mt-6 space-y-4">
        <div>
          <label className="field-label" htmlFor="person-name">
            Name
          </label>
          <input
            id="person-name"
            className="input"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. their name"
            autoFocus={!editing}
            autoComplete="off"
          />
        </div>
        <div>
          <label className="field-label" htmlFor="person-relationship">
            Relationship
          </label>
          <input
            id="person-relationship"
            className="input"
            value={relationship}
            onChange={(event) => setRelationship(event.target.value)}
            placeholder="e.g. Neighbour, brother, carer…"
            autoComplete="off"
          />
          <div className="mt-2 flex flex-wrap gap-1.5">
            {RELATIONSHIPS.map((option) => (
              <button
                key={option}
                type="button"
                className="chip min-h-8 px-3 py-1 text-[12px]"
                data-active={relationship === option}
                onClick={() => setRelationship(option)}
              >
                {option}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="person-notes">
            A note about them
          </label>
          <textarea
            id="person-notes"
            className="input"
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="Anything that helps you remember them…"
          />
        </div>
        <div>
          <label className="field-label" htmlFor="person-prompts">
            Good things to ask about
          </label>
          <textarea
            id="person-prompts"
            className="input"
            value={prompts}
            onChange={(event) => setPrompts(event.target.value)}
            placeholder={'Her garden, the blue chair, how Dad is doing…\nOne per line, up to six.'}
          />
          <p className="mt-2 text-[12px] leading-relaxed text-muted">
            One of these can appear under their name when the mirror recognizes them.
          </p>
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
              Ask before adding someone. This note stays on your device.
            </span>
            {editing && person?.consentAt && !consent && (
              <span className="mt-1 block text-[12px] text-coral/90">
                Saving removes their saved faces. Their moments stay.
              </span>
            )}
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
