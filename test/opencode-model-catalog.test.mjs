import test from 'node:test'
import assert from 'node:assert/strict'
import { baseURLFromConfig, classifyCatalog, defaultEntry, modelEntry } from '../worker/sandbox/opencode-plugin/raytrace-models/catalog.js'

test('classifies catalog entries by supported wire format', () => {
  const result = classifyCatalog([
    { id: 'chat-only', name: 'Chat Only', type: 'chat', api: { 'chat-completions': {} }, limit: { context: 100, output: 20 } },
    { id: 'responses-only', name: 'Responses Only', type: 'chat', api: { responses: {} } },
    { id: 'both', type: 'chat', api: { 'chat-completions': {}, responses: {} } },
    { id: 'embedding', type: 'embedding', api: { 'chat-completions': {} } },
    { id: 'no-api', type: 'chat' },
    { id: 'raytace', type: 'chat', api: { 'chat-completions': {} } },
    { id: 'bad/id', type: 'chat', api: { 'chat-completions': {} } },
    null,
  ])

  assert.deepEqual(result.chat.map((m) => m.id), ['chat-only', 'both', 'no-api'])
  assert.deepEqual(result.responses.map((m) => m.id), ['responses-only', 'both'])
  assert.equal(result.chat[0].name, 'Chat Only')
  assert.equal(result.chat[0].modelID, 'chat-only')
  assert.deepEqual(result.chat[0].limit, { context: 100, output: 20 })
  assert.equal(result.chat[2].name, 'no-api')
})

test('returns empty lists for malformed catalogs', () => {
  assert.deepEqual(classifyCatalog(null), { chat: [], responses: [] })
  assert.deepEqual(classifyCatalog({}), { chat: [], responses: [] })
  assert.deepEqual(classifyCatalog([{ id: 42 }, { name: 'no id' }]), { chat: [], responses: [] })
})

test('RayTrace entries use distinct families and plain display names', () => {
  const raw = classifyCatalog([
    { id: 'chat', name: 'Chat', type: 'chat', api: { 'chat-completions': {} } },
    { id: 'resp', name: 'Resp', type: 'chat', api: { responses: {} } },
  ])
  assert.deepEqual(modelEntry('chat', raw.chat[0]), {
    id: 'chat', name: 'Chat', modelID: 'chat', family: 'raytrace-chat',
  })
  assert.deepEqual(modelEntry('responses', raw.responses[0]), {
    id: 'resp', name: 'Resp', modelID: 'resp', family: 'raytrace-responses',
  })
  assert.deepEqual(defaultEntry('chat'), {
    id: 'raytace', name: 'Default', modelID: 'raytace', family: 'raytrace-chat',
  })
  assert.deepEqual(defaultEntry('responses'), {
    id: 'raytace', name: 'Default', modelID: 'raytace', family: 'raytrace-responses',
  })
})

test('reads bridge base URL from generated config', () => {
  assert.equal(baseURLFromConfig({
    providers: { raytace: { settings: { baseURL: 'http://127.0.0.1:8799/raytace/opencode/token/v1' } } },
  }), 'http://127.0.0.1:8799/raytace/opencode/token/v1')
  assert.equal(baseURLFromConfig({ providers: {} }), null)
  assert.equal(baseURLFromConfig(null), null)
})
