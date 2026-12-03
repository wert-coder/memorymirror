import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, Mic, RotateCcw, Sparkles, Square, Type, X } from 'lucide-react'
import { Sheet } from './Sheet'
import { PeopleMultiPicker } from './PeopleMultiPicker'
import { transcribeAudio } from '@/lib/ai/stt'
import { extractMemory } from '@/lib/ai/llm'
import { saveMemory } from '@/lib/memories'
import { STT, MIC_ERRORS } from '@/lib/constants'
import { formatDuration } from '@/lib/utils'
import type { Memory, Person } from '@/types'

type Step = 'idle' | 'starting' | 'recording' | 'transcribing' | 'review' | 'saving'

interface RecordSheetProps {
  open: boolean
  people: Person[]
  defaultPersonId?: string
  onClose: () => void
  onSaved: (memory: Memory, note?: string) => void
}

/** A soft, audible cue so people nearby know when recording starts and stops. */
function playCue(kind: 'start' | 'stop') {
  try {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return
    const context = new Ctor()
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    const now = context.currentTime
    oscillator.type = 'sine'
    oscillator.frequency.value = kind === 'start' ? 660 : 440
    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(now)
    oscillator.stop(now + 0.2)
    window.setTimeout(() => void context.close().catch(() => undefined), 450)
  } catch {
    // The cue is helpful, but recording still works without it.
  }
  try {
    navigator.vibrate?.(kind === 'start' ? [30, 40, 30] : 40)
  } catch {
    // Vibration is optional.
  }
}

function pickMimeType(): string | undefined {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ]
  return candidates.find((type) => {
    try {
      return MediaRecorder.isTypeSupported(type)
    } catch {
      return false
    }
  })
}

