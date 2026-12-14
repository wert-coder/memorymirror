import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Cloud,
  CloudOff,
  Database,
  Download,
  Info,
  Loader2,
  LockKeyhole,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  type LucideIcon,
} from 'lucide-react'
import { useToast } from '@/components/Toast'
import { useInstallPrompt } from '@/hooks/useInstallPrompt'
import { buildBackup, downloadBackup, importBackup } from '@/lib/backup'
import { clearAllData } from '@/lib/db'
import { clearDemoContent, hasDemoContent, seedDemoData } from '@/lib/demo'
import { listFaces } from '@/lib/faces'
import { checkAIHealth } from '@/lib/ai/llm'
import { APP_VERSION, BUILD_ID, DEFAULT_SETTINGS, STT } from '@/lib/constants'
import { saveSettings } from '@/lib/settings'
import type { AppSettings, HealthResponse, Memory, Person } from '@/types'

interface SettingsProps {
  settings: AppSettings
  people: Person[]
  memories: Memory[]
  onUpdate: (patch: Partial<AppSettings>) => Promise<void>
  onDataChanged: () => void
  onOpenMirror: () => void
}

const MODEL_LABELS = {
  stt: STT.MODELS.WHISPER,
  llm: STT.MODELS.LLAMA,
} as const

export function Settings({
  settings,
  people,
  memories,
  onUpdate,
  onDataChanged,
  onOpenMirror,
}: SettingsProps) {
  const { showToast } = useToast()
  const install = useInstallPrompt()
  const fileRef = useRef<HTMLInputElement | null>(null)

  const [health, setHealth] = useState<HealthResponse | null | undefined>(undefined)
  const [checking, setChecking] = useState(false)
  const [faceCount, setFaceCount] = useState(0)
  const [demo, setDemo] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmErase, setConfirmErase] = useState(false)
  const [showModels, setShowModels] = useState(false)

  useEffect(() => {
    let cancelled = false
    void listFaces().then((faces) => {
      if (!cancelled) setFaceCount(faces.length)
    })
    void hasDemoContent().then((value) => {
      if (!cancelled) setDemo(value)
    })
    return () => {
      cancelled = true
    }
  }, [people, memories])

  useEffect(() => {
    void refreshHealth()
  }, [])

  async function refreshHealth() {
    setChecking(true)
    const result = await checkAIHealth()
    setHealth(result)
    setChecking(false)
  }

  async function handleThreshold(value: number) {
    await onUpdate({ recognitionThreshold: value })
  }

  async function handleExport() {
    setBusy('export')
    try {
      downloadBackup(await buildBackup())
      showToast('Your backup is ready.')
    } catch {
      showToast('Could not build the backup.', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function handleImport(file: File | undefined) {
    if (!file) return
    // Reject before reading: file.text() materialises the whole file, so the
    // size guard inside importBackup is too late to protect a phone.
    if (file.size > 30 * 1024 * 1024) {
      showToast('That backup is too large.', 'error')
      return
    }
    setBusy('import')
    try {
      const text = await file.text()
      await importBackup(text)
      onDataChanged()
      showToast('Your library has been restored.')
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Could not import that backup.', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function handleDemo() {
    setBusy('demo')
    try {
      if (demo) {
        await clearDemoContent()
        setDemo(false)
        showToast('The demo library has been cleared.')
      } else {
        const result = await seedDemoData()
        setDemo(true)
        showToast(`Added ${result.people} people and ${result.memories} memories.`)
      }
      onDataChanged()
    } catch {
      showToast('Could not update the demo library.', 'error')
    } finally {
      setBusy(null)
    }
  }

  async function handleErase() {
    setBusy('erase')
    try {
      await clearAllData()
      await saveSettings({ onboarded: false })
      setConfirmErase(false)
      showToast('Everything has been erased.')
      onDataChanged()
    } catch {
      showToast('Could not erase the data.', 'error')
    } finally {
      setBusy(null)
    }
  }

  const threshold = settings.recognitionThreshold
  const thresholdPercent = Math.round(threshold * 100)
  const sensitivity =
    threshold <= 0.44 ? 'Quick to recognise' : threshold >= 0.57 ? 'Very cautious' : 'Balanced'

  return (
    <div className="page">
      <div className="page-scroll">
        <div className="top-bar items-end">
          <div className="min-w-0 flex-1">
            <div className="eyebrow mb-1.5">Your space</div>
            <h1 className="display text-[30px] leading-none text-cream">Settings</h1>
          </div>
          <span
            className="rounded-full border border-line px-2.5 py-1 text-[11.5px] font-medium tabular-nums text-muted"
            title={`Build ${BUILD_ID}`}
          >
            v{APP_VERSION}
          </span>
        </div>

        <div className="space-y-6 px-5 pb-10">
          <section>
            <SectionLabel icon={Sparkles} title="The memory helper" />
            <div className="card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-2xl border ${
                      health?.ai
                        ? 'border-teal/25 bg-teal/10 text-teal'
                        : 'border-line bg-white/[0.035] text-muted'
                    }`}
                  >
                    {health?.ai ? <Cloud size={18} /> : <CloudOff size={18} />}
                  </span>
                  <div>
                    <div className="text-[13.5px] font-semibold text-cream">
                      {health === undefined
                        ? 'Checking…'
                        : health?.ai
                          ? 'Connected to Cloudflare AI'
                          : 'Quiet local mode'}
                    </div>
                    <div className="mt-0.5 text-[12px] text-muted">
                      {health?.ai
                        ? 'Whisper for listening, Llama for finding the details'
                        : 'Transcription needs the deployed app; summaries stay on-device'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="icon-btn h-9 w-9"
                  onClick={() => void refreshHealth()}
                  disabled={checking}
                  aria-label="Check AI connection"
                >
                  <RefreshCw size={15} className={checking ? 'animate-spin' : ''} />
                </button>
              </div>

              {!health?.ai && (
                <p className="mt-4 rounded-xl bg-white/[0.03] px-3.5 py-3 text-[12px] leading-relaxed text-muted">
                  {health === null
                    ? 'No /api route was found. Recordings still work as notes, and a small on-device helper writes the summary. Deploy with an AI binding to unlock full transcription.'
                    : 'The AI helper is unavailable right now. You can still record, type, and keep notes — everything else works offline.'}
                </p>
              )}

              <button
                type="button"
                className="mt-3 flex items-center gap-1.5 text-[12px] font-medium text-muted transition hover:text-cream-dim"
                onClick={() => setShowModels((value) => !value)}
              >
                <Info size={12} />
                {showModels ? 'Hide model details' : 'Model details'}
              </button>
              {showModels && (
                <div className="mt-2 space-y-1 rounded-xl border border-line bg-night/40 p-3 font-mono text-[11px] leading-relaxed text-muted">
                  <div>stt · {MODEL_LABELS.stt}</div>
                  <div>llm · {MODEL_LABELS.llm}</div>
                  <div>provider · Cloudflare Workers AI</div>
                </div>
              )}
            </div>
          </section>

          <section>
            <SectionLabel icon={ScanFace} title="Recognition" />
            <div className="card p-5">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-[13.5px] font-semibold text-cream">How sure should it be?</div>
                  <p className="mt-1 max-w-[270px] text-[12px] leading-relaxed text-muted">
                    Higher is safer and shows fewer names. Lower recognizes more readily, with more
                    chance of a mix-up.
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-teal/25 bg-teal/10 px-2.5 py-1 text-[12px] font-semibold tabular-nums text-teal">
                  {thresholdPercent}%
                </span>
              </div>
              <input
                className="slider mt-5"
                type="range"
                min={0.35}
                max={0.7}
                step={0.01}
                value={threshold}
                onChange={(event) => void handleThreshold(Number(event.target.value))}
                aria-label="Recognition confidence threshold"
              />
              <div className="mt-2.5 flex items-center justify-between text-[11px] text-muted">
                <span>More willing</span>
                <span className="font-medium text-cream-dim">{sensitivity}</span>
                <span>More cautious</span>
              </div>
              <div className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3.5">
                <span className="text-[12px] text-muted">
                  Default is {Math.round(DEFAULT_SETTINGS.recognitionThreshold * 100)}%
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    className="chip min-h-8 px-3 py-1 text-[12px]"
                    onClick={() => void handleThreshold(DEFAULT_SETTINGS.recognitionThreshold)}
                  >
                    Reset
                  </button>
                  <button
                    type="button"
                    className="chip min-h-8 px-3 py-1 text-[12px]"
                    onClick={onOpenMirror}
                  >
                    Try it
                  </button>
                </div>
              </div>
            </div>
          </section>

          <section>
            <SectionLabel icon={Database} title="Your library" />
            <div className="card overflow-hidden">
              <div className="grid grid-cols-3 divide-x divide-line border-b border-line">
                <div className="px-3 py-4 text-center">
                  <div className="display text-[21px] leading-none text-cream">{people.length}</div>
                  <div className="mt-1.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">
                    People
                  </div>
                </div>
                <div className="px-3 py-4 text-center">
                  <div className="display text-[21px] leading-none text-cream">{memories.length}</div>
                  <div className="mt-1.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">
                    Memories
                  </div>
                </div>
                <div className="px-3 py-4 text-center">
                  <div className="display text-[21px] leading-none text-cream">{faceCount}</div>
                  <div className="mt-1.5 text-[9px] font-semibold uppercase tracking-[0.1em] text-muted">
                    Faces
                  </div>
                </div>
              </div>

              <div className="divide-y divide-line">
                <button
                  type="button"
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-white/[0.025]"
                  onClick={() => void handleExport()}
                  disabled={busy !== null}
                >
                  <Download size={16} className="text-teal" />
                  <span className="flex-1 text-[12.5px] text-cream-dim">Export a backup</span>
                  {busy === 'export' ? (
                    <Loader2 size={14} className="animate-spin text-muted" />
                  ) : (
                    <span className="text-[11.5px] text-muted">JSON</span>
                  )}
                </button>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-white/[0.025]"
                  onClick={() => fileRef.current?.click()}
                  disabled={busy !== null}
                >
                  <Upload size={16} className="text-lilac" />
                  <span className="flex-1 text-[12.5px] text-cream-dim">Restore from a backup</span>
                  {busy === 'import' ? (
                    <Loader2 size={14} className="animate-spin text-muted" />
                  ) : (
                    <span className="text-[11.5px] text-muted">Replaces everything</span>
                  )}
                </button>
                <button
                  type="button"
                  className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-white/[0.025]"
                  onClick={() => void handleDemo()}
                  disabled={busy !== null}
                >
                  <Sparkles size={16} className="text-amber" />
                  <span className="flex-1 text-[12.5px] text-cream-dim">
                    {demo ? 'Clear the demo library' : 'Add the demo library'}
                  </span>
                  {busy === 'demo' ? (
                    <Loader2 size={14} className="animate-spin text-muted" />
                  ) : (
                    <span className="text-[11.5px] text-muted">{demo ? 'Demo' : '4 people'}</span>
                  )}
                </button>
              </div>
            </div>

            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(event) => {
                void handleImport(event.target.files?.[0])
                event.target.value = ''
              }}
            />
          </section>

          <section>
            <SectionLabel icon={Smartphone} title="This device" />
            <div className="card divide-y divide-line overflow-hidden">
              <div className="flex items-center gap-3 px-4 py-3.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-line bg-white/[0.03] text-teal">
                  <ShieldCheck size={16} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[12.5px] font-medium text-cream">
                    {install.installed ? 'Installed as an app' : 'Add to your home screen'}
                  </div>
                  <div className="mt-0.5 text-[12px] text-muted">
                    {install.installed
                      ? 'MemoryMirror opens like any other app.'
                      : install.canInstall
                        ? 'A full-screen app, one tap from your home screen.'
                        : 'Use your browser’s Share menu → Add to Home Screen.'}
                  </div>
                </div>
                {!install.installed && install.canInstall && (
                  <button
                    type="button"
                    className="chip min-h-8 px-3 py-1 text-[12px]"
                    onClick={() => void install.install()}
                  >
                    Install
                  </button>
                )}
                {install.installed && <Check size={16} className="text-teal" />}
              </div>
            </div>
          </section>

          <section>
            <SectionLabel icon={LockKeyhole} title="Privacy & your data" />
            <div className="card space-y-4 p-5">
              <div className="flex gap-3">
                <ShieldCheck size={17} className="mt-0.5 shrink-0 text-teal" />
                <p className="text-[12.5px] leading-relaxed text-muted">
                  Face embeddings, thumbnails, names, notes, and memories are stored in this
                  browser’s IndexedDB. Nothing is synced to an account. Audio is only sent when you
                  record and ask for a transcript.
                </p>
              </div>
              <div className="flex gap-3">
                <Database size={17} className="mt-0.5 shrink-0 text-lilac" />
                <p className="text-[12.5px] leading-relaxed text-muted">
                  Clearing your browser data or this site’s storage removes everything. Export a
                  backup first if you want to keep it.
                </p>
              </div>
              <div className="flex gap-3">
                <Cloud size={17} className="mt-0.5 shrink-0 text-teal" />
                <p className="text-[12.5px] leading-relaxed text-muted">
                  When you record, the audio goes to Cloudflare Workers AI to be transcribed and is
                  not stored there. Live captions are not used. Nothing records in the background.
                </p>
              </div>
              <div className="flex gap-3">
                <ShieldCheck size={17} className="mt-0.5 shrink-0 text-amber" />
                <p className="text-[12.5px] leading-relaxed text-muted">
                  Only record with everyone’s knowledge. A chime sounds when recording starts and
                  stops, and there is no covert mode. Ask before adding someone’s face.
                </p>
              </div>

              {confirmErase ? (
                <div className="rounded-2xl border border-coral/25 bg-coral/10 p-3.5">
                  <p className="text-[12px] leading-relaxed text-coral">
                    Erase every person, face, memory, and setting from this device? This cannot be
                    undone.
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      className="btn btn-danger min-h-10 flex-1 text-[12px]"
                      onClick={() => void handleErase()}
                      disabled={busy !== null}
                    >
                      {busy === 'erase' ? <Loader2 size={14} className="animate-spin" /> : 'Erase'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary min-h-10 flex-1 text-[12px]"
                      onClick={() => setConfirmErase(false)}
                      disabled={busy !== null}
                    >
                      Keep everything
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="btn btn-ghost w-full justify-start px-0 text-[12px] text-coral"
                  onClick={() => setConfirmErase(true)}
                >
                  <Trash2 size={15} />
                  Erase all data on this device
                </button>
              )}
            </div>
          </section>

          <footer className="pb-4 text-center">
            <div className="display text-[18px] text-cream/80">MemoryMirror</div>
            <p className="mt-1 text-[12px] leading-relaxed text-muted">
              A quiet companion, built for the people you love.
            </p>
            <p className="mt-2 text-[11px] text-muted/60">
              v{APP_VERSION} · build {BUILD_ID} · local-first · no account
            </p>
            <p className="mx-auto mt-3 max-w-[300px] text-[11px] leading-relaxed text-muted/60">
              A memory aid, not a medical device. It does not diagnose or treat memory loss.
            </p>
          </footer>
        </div>
      </div>
    </div>
  )
}

function SectionLabel({ icon: Icon, title }: { icon: LucideIcon; title: string }) {
  return (
    <h2 className="eyebrow mb-2.5 flex items-center gap-1.5 px-1">
      <Icon size={12} strokeWidth={2} />
      {title}
    </h2>
  )
}
