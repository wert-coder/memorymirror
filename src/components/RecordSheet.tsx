import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AudioLines,
  Loader2,
  Mic,
  RotateCcw,
  Sparkles,
  Square,
  Type,
  X,
} from 'lucide-react'
import { Sheet } from './Sheet'
import { PersonPicker } from './PersonPicker'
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

interface BrowserSpeechRecognition extends EventTarget {
  continuous: boolean
  interimResults: boolean
  lang: string
  start(): void
  stop(): void
  abort(): void
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onerror: ((event: SpeechRecognitionErrorEvent) => void) | null
  onend: (() => void) | null
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition

function getSpeechCtor(): SpeechRecognitionCtor | null {
  const scope = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor
    webkitSpeechRecognition?: SpeechRecognitionCtor
  }
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null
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
  const [liveText, setLiveText] = useState('')
  const [personId, setPersonId] = useState<string | undefined>(defaultPersonId)
  const [duration, setDuration] = useState(0)
  const [level, setLevel] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [speechSupported] = useState(() => Boolean(getSpeechCtor()))

  const openRef = useRef(open)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const audioContextRef = useRef<AudioContext | null>(null)
  const analyserTimerRef = useRef<number | undefined>(undefined)
  const durationTimerRef = useRef<number | undefined>(undefined)
  const speechRef = useRef<BrowserSpeechRecognition | null>(null)
  const wantsSpeechRef = useRef(false)
  const liveFinalRef = useRef('')
  const liveInterimRef = useRef('')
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

  const stopSpeech = useCallback(() => {
    wantsSpeechRef.current = false
    if (speechRef.current) {
      try {
        speechRef.current.stop()
      } catch {
        // already stopped
      }
      speechRef.current = null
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
    stopSpeech()
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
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
  }, [stopAnalyser, stopSpeech, stopStream])

  useEffect(() => {
    if (!open) {
      cleanup()
      return
    }
    setStep('idle')
    setTranscript('')
    setLiveText('')
    setError(null)
    setPersonId(defaultPersonId)
    setDuration(0)
    liveFinalRef.current = ''
    liveInterimRef.current = ''
  }, [open, defaultPersonId, cleanup])

  useEffect(() => () => cleanup(), [cleanup])

  const startSpeech = useCallback(() => {
    const Ctor = getSpeechCtor()
    if (!Ctor) return

    const recognition = new Ctor()
    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = STT.LANG
    wantsSpeechRef.current = true

    recognition.onresult = (event) => {
      let finalText = ''
      let interimText = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        const text = result[0]?.transcript ?? ''
        if (result.isFinal) finalText += ` ${text}`
        else interimText += ` ${text}`
      }
      if (finalText.trim()) {
        liveFinalRef.current = `${liveFinalRef.current} ${finalText}`.trim()
      }
      liveInterimRef.current = interimText.trim()
      setLiveText(`${liveFinalRef.current} ${liveInterimRef.current}`.trim())
    }

    recognition.onerror = (event) => {
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        console.warn('[record] live speech error', event.error)
      }
    }

    recognition.onend = () => {
      if (!wantsSpeechRef.current) return
      window.setTimeout(() => {
        if (!wantsSpeechRef.current) return
        try {
          recognition.start()
        } catch {
          // ignore restart races
        }
      }, 220)
    }

    try {
      recognition.start()
      speechRef.current = recognition
    } catch {
      // Web Speech may be unavailable despite the constructor existing.
    }
  }, [])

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
    setLiveText('')
    setDuration(0)
    liveFinalRef.current = ''
    liveInterimRef.current = ''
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

    chunksRef.current = []
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data)
    }
    recorder.onerror = () => {
      setError('The recording stopped unexpectedly.')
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
    startSpeech()

    durationTimerRef.current = window.setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current
      setDuration(Math.floor(elapsed / 1000))
      if (elapsed >= STT.MAX_DURATION_MS) {
        void stopAndTranscribeRef.current()
      }
    }, 250)
    setStep('recording')
  }, [startAnalyser, startSpeech, stopStream])

  const stopAndTranscribe = useCallback(async () => {
    if (stoppingRef.current) return
    if (!recorderRef.current) {
      setStep('idle')
      setError('The microphone did not start. Please try again.')
      return
    }
    stoppingRef.current = true
    window.clearInterval(durationTimerRef.current)
    durationTimerRef.current = undefined
    stopSpeech()
    stopAnalyser()
    setStep('transcribing')

    const recorder = recorderRef.current
    const chunks = await new Promise<Blob>((resolve) => {
      if (!recorder || recorder.state === 'inactive') {
        resolve(new Blob(chunksRef.current, { type: recorder?.mimeType || 'audio/webm' }))
        return
      }
      recorder.onstop = () => {
        resolve(new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' }))
      }
      try {
        recorder.stop()
      } catch {
        resolve(new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' }))
      }
    })

    recorderRef.current = null
    stopStream()
    setDuration(0)

    try {
      const result = await transcribeAudio(chunks)
      if (!openRef.current) return
      setTranscript(result.text)
      setError(null)
      setStep('review')
    } catch (err) {
      if (!openRef.current) return
      const fallback = liveFinalRef.current.trim()
      const message = err instanceof Error ? err.message : 'Transcription failed.'
      if (fallback) {
        setTranscript(fallback)
        setError(`${message} The live transcript was kept — please check it.`)
      } else {
        setTranscript('')
        setError(`${message} You can type what you remember above.`)
      }
      setStep('review')
    } finally {
      stoppingRef.current = false
    }
  }, [stopAnalyser, stopSpeech, stopStream])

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
    const person = people.find((item) => item.id === personId)

    try {
      const extraction = await extractMemory(clean, person?.name)
      const memory = await saveMemory({
        personId,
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
    setLiveText('')
  }

  const person = people.find((item) => item.id === personId)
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
          <PersonPicker
            people={people}
            value={personId}
            onChange={(value) => setPersonId(value)}
          />

          <div className="flex flex-col items-center py-8">
            <button
              type="button"
              className="recorder-orb"
              onClick={() => void startRecording()}
              aria-label="Start recording"
            >
              <Mic size={34} strokeWidth={1.7} className="recorder-orb-icon" />
            </button>
            <p className="mt-4 text-[12.5px] text-cream-dim">Tap to start recording</p>
            <p className="mt-1 text-[10.5px] text-muted">
              Up to {STT.MAX_DURATION_MS / 60_000} minutes · saved on this device
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="divider flex-1" />
            <span className="text-[10px] uppercase tracking-[0.16em] text-muted">or</span>
            <div className="divider flex-1" />
          </div>

          <button type="button" className="btn btn-secondary mt-4 w-full" onClick={startTyping}>
            <Type size={15} />
            Type it instead
          </button>

          <p className="mt-5 text-center text-[10.5px] leading-relaxed text-muted">
            Audio is sent only for transcription. Your memories and face data stay in this browser.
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
          <div className="mt-2 flex items-center gap-2 text-[11px] font-medium text-coral">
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
            {liveText || (
              <span className="text-muted">
                {speechSupported
                  ? 'Speak naturally. The words will appear here.'
                  : 'Your recording will be transcribed when you stop.'}
              </span>
            )}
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
          <PersonPicker
            people={people}
            value={personId}
            onChange={(value) => setPersonId(value)}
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
            <p className="mt-2 text-[10.5px] text-muted">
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

      {step === 'idle' && speechSupported && (
        <div className="mt-4 flex items-center justify-center gap-1.5 text-[10px] text-muted/70">
          <AudioLines size={12} />
          Live caption preview is on
        </div>
      )}
    </Sheet>
  )
}
