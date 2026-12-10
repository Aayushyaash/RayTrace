import test from 'node:test';
import assert from 'node:assert/strict';
import { sharePrompt } from '../src/share.mjs';
import { setEnv } from './helpers.mjs';

for (const allowFork of [false, true]) {
  test(`share creation sends a JSON request (fork=${allowFork})`, async t => {
    setEnv(t, { RAYTRACE_API_KEY: 'test-only-key', RAYTRACE_API_URL: 'https://api.test' });
    t.mock.method(console, 'log', () => {});
    let request;
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      request = new Request(url, options);
      return Response.json({ url: '/share/test-share', share: {
        trace_id: 'trace-1', sandbox_id: 'rtp-test', allow_fork: allowFork, expires: 2_000_000_000,
      } });
    });
    const result = await sharePrompt(' trace-1 ', { sandboxId: ' rtp-test ', allowFork });
    assert.equal(request.url, 'https://api.test/v1/shares');
    assert.equal(request.method, 'POST');
    assert.equal(request.headers.get('content-type'), 'application/json');
    assert.deepEqual(await request.json(), { trace_id: 'trace-1', sandbox_id: 'rtp-test', allow_fork: allowFork });
    assert.match(result.fullUrl, /\/share\/test-share$/);
  });
}
