import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Computed once at load: node:test reads skip options at registration, and
// platform cannot change mid-run. Use isWin32() for in-body guards.

// POSIX shebang fakes cannot spawn on Windows (.cmd needs a shell); Lima is unavailable there.
export const isWin32 = () => process.platform === 'win32';
export const skipFakeLimactl = isWin32() ? 'fake limactl is a POSIX script; Lima is not available on native Windows' : false;
export const skipFakeCodex = isWin32() ? 'fake codex is a POSIX script; spawn("codex") cannot launch it on native Windows' : false;

// $PYTHON wins, else the platform name (Windows python3 is only the Store
// stub). Probed lazily on first pythonSkip() call.
export const PYTHON_BIN = process.env.PYTHON || (isWin32() ? 'python' : 'python3');
let pythonSkipCache;
export function pythonSkip() {
  pythonSkipCache ??= (() => {
    const probe = spawnSync(PYTHON_BIN, ['--version']);
    return probe.error || probe.status !== 0 ? `${PYTHON_BIN} not installed` : false;
  })();
  return pythonSkipCache;
}

// Removed at teardown. Hooks run in registration order: register closers for
// anything holding the directory (db, child, server) before calling this, or
// close it in the test body — removal first fails on Windows (EBUSY).
export function tempDir(t, prefix = 'raytrace-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

// Same ordering contract as tempDir.
export async function tempDirAsync(t, prefix = 'raytrace-') {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  t.after(async () => { await rm(dir, { recursive: true, force: true }); });
  return dir;
}

// Assign env vars for this test; restore on teardown (unset → deleted,
// previous values incl. '' restored exactly). Returns an idempotent restore
// for mid-test finally-style use.
export function setEnv(t, changes) {
  const before = Object.fromEntries(Object.keys(changes).map((key) => [key, process.env[key]]));
  Object.assign(process.env, changes);
  let restored = false;
  const restore = () => {
    if (restored) return;
    restored = true;
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
  t.after(restore);
  return restore;
}

// A currently-free port. Still racy by construction — prefer a live
// listen(0) server if the test keeps the socket.
export function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close((err) => (err ? reject(err) : resolve(port)));
    });
    server.on('error', reject);
  });
}

export const CLI_BIN = fileURLToPath(new URL('../bin/raytrace.mjs', import.meta.url));

// No hook registration: await inside the hook that sequences kill/close/remove
// for this test, so that order is preserved.
export function closeAll(servers) {
  return Promise.all(servers.map((server) => new Promise((resolve) => (server ? server.close(resolve) : resolve()))));
}

