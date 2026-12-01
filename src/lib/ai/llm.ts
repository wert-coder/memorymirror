import { STT } from '@/lib/constants'
import type { ExtractedMemory, HealthResponse } from '@/types'

const SYSTEM_PROMPT = `You help a memory companion app preserve the important parts of a conversation.
Read the transcript and reply with JSON only — no markdown, no code fences, no commentary.

{
  "title": "3-6 word title for this moment",
  "summary": "2-3 warm, factual sentences in the third person",
  "highlights": ["a memorable detail, quote, or feeling (max 3)"],
  "followUps": ["something to remember or do next time (max 3)"],
  "tags": ["1-3 short lowercase tags"]
}

Rules:
- Never invent details that are not in the transcript.
- Keep names exactly as written.
- If the transcript is very short, still write a gentle one-sentence summary.
- followUps should be practical: calls to make, questions to ask, things to bring.
- Output valid JSON only.`

interface LlmResponse {
  success: boolean
  data?: { text: string }
  error?: string
}

interface ExtractionResult {
  data: ExtractedMemory
  usedAI: boolean
  warning?: string
}

function clampList(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return []
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, max)
}

function parseJson(text: string): Record<string, unknown> | null {
  const cleaned = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')

  try {
    return JSON.parse(cleaned) as Record<string, unknown>
  } catch {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>
      } catch {
        return null
      }
    }
    return null
  }
}

export async function extractMemory(
  transcript: string,
  personName?: string,
): Promise<ExtractionResult> {
  const clean = transcript.trim()
  if (clean.length < 8) {
    return { data: localExtract(clean, personName), usedAI: false }
  }

  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 60_000)

    const response = await fetch('/api/llm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          {
            role: 'user',
            content: `Person: ${personName || 'someone'}\nTranscript:\n${clean}`,
          },
        ],
        temperature: 0.25,
        max_tokens: 700,
      }),
      signal: controller.signal,
    })
    clearTimeout(timeout)

    let body: LlmResponse | null = null
    try {
      body = (await response.json()) as LlmResponse
    } catch {
      // handled below
    }

    if (!response.ok || !body?.success || !body.data?.text) {
      return {
        data: localExtract(clean, personName),
        usedAI: false,
        warning: body?.error ?? 'The AI helper is unavailable, so a simple summary was kept.',
      }
    }

    const parsed = parseJson(body.data.text)
    if (!parsed) {
      return {
        data: localExtract(clean, personName),
        usedAI: false,
        warning: 'The AI reply could not be read, so a simple summary was kept.',
      }
    }

    const summary =
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim()
        : localExtract(clean, personName).summary

    const data: ExtractedMemory = {
      title:
        typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title.trim().slice(0, 80)
          : localExtract(clean, personName).title,
      summary,
      highlights: clampList(parsed.highlights, 3),
      followUps: clampList(parsed.followUps, 3),
      tags: clampList(parsed.tags, 3).map((tag) => tag.toLowerCase()),
    }
    return { data, usedAI: true }
  } catch {
    return {
      data: localExtract(clean, personName),
      usedAI: false,
      warning: 'The AI helper is offline, so a simple summary was kept.',
    }
  }
}

export async function checkAIHealth(): Promise<HealthResponse | null> {
  try {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 8000)
    const response = await fetch('/api/health', { signal: controller.signal })
    clearTimeout(timeout)
    if (!response.ok) return null
    return (await response.json()) as HealthResponse
  } catch {
    return null
  }
}

const FUTURE_HINTS = [
  'need to',
  'should',
  'remind',
  "don't forget",
  'tomorrow',
  'next week',
  'next time',
  'call ',
  'bring ',
  'ask ',
  'remember to',
  'make sure',
]

const WARM_HINTS = [
  'love',
  'loved',
  'always',
  'never forget',
  'remember',
  'happy',
  'proud',
  'miss',
  'grateful',
  'beautiful',
  'wonderful',
  'favourite',
  'favorite',
]

/** A small, private fallback that never sends anything over the network. */
export function localExtract(transcript: string, personName?: string): ExtractedMemory {
  const clean = transcript.replace(/\s+/g, ' ').trim()
  const sentences = clean
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)

  const firstWords = clean.split(' ').slice(0, 6).join(' ')
  const title = personName
    ? `A moment with ${personName.split(' ')[0]}`
    : firstWords
      ? firstWords.replace(/[.,!?]$/, '')
      : 'A quiet moment'

  const summarySentences = sentences.slice(0, 3)
  let summary =
    summarySentences.join(' ') || 'A short moment was saved without a transcript.'
  if (summary.length > 320) summary = `${summary.slice(0, 317).trimEnd()}…`

  const highlights = sentences
    .filter((sentence) => WARM_HINTS.some((hint) => sentence.toLowerCase().includes(hint)))
    .slice(0, 3)

  const followUps = sentences
    .filter((sentence) => FUTURE_HINTS.some((hint) => sentence.toLowerCase().includes(hint)))
    .slice(0, 3)

  return {
    title: title.slice(0, 80),
    summary,
    highlights: highlights.length > 0 ? highlights : sentences.slice(0, 2),
    followUps,
    tags: [],
  }
}

export const AI_MODELS = STT.MODELS
