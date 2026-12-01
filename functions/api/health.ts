import { canUseAI, errorResponse, json, MODELS, preflight, type Env } from '../_shared'

export const onRequest: PagesFunction<Env> = async ({ request, env }) => {
  if (request.method === 'OPTIONS') return preflight()
  if (request.method !== 'GET') return errorResponse('Method not allowed', 405)

  return json({
    ok: true,
    ai: canUseAI(env),
    sttModel: env.STT_MODEL ?? MODELS.STT,
    llmModel: env.LLM_MODEL ?? MODELS.LLM,
  })
}
