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

export const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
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
      ...CORS_HEADERS,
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
  return new Response(null, { status: 204, headers: CORS_HEADERS })
}