export function RecordSheet({
  open,
  people,
  defaultPersonId,
  onClose,
  onSaved,
}: RecordSheetProps) {
  const [step, setStep] = useState<Step>('idle')
  const [transcript, setTranscript] = useState('')
  const [personIds, setPersonIds] = useState<string[]>(
    defaultPersonId ? [defaultPersonId] : [],
  )
  const [duration, setDuration] = useState(0)
  const [level, setLevel] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [consent, setConsent] = useState(false)

  const openRef = useRef(open)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const audioContextRef = useRef<AudioContext | null>(null)
  const analyserTimerRef = useRef<number | undefined>(undefined)
  const durationTimerRef = useRef<number | undefined>(undefined)
  const startTimeRef = useRef(0)
  const stoppingRef = useRef(false)
  const sessionRef = useRef(0)

  useEffect(() => {
    openRef.current = open
  }, [open])

  const stopAnalyser = useCallback(() => {
    window.clearInterval(analyserTimerRef.current)
    analyserTimerRef.current = undefined
    setLevel(0)
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => undefined)
      audioContextRef.current = null
    }
  }, [])

  const stopStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
  }, [])

  const cleanup = useCallback(() => {
    sessionRef.current += 1
    window.clearInterval(durationTimerRef.current)
    durationTimerRef.current = undefined
    stopAnalyser()
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      // Closing or cancelling also ends the recording; give the same audible
      // stop cue as the Stop button so people nearby know it has finished.
      playCue('stop')
      try {
        recorderRef.current.stop()
      } catch {
        // already stopped
      }
    }
    recorderRef.current = null
    stopStream()
    chunksRef.current = []
    stoppingRef.current = false
    setLevel(0)
    setDuration(0)
  }, [stopAnalyser, stopStream])

  useEffect(() => {
    if (!open) {
      cleanup()
      return
    }
    setStep('idle')
    setTranscript('')
    setError(null)
    setPersonIds(defaultPersonId ? [defaultPersonId] : [])
    setDuration(0)
    setConsent(false)
  }, [open, defaultPersonId, cleanup])

  useEffect(() => () => cleanup(), [cleanup])

  const startAnalyser = useCallback((media: MediaStream) => {
    try {
      const AudioContextCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioContextCtor) return
      const context = new AudioContextCtor()
      const source = context.createMediaStreamSource(media)
      const analyser = context.createAnalyser()
      analyser.fftSize = 512
      source.connect(analyser)
      audioContextRef.current = context
      const data = new Uint8Array(analyser.fftSize)

      analyserTimerRef.current = window.setInterval(() => {
        analyser.getByteTimeDomainData(data)
        let sum = 0
        for (let i = 0; i < data.length; i++) {
          const value = (data[i] - 128) / 128
          sum += value * value
        }
        const rms = Math.sqrt(sum / data.length)
        setLevel(Math.min(1, rms * 5))
      }, 100)
    } catch {
      // A waveform is nice-to-have; recording still works without it.
    }
  }, [])

  const startRecording = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Audio recording is not supported on this device.')
      return
    }

    const session = ++sessionRef.current
    setError(null)
    setTranscript('')
    setDuration(0)
    setStep('starting')

    let media: MediaStream
    try {
      media = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      })
    } catch (err) {
      if (session === sessionRef.current) {
        const name = err instanceof DOMException ? err.name : ''
        setStep('idle')
        setError(MIC_ERRORS[name] ?? 'Could not start the microphone. Please try again.')
      }
      return
    }

    // The sheet may have closed (or been reopened) while the permission prompt was up.
    if (!openRef.current || session !== sessionRef.current) {
      media.getTracks().forEach((track) => track.stop())
      return
    }

    streamRef.current = media
    const mimeType = pickMimeType()
    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(media, mimeType ? { mimeType } : undefined)
    } catch {
      stopStream()
      setStep('idle')
      setError('This browser cannot record audio in a supported format.')
      return
    }

    // Keep this recording's chunks separate from any previous recorder that
    // may still deliver its final data event after being cancelled.
    const chunks: Blob[] = []
    chunksRef.current = chunks
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0 && chunksRef.current === chunks) chunks.push(event.data)
    }
    recorder.onerror = () => {
      if (session === sessionRef.current) setError('The recording stopped unexpectedly.')
    }
    try {
      recorder.start(1000)
    } catch {
      stopStream()
      setStep('idle')
      setError('The microphone could not start recording. Please try again.')
      return
    }

    if (!openRef.current || session !== sessionRef.current) {
      try {
        recorder.stop()
      } catch {
        // already stopped
      }
      stopStream()
      return
    }

    recorderRef.current = recorder
    startTimeRef.current = Date.now()
    startAnalyser(media)
    playCue('start')

    durationTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current
      setDuration(Math.floor(elapsed / 1000))
      if (elapsed >= STT.MAX_DURATION_MS) {
        void stopAndTranscribeRef.current()
      }
    }, 250)
    setStep('recording')
  }, [startAnalyser, stopStream])

  const stopAndTranscribe = useCallback(async () => {
    if (stoppingRef.current) return
    if (!recorderRef.current) {
      setStep('idle')
      setError('The microphone did not start. Please try again.')
      return
    }
    const session = sessionRef.current
    stoppingRef.current = true
    window.clearInterval(durationTimerRef.current)
    durationTimerRef.current = undefined
    stopAnalyser()
    playCue('stop')
    setStep('transcribing')

    const recorder = recorderRef.current
    const chunks = chunksRef.current
    const blob = await new Promise<Blob>((resolve) => {
      if (!recorder || recorder.state === 'inactive') {
        resolve(new Blob(chunks, { type: recorder?.mimeType || 'audio/webm' }))
        return
      }
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }))
      }
      try {
        recorder.stop()
      } catch {
        resolve(new Blob(chunks, { type: recorder.mimeType || 'audio/webm' }))
      }
    })

    recorderRef.current = null
    if (chunksRef.current === chunks) chunksRef.current = []
    stopStream()
    setDuration(0)

    try {
      const result = await transcribeAudio(blob)
      // The sheet may have been closed and reopened while Whisper was working.
      if (session !== sessionRef.current || !openRef.current) return
      setTranscript(result.text)
      setError(null)
      setStep('review')
    } catch (err) {
      if (session !== sessionRef.current || !openRef.current) return
      const message = err instanceof Error ? err.message : 'Transcription failed.'
      setTranscript('')
      setError(`${message} You can type what you remember instead.`)
      setStep('review')
    } finally {
      if (session === sessionRef.current) stoppingRef.current = false
    }
  }, [stopAnalyser, stopStream])

  const stopAndTranscribeRef = useRef(stopAndTranscribe)
  useEffect(() => {
    stopAndTranscribeRef.current = stopAndTranscribe
  }, [stopAndTranscribe])

  const handleClose = useCallback(() => {
    cleanup()
    onClose()
  }, [cleanup, onClose])

  async function handleSave() {
    const clean = transcript.trim()
    if (!clean || step === 'saving') return
    setStep('saving')
    setError(null)
    const selected = people.filter((item) => personIds.includes(item.id))
    const names = selected.map((item) => item.name).join(', ')

    try {
      const extraction = await extractMemory(clean, names || undefined)
      const memory = await saveMemory({
        personIds,
        type: 'conversation',
        title: extraction.data.title,
        summary: extraction.data.summary,
        transcript: clean,
        highlights: extraction.data.highlights,
        followUps: extraction.data.followUps,
        tags: extraction.data.tags,
      })
      cleanup()
      onSaved(memory, extraction.warning)
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this memory.')
      setStep('review')
    }
  }

  function startTyping() {
    setStep('review')
    setError(null)
    setTranscript('')
  }

  const person = people.find((item) => item.id === personIds[0])
  const isBusy = step === 'transcribing' || step === 'saving'

  return (
    <Sheet
      open={open}
      onClose={handleClose}
      closable={step !== 'saving'}
      eyebrow={
        step === 'idle'
          ? 'New memory'
          : step === 'starting'
            ? 'One moment'
            : step === 'recording'
              ? 'Listening'
              : step === 'transcribing'
                ? 'One moment'
                : step === 'saving'
                  ? 'Keeping this'
                  : 'Review'
      }
      title={
        step === 'idle'
          ? 'What would you like to remember?'
          : step === 'starting'
            ? 'Opening the microphone…'
            : step === 'recording'
              ? person
                ? `A moment with ${person.name.split(' ')[0]}`
                : 'Speak naturally'
              : step === 'transcribing'
                ? 'Listening back…'
                : step === 'saving'
                  ? 'Finding the moments…'
                  : 'Does this look right?'
      }
    >
      {step === 'idle' && (
        <div>
          <PeopleMultiPicker
            people={people}
            value={personIds}
            onChange={setPersonIds}
          />

          <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-white/[0.025] p-3.5">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 accent-[#77e6d1]"
              checked={consent}
              onChange={(event) => setConsent(event.target.checked)}
            />
            <span className="text-[12px] leading-relaxed text-cream-dim">
              Everyone here knows this may be recorded.
              <span className="mt-0.5 block text-[12px] text-muted">
                Ask before you tap. A chime sounds when recording starts and stops.
              </span>
            </span>
          </label>

          <div className="flex flex-col items-center py-7">
            <button
              type="button"
              className="recorder-orb disabled:cursor-not-allowed disabled:opacity-40"
              onClick={() => void startRecording()}
              disabled={!consent}
              aria-label="Start recording"
            >
              <Mic size={34} strokeWidth={1.7} className="recorder-orb-icon" />
            </button>
            <p className="mt-4 text-[12.5px] text-cream-dim">
              {consent ? 'Tap to start recording' : 'Confirm above to start'}
            </p>
            <p className="mt-1 text-[12px] text-muted">
              Up to {STT.MAX_DURATION_MS / 60_000} minutes · saved on this device
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="divider flex-1" />
            <span className="text-[11.5px] uppercase tracking-[0.16em] text-muted">or</span>
            <div className="divider flex-1" />
          </div>

          <button type="button" className="btn btn-secondary mt-4 w-full" onClick={startTyping}>
            <Type size={15} />
            Type it instead
          </button>

          <p className="mt-5 text-center text-[12px] leading-relaxed text-muted">
            Nothing records in the background. When you stop, the audio goes to Cloudflare to be
            transcribed and is not saved there. Memories and face data stay in this browser.
          </p>

          {error && (
            <div className="mt-4 rounded-2xl border border-coral/25 bg-coral/10 px-4 py-3 text-[12px] leading-relaxed text-coral">
              {error}
            </div>
          )}
        </div>
      )}

      {step === 'starting' && (
        <div className="flex flex-col items-center py-10">
          <Loader2 size={28} className="animate-spin text-teal" />
          <p className="mt-5 text-[12.5px] text-cream-dim">
            If your browser asks, allow the microphone.
          </p>
          <button
            type="button"
            className="btn btn-ghost mt-5 min-h-9 px-4 text-[12px] text-muted"
            onClick={handleClose}
          >
            Cancel
          </button>
        </div>
      )}

      {step === 'recording' && (
        <div className="flex flex-col items-center">
          <div className="display text-[56px] tabular-nums leading-none text-cream">
            {formatDuration(duration)}
          </div>
          <div className="mt-2 flex items-center gap-2 text-[12px] font-medium text-coral">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-coral" />
            Recording
          </div>

          <div className="waveform mt-6" aria-hidden="true">
            {Array.from({ length: 29 }, (_, index) => {
              const shape = 0.35 + Math.abs(Math.sin(index * 1.7)) * 0.65
              return (
                <span
                  key={index}
                  style={{ height: `${4 + level * 38 * shape}px`, opacity: 0.5 + level * 0.5 }}
                />
              )
            })}
          </div>

          <div className="transcript-box mt-5 w-full text-center">
            <span className="text-cream-dim">
              Recording in the open. Stop when the conversation is done.
            </span>
            <span className="mt-1.5 block text-[12px] text-muted">
              Audio is sent to Cloudflare only when you stop.
            </span>
          </div>

          <button
            type="button"
            className="recorder-orb is-recording mt-7"
            onClick={() => void stopAndTranscribe()}
            aria-label="Stop recording"
          >
            <Square size={26} fill="currentColor" className="recorder-orb-icon" />
          </button>
          <button
            type="button"
            className="btn btn-ghost mt-3 min-h-9 px-4 text-[12px] text-muted"
            onClick={handleClose}
          >
            Cancel
          </button>
        </div>
      )}

      {isBusy && (
        <div className="flex flex-col items-center py-10">
          <div className="relative mb-6 flex h-20 w-20 items-center justify-center">
            <div className="absolute inset-0 rounded-full border border-teal/20" />
            <div className="absolute inset-2 rounded-full border border-lilac/20" />
            <Loader2 size={28} className="animate-spin text-teal" />
          </div>
          <p className="text-[12.5px] text-muted">
            {step === 'transcribing'
              ? 'This usually takes a few seconds.'
              : 'Keeping the details that matter, leaving the rest.'}
          </p>
        </div>
      )}

      {step === 'review' && (
        <div>
          <PeopleMultiPicker
            people={people}
            value={personIds}
            onChange={setPersonIds}
          />

          <div className="mt-4">
            <label className="field-label" htmlFor="record-transcript">
              Transcript
            </label>
            <textarea
              id="record-transcript"
              className="input min-h-[160px]"
              value={transcript}
              onChange={(event) => setTranscript(event.target.value)}
              placeholder="Type what you remember…"
              autoFocus
            />
            <p className="mt-2 text-[12px] text-muted">
              {transcript.trim().split(/\s+/).filter(Boolean).length} words · you can edit anything
              that was misheard
            </p>
          </div>

          {error && (
            <div className="mt-4 rounded-2xl border border-amber/25 bg-amber/10 px-4 py-3 text-[12px] leading-relaxed text-[#f5d9a8]">
              {error}
            </div>
          )}

          <div className="mt-6 space-y-2.5">
            <button
              type="button"
              className="btn btn-primary w-full"
              onClick={() => void handleSave()}
              disabled={!transcript.trim() || isBusy}
            >
              <Sparkles size={16} />
              Save this memory
            </button>
            <div className="flex gap-2">
              <button
                type="button"
                className="btn btn-secondary flex-1 text-[12px]"
                onClick={() => {
                  setStep('idle')
                  setTranscript('')
                  setError(null)
                }}
              >
                <RotateCcw size={14} />
                Re-record
              </button>
              <button
                type="button"
                className="btn btn-ghost flex-1 text-[12px]"
                onClick={handleClose}
              >
                <X size={14} />
                Discard
              </button>
            </div>
          </div>
        </div>
      )}
    </Sheet>
  )
}
