import {
  canUseAI,
  errorResponse,
  hasRestCredentials,
  json,
  MODELS,
  preflight,
  rateLimit,
  rejectForeignOrigin,
  toBase64,
  type Env,
} from '../_shared'

const MAX_AUDIO_BYTES = 24 * 1024 * 1024

interface WhisperOutput {
  text?: string
}

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  if (request.method === 'OPTIONS') return preflight()
  if (request.method !== 'POST') return errorResponse('Method not allowed', 405)

  const originError = rejectForeignOrigin(request)
  if (originError) return originError

  const limited = rateLimit(request, 'stt', 15, 10 * 60_000)
  if (limited) return limited

  if (!canUseAI(env)) {
    return errorResponse(
      'Speech-to-text is not configured. Deploy the app to Cloudflare Pages with an AI binding.',
      503,
    )
  }

  let audio: Blob
  try {
    const form = await request.formData()
    const value = form.get('audio')
    if (!(value instanceof Blob) || value.size === 0) {
      return errorResponse('No audio was received.', 400)
    }
    if (value.size > MAX_AUDIO_BYTES) {
      return errorResponse('That recording is too large. Please keep it under 20 MB.', 413)
    }
    audio = value
  } catch {
    return errorResponse('Could not read the audio upload.', 400)
  }

  const model = env.STT_MODEL ?? MODELS.STT

  try {
    if (env.AI) {
      const base64 = toBase64(await audio.arrayBuffer())
      const result = (await env.AI.run(model, {
        audio: base64,
        task: 'transcribe',
        vad_filter: true,
        condition_on_previous_text: false,
      })) as WhisperOutput
      if (typeof result?.text !== 'string') {
        return errorResponse('The transcription service returned an unexpected response.', 502)
      }
      return json({ success: true, data: { text: result.text } })
    }

    if (!hasRestCredentials(env)) {
      return errorResponse('No AI binding or REST credentials are available.', 503)
    }

    const form = new FormData()
    form.append('audio', audio, 'memory.webm')
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${model}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}` },
        body: form,
      },
    )
    const body = (await response.json()) as {
      success?: boolean
      result?: WhisperOutput
      errors?: Array<{ message?: string }>
    }
    if (!response.ok || !body.success || typeof body.result?.text !== 'string') {
      return errorResponse(
        body.errors?.[0]?.message ?? `Transcription failed (${response.status}).`,
        response.status,
      )
    }
    return json({ success: true, data: { text: body.result.text } })
  } catch (error) {
    console.error('[stt]', error)
    return errorResponse('The transcription service is temporarily unavailable.', 502)
  }
}
