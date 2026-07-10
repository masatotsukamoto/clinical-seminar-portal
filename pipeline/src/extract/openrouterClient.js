const DEFAULT_MODEL = 'meta-llama/llama-3.3-70b-instruct:free'
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions'

export function getOpenRouterConfig(env = globalThis.process?.env || {}) {
  const models = String(env.OPENROUTER_MODEL || DEFAULT_MODEL)
    .split(',')
    .map(model => model.trim())
    .filter(Boolean)
  return {
    apiKey: env.OPENROUTER_API_KEY || '',
    model: models[0] || DEFAULT_MODEL,
    models: models.length > 0 ? models : [DEFAULT_MODEL],
  }
}

export class OpenRouterError extends Error {
  constructor(message, { status, body, model } = {}) {
    super(message)
    this.name = 'OpenRouterError'
    this.status = status
    this.body = body
    this.model = model
    this.retryable = status === 429 || status >= 500
  }
}

export function stripJsonEnvelope(content) {
  const raw = String(content || '').trim()
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced ? fenced[1].trim() : raw
  const firstObject = candidate.indexOf('{')
  const lastObject = candidate.lastIndexOf('}')
  if (firstObject === -1 || lastObject === -1 || lastObject <= firstObject) {
    throw new Error('No JSON object found in LLM response')
  }
  return candidate.slice(firstObject, lastObject + 1)
}

export function parseLlmJson(content) {
  return JSON.parse(stripJsonEnvelope(content))
}

export async function callOpenRouterJson({ messages, model, apiKey, timeoutMs = 60000 }) {
  if (!apiKey) throw new Error('OPENROUTER_API_KEY is required')

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const response = await fetch(OPENROUTER_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'HTTP-Referer': 'https://github.com/masatotsukamoto/clinical-seminar-portal',
        'X-Title': 'clinical-seminar-portal',
      },
      body: JSON.stringify({
        model,
        messages,
        temperature: 0.1,
        response_format: { type: 'json_object' },
      }),
    })

    const body = await response.text()
    if (!response.ok) {
      throw new OpenRouterError(`openrouter_http_${response.status}`, {
        status: response.status,
        body,
        model,
      })
    }

    const payload = JSON.parse(body)
    const content = payload.choices?.[0]?.message?.content
    if (!content) throw new Error('openrouter_empty_content')
    return parseLlmJson(content)
  } finally {
    clearTimeout(timer)
  }
}