export interface TranscriptionResult {
  text: string
  provider: 'workers-ai'
}

interface SttResponse {
  success: boolean
  data?: { text: string }
  error?: string
}

function audioFilename(blob: Blob): string {
  if (blob.type.includes('webm')) return 'memory.webm'
  if (blob.type.includes('ogg')) return 'memory.ogg'
  if (blob.type.includes('wav')) return 'memory.wav'
  return 'memory.mp4'
}

export async function transcribeAudio(blob: Blob): Promise<TranscriptionResult> {
  if (blob.size === 0) throw new Error('The recording was empty. Please try again.')

  const form = new FormData()
  form.append('audio', blob, audioFilename(blob))

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 120_000)

  try {
    const response = await fetch('/api/stt', {
      method: 'POST',
      body: form,
      signal: controller.signal,
    })

    let body: SttResponse | null = null
    try {
      body = (await response.json()) as SttResponse
    } catch {
      // handled below
    }

    if (!response.ok) {
      throw new Error(
        body?.error ??
          (response.status === 404
            ? 'Transcription is not available on this deployment.'
            : `Transcription failed (${response.status}).`),
      )
    }
    if (!body?.success || !body.data?.text) {
      throw new Error(
        body?.error ??
          'The transcription service did not return a transcript.',
      )
    }

    return { text: body.data.text.trim(), provider: 'workers-ai' }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('Transcription took too long. Please try a shorter recording.')
    }
    if (error instanceof TypeError) {
      throw new Error('The transcription service is not reachable right now.')
    }
    throw error
  } finally {
    clearTimeout(timeout)
  }
}
