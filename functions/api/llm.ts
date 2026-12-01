import {
  canUseAI,
  errorResponse,
  hasRestCredentials,
  json,
  MODELS,
  preflight,
  rateLimit,
  rejectForeignOrigin,
  type Env,
} from '../_shared'

interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

interface LlmRequestBody {
  messages: ChatMessage[]
  temperature?: number
  max_tokens?: number
}

interface LlmOutput {
  response?: unknown
  choices?: Array<{ message?: { content?: unknown } }>
}

/** Workers AI models may answer in the classic or the OpenAI-compatible shape. */
function outputText(result: LlmOutput | undefined): string | null {
  if (typeof result?.response === 'string') return result.response
  const content = result?.choices?.[0]?.message?.content
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    const text = content
      .map((part) =>
        part && typeof part === 'object' && 'text' in part && typeof part.text === 'string'
          ? part.text
          : '',
      )
      .join('')
    if (text) return text
  }
  return null
}

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  if (request.method === 'OPTIONS') return preflight()
  if (request.method !== 'POST') return errorResponse('Method not allowed', 405)

  const originError = rejectForeignOrigin(request)
  if (originError) return originError

  const limited = rateLimit(request, 'llm', 60, 10 * 60_000)
  if (limited) return limited

  if (!canUseAI(env)) {
    return errorResponse(
      'The memory helper is not configured. Deploy to Cloudflare Pages with an AI binding.',
      503,
    )
  }

  let body: LlmRequestBody
  try {
    body = (await request.json()) as LlmRequestBody
  } catch {
    return errorResponse('Invalid JSON body.', 400)
  }

  if (!Array.isArray(body.messages) || body.messages.length === 0) {
    return errorResponse('A messages array is required.', 400)
  }
  if (body.messages.length > 12) {
    return errorResponse('Too many messages.', 400)
  }

  const messages = body.messages
    .filter(
      (message): message is ChatMessage =>
        Boolean(message) &&
        ['system', 'user', 'assistant'].includes(message.role) &&
        typeof message.content === 'string',
    )
    .map((message) => ({
      role: message.role,
      content: message.content.slice(0, 12_000),
    }))

  if (messages.length === 0) return errorResponse('No valid messages were provided.', 400)

  const totalChars = messages.reduce((sum, message) => sum + message.content.length, 0)
  if (totalChars > 40_000) {
    return errorResponse('That transcript is too long to process at once.', 413)
  }

  const model = env.LLM_MODEL ?? MODELS.LLM
  const temperature = Math.min(Math.max(body.temperature ?? 0.25, 0), 1)
  const maxTokens = Math.min(Math.max(body.max_tokens ?? 700, 64), 2048)
  const input = { messages, temperature, max_tokens: maxTokens }

  try {
    if (env.AI) {
      const result = (await env.AI.run(model, input)) as LlmOutput
      const text = outputText(result)
      if (!text) {
        console.error('[llm] unexpected result', JSON.stringify(result).slice(0, 600))
        return errorResponse('The memory helper returned an unexpected response.', 502)
      }
      return json({ success: true, data: { text } })
    }

    if (!hasRestCredentials(env)) {
      return errorResponse('No AI binding or REST credentials are available.', 503)
    }

    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/ai/run/${model}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(input),
      },
    )
    const result = (await response.json()) as {
      success?: boolean
      result?: LlmOutput
      errors?: Array<{ message?: string }>
    }
    const text = outputText(result.result)
    if (!response.ok || !result.success || !text) {
      return errorResponse(
        result.errors?.[0]?.message ?? `The memory helper failed (${response.status}).`,
        response.status,
      )
    }
    return json({ success: true, data: { text } })
  } catch (error) {
    console.error('[llm]', error)
    return errorResponse('The memory helper is temporarily unavailable.', 502)
  }
}
