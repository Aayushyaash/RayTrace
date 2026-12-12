import test from 'node:test'
import assert from 'node:assert/strict'
import { classifyCatalog } from '../worker/sandbox/opencode-plugin/raytrace-models/catalog.js'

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
