import { useState } from 'react'
import { ArrowRight, HeartHandshake, Loader2, LockKeyhole, ScanFace, Sparkles } from 'lucide-react'
import { Logo, Wordmark } from '@/components/Logo'
import { APP_TAGLINE } from '@/lib/constants'

interface WelcomeProps {
  onBegin: (mode: 'fresh' | 'demo') => Promise<void>
}

const features = [
  {
    icon: ScanFace,
    title: 'Faces, gently remembered',
    body: 'When someone familiar is in front of you, their name and a small detail can appear — without them having to explain.',
  },
  {
    icon: HeartHandshake,
    title: 'The parts worth keeping',
    body: 'Record a conversation or write a note. MemoryMirror finds the details that matter and lets the rest go.',
  },
  {
    icon: LockKeyhole,
    title: 'Yours alone',
    body: 'Face data and memories stay in this browser. Audio is only sent when you ask for a transcription.',
  },
] as const

export function Welcome({ onBegin }: WelcomeProps) {
  const [busy, setBusy] = useState<'fresh' | 'demo' | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function begin(mode: 'fresh' | 'demo') {
    if (busy) return
    setBusy(mode)
    setError(null)
    try {
      await onBegin(mode)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
      setBusy(null)
    }
  }

  return (
    <div className="welcome">
      <div className="welcome-orbit" aria-hidden="true" />

      <header className="relative shrink-0">
        <Wordmark />
      </header>

      <div className="relative mt-9 shrink-0">
        <div className="eyebrow mb-3.5 flex items-center gap-2 text-teal/80">
          <span className="h-1 w-1 rounded-full bg-teal" />
          A quiet memory companion
        </div>
        <h1 className="display max-w-[340px] text-[40px] leading-[0.99] tracking-[-0.045em] text-cream">
          Keep the people you love close.
        </h1>
        <p className="mt-4 max-w-[324px] text-[13.5px] leading-relaxed text-cream-dim">
          Remember familiar faces, hold on to conversations, and keep the small things that make
          someone who they are.
        </p>
      </div>

      <div className="relative mx-auto my-7 h-[156px] w-[156px] shrink-0" aria-hidden="true">
        <div className="absolute inset-0 rounded-full border border-teal/20" />
        <div className="absolute inset-4 rounded-full border border-cream/10" />
        <div className="absolute inset-8 rounded-full border border-lilac/15" />
        <div className="absolute inset-10 rounded-full bg-gradient-to-br from-teal/25 via-lilac/15 to-coral/20 blur-md" />
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="flex h-[88px] w-[88px] items-center justify-center rounded-full border border-white/10 bg-night/70 shadow-[0_0_50px_-8px_rgba(119,230,209,0.35)] backdrop-blur">
            <Logo size={64} />
          </div>
        </div>
        <span className="absolute -left-1 top-1/2 h-2 w-2 rounded-full bg-teal shadow-[0_0_12px_rgba(119,230,209,0.9)]" />
        <span className="absolute -right-1 top-9 h-1.5 w-1.5 rounded-full bg-coral shadow-[0_0_10px_rgba(255,157,138,0.9)]" />
        <span className="absolute bottom-2 left-10 h-1.5 w-1.5 rounded-full bg-lilac shadow-[0_0_10px_rgba(201,184,255,0.9)]" />
      </div>

      <div className="relative shrink-0 space-y-2.5">
        <button
          type="button"
          className="btn btn-primary w-full"
          onClick={() => void begin('fresh')}
          disabled={busy !== null}
        >
          {busy === 'fresh' ? (
            <Loader2 size={16} className="animate-spin" />
          ) : (
            <Sparkles size={16} />
          )}
          Begin
          <ArrowRight size={16} className="opacity-60" />
        </button>
        <button
          type="button"
          className="btn btn-secondary w-full"
          onClick={() => void begin('demo')}
          disabled={busy !== null}
        >
          {busy === 'demo' ? <Loader2 size={16} className="animate-spin" /> : null}
          Explore with the demo library
        </button>
        {error && (
          <p className="rounded-2xl border border-coral/25 bg-coral/10 px-4 py-3 text-[12px] text-coral">
            {error}
          </p>
        )}
        <p className="pt-1.5 text-center text-[12px] leading-relaxed text-muted/80">
          {APP_TAGLINE} No account. No cloud library. Just yours.
        </p>
      </div>

      <div className="relative mt-8 shrink-0 border-t border-line pt-3">
        <div className="eyebrow py-2">What it remembers</div>
        {features.map((feature) => {
          const Icon = feature.icon
          return (
            <div className="feature-row" key={feature.title}>
              <div className="feature-icon">
                <Icon size={17} strokeWidth={1.8} />
              </div>
              <div>
                <h3 className="text-[13px] font-semibold tracking-[-0.01em] text-cream">
                  {feature.title}
                </h3>
                <p className="mt-0.5 text-[12.5px] leading-relaxed text-muted">{feature.body}</p>
              </div>
            </div>
          )
        })}
        <p className="pt-3 text-center text-[11px] leading-relaxed text-muted/70">
          A memory aid, not a medical device. It does not diagnose or treat memory loss.
        </p>
      </div>
    </div>
  )
}
