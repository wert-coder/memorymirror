/** Shared helpers for Cloudflare Pages Functions. */

export interface Env {
  AI?: {
    run(model: string, input: unknown): Promise<unknown>
  }
  CLOUDFLARE_ACCOUNT_ID?: string
  CLOUDFLARE_API_TOKEN?: string
  STT_MODEL?: string
  LLM_MODEL?: string
}

export const MODELS = {
  STT: '@cf/openai/whisper-large-v3-turbo',
  LLM: '@cf/meta/llama-3.1-8b-instruct-fp8-fast',
} as const

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
} as const

export function json(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  })
}

export function errorResponse(message: string, status = 500): Response {
  return json({ success: false, error: message }, status)
}

export function hasRestCredentials(env: Env): boolean {
  return Boolean(env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_API_TOKEN)
}

export function canUseAI(env: Env): boolean {
  return Boolean(env.AI) || hasRestCredentials(env)
}

/**
 * The app only calls its own /api routes. Browsers send Origin on cross-origin
 * requests, so rejecting a foreign origin blocks other sites from spending the
 * Workers AI quota. Requests without an Origin (curl, tests) are still subject
 * to the rate limit below.
 */
export function rejectForeignOrigin(request: Request): Response | null {
  const origin = request.headers.get('Origin')
  if (!origin) return null

  try {
    const requestUrl = new URL(request.url)
    const originUrl = new URL(origin)
    if (originUrl.protocol === requestUrl.protocol && originUrl.host === requestUrl.host) {
      return null
    }
  } catch {
    // Fall through to rejection.
  }

  return errorResponse('This endpoint is only available from MemoryMirror.', 403)
}

interface RateBucket {
  count: number
  resetAt: number
}

/** Best-effort per-isolate limit. Cloudflare may run several isolates. */
const buckets = new Map<string, RateBucket>()

export function rateLimit(
  request: Request,
  scope: string,
  limit: number,
  windowMs: number,
): Response | null {
  const ip =
    request.headers.get('CF-Connecting-IP') ??
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ??
    'local'
  const key = `${scope}:${ip}`
  const now = Date.now()
  const bucket = buckets.get(key)

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs })
    if (buckets.size > 2000) {
      for (const [entryKey, entry] of buckets) {
        if (entry.resetAt <= now) buckets.delete(entryKey)
      }
    }
    return null
  }

  if (bucket.count >= limit) {
    const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))
    return json(
      { success: false, error: 'Too many requests. Please wait a moment and try again.' },
      429,
      { 'Retry-After': String(retryAfter) },
    )
  }

  bucket.count += 1
  return null
}

export function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer)
  let binary = ''
  const chunkSize = 0x8000
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize))
  }
  return btoa(binary)
}

export function preflight(): Response {
  return new Response(null, {
    status: 204,
    headers: {
      'Cache-Control': 'no-store',
      ...SECURITY_HEADERS,
    },
  })
}
