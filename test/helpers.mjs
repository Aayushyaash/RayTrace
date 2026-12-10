import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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

// Temp directory removed when the test finishes. Hooks run in registration
// order: register closers for anything holding the dir (db, child, server)
// before calling this, or close them in the test body — otherwise rm runs
// while handles are still open (EBUSY on Windows).
export function tempDir(t, prefix = 'raytrace-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

export async function tempDirAsync(t, prefix = 'raytrace-') {
  const dir = await mkdtemp(join(tmpdir(), prefix));
  t.after(async () => { await rm(dir, { recursive: true, force: true }); });
  return dir;
}

// Assign env vars for this test and restore them afterwards: a var that was
// unset is deleted again, any other previous value (including '') is restored
// exactly. A change value of undefined deletes the var for this test.
// Returns an idempotent restore for finally-style use mid-test.
export function setEnv(t, changes) {
  const before = Object.fromEntries(Object.keys(changes).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(changes)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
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

// A port free right now (bind, read, close). Still racy by nature — prefer a
// live listen(0) server when the test keeps the socket.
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

// Write a fake executable script (body untouched — it is the test subject).
export function writeExecutable(dir, name, body) {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, name);
  writeFileSync(path, body);
  try { chmodSync(path, 0o755); } catch { /* modes are no-ops on win32 */ }
  return path;
}

// Close servers without registering any hook: await it inside the hook that
// already sequences kill/close/rm for this test, preserving that order.
export function closeAll(servers) {
  return Promise.all(servers.map((server) => new Promise((resolve) => (server ? server.close(resolve) : resolve()))));
}

