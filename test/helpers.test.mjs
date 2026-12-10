import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { closeAll, setEnv, tempDir, tempDirAsync } from './helpers.mjs';

test('tempDir removes the directory at teardown (in registration order)', (t) => {
  const dir = tempDir(t, 'raytrace-helpers-');
  writeFileSync(join(dir, 'marker.txt'), 'x');
  // Registered after tempDir's hook, so it runs after removal (FIFO).
  t.after(() => assert.equal(existsSync(dir), false));
});

test('tempDirAsync removes the directory at teardown', async (t) => {
  const dir = await tempDirAsync(t, 'raytrace-helpers-async-');
  t.after(() => assert.equal(existsSync(dir), false));
});

test('setEnv restores unset, overwritten, and empty-string values', (t) => {
  const unset = 'RAYTRACE_HELPERS_UNSET';
  const overwritten = 'RAYTRACE_HELPERS_SET';
  const empty = 'RAYTRACE_HELPERS_EMPTY';
  delete process.env[unset];
  process.env[overwritten] = 'before';
  process.env[empty] = '';
  const restore = setEnv(t, { [unset]: 'now-set', [overwritten]: 'now-other', [empty]: 'filled' });
  assert.equal(process.env[unset], 'now-set');
  assert.equal(process.env[overwritten], 'now-other');
  assert.equal(process.env[empty], 'filled');
  restore();
  assert.equal(process.env[unset], undefined);
  assert.equal(process.env[overwritten], 'before');
  assert.equal(process.env[empty], '');
  // The registered t.after restore must be idempotent after a manual restore.
  t.after(() => {
    assert.equal(process.env[unset], undefined);
    assert.equal(process.env[overwritten], 'before');
    assert.equal(process.env[empty], '');
  });
  // Registered last, so it runs last (FIFO): leave no test env behind.
  t.after(() => { delete process.env[unset]; delete process.env[overwritten]; delete process.env[empty]; });
});

test('closeAll closes servers and ignores null entries', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  await closeAll([server, null]);
  assert.equal(server.listening, false);
});
