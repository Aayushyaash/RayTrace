const MODEL_ID = /^[A-Za-z0-9._:-]{1,100}$/

function limit(model) {
  const raw = model.limit
  if (!raw || typeof raw !== 'object') return null
  const out = {}
  if (Number.isFinite(raw.context)) out.context = raw.context
  if (Number.isFinite(raw.output)) out.output = raw.output
  return Object.keys(out).length ? out : null
}

function nameOf(model, id) {
  return typeof model.name === 'string' && model.name.trim() ? model.name.trim() : id
}

/** Keep RayTrace entries grouped by provider section, not by display-name prefix. */
export function modelEntry(kind, item) {
  return {
    ...item,
    family: kind === 'responses' ? 'raytrace-responses' : 'raytrace-chat',
  }
}

export function defaultEntry(kind) {
  return {
    id: 'raytace',
    name: 'Default',
    modelID: 'raytace',
    family: kind === 'responses' ? 'raytrace-responses' : 'raytrace-chat',
  }
}

/** Bridge base URL from the generated OpenCode config, used when shell env is absent. */
export function baseURLFromConfig(config) {
  return config?.providers?.raytace?.settings?.baseURL || null
}

/** Split a Go/OpenAI-compatible model catalog by wire format. */
export function classifyCatalog(data) {
  const chat = []
  const responses = []
  if (!Array.isArray(data)) return { chat, responses }

  for (const model of data) {
    if (!model || typeof model !== 'object') continue
    const id = model.id
    if (typeof id !== 'string' || !MODEL_ID.test(id) || id === 'raytace') continue
    if (model.type !== undefined && model.type !== 'chat') continue

    const api = model.api
    const object = api && typeof api === 'object'
    const supportsChat = !api || (object && Object.hasOwn(api, 'chat-completions'))
    const supportsResponses = object && Object.hasOwn(api, 'responses')
    if (!supportsChat && !supportsResponses) continue

    const entry = { id, name: nameOf(model, id), modelID: id }
    const contextLimit = limit(model)
    if (contextLimit) entry.limit = contextLimit
    if (supportsChat) chat.push(entry)
    if (supportsResponses) responses.push(entry)
  }
  return { chat, responses }
}
