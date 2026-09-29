#!/usr/bin/env node
/**
 * Boots an isolated backend instance (fresh in-memory rate-limit window),
 * runs the Playwright security suite against it, then shuts the instance down.
 *
 * Usage:
 *   node scripts/run-security-tests.js [specific-spec]
 */
const { spawn } = require('child_process');
const path = require('path');

const root = path.join(__dirname, '..');
const backendDir = path.join(root, 'm3dl-backend');
const PORT = Number(process.env.TEST_PORT || 5998);
const BASE = `http://127.0.0.1:${PORT}`;

const serverPath = path.join(backendDir, 'src', 'server.js');
const cliPath = path.join(root, 'node_modules', '@playwright', 'test', 'cli.js');
const configPath = path.join(root, 'playwright.security.config.js');

const specArg = process.argv[2] || '';

async function waitForHealthy(timeoutMs = 40000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.status === 200) return true;
    } catch { /* not ready yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function main() {
  console.log(`[security-runner] Booting backend on :${PORT} ...`);
  const server = spawn(process.execPath, [serverPath], {
    env: { ...process.env, PORT: String(PORT), NODE_ENV: 'test', LOG_LEVEL: 'error' },
    cwd: backendDir,
    stdio: 'pipe',
  });

  try {
    if (!(await waitForHealthy())) {
      console.error('[security-runner] Backend did not become healthy in time.');
      server.kill();
      process.exit(1);
    }
    console.log('[security-runner] Backend healthy.');

    const args = [cliPath, 'test'];
    if (specArg) args.push(specArg);
    args.push(`--config=${configPath}`);

    const runner = spawn(process.execPath, args, {
      env: { ...process.env, BASE_URL: BASE },
      cwd: root,
      stdio: 'inherit',
    });

    const code = await waitForExit(runner);
    if (code !== 0 && code !== null) {
      console.error('[security-runner] Playwright exited with code', code);
    }
    process.exit(code || 0);
  } finally {
    console.log('[security-runner] Shutting down backend instance.');
    try { server.kill(); } catch { /* already dead */ }
  }
}

async function waitForExit(child) {
  return new Promise((resolve) => {
    child.on('exit', (code) => resolve(code));
  });
}

main();