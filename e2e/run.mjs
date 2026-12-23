// Runs the browser tests in e2e/gym and e2e/admin against the offline demo builds.
//
//   npm run e2e                     build both demos, serve them, run every test
//   npm run e2e -- staff admin/     only tests whose path contains one of these words
//   npm run e2e -- --no-build       reuse the last builds in e2e/.build
//
// The gym demo is served on 5197 and the admin demo on 5198. Screenshots, downloads and each test's
// output go to e2e/.out. Tests open Google Chrome, which must be installed.
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const E2E = join(ROOT, 'e2e');
const OUT = join(E2E, '.out');
const BUILD = join(E2E, '.build');
const VITE = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const GYM = { name: 'gym', port: 5197, dir: join(BUILD, 'gym'), config: [] };
const ADMIN = { name: 'admin', port: 5198, dir: join(BUILD, 'admin'), config: ['--config', 'vite.admin.config.ts'] };
/** Each test opens its own Chrome: three at a time keeps an ordinary laptop responsive. */
const AT_ONCE = 3;
const TEST_TIMEOUT_MS = 4 * 60 * 1000;

const args = process.argv.slice(2);
const build = !args.includes('--no-build');
const filters = args.filter((a) => !a.startsWith('--'));

const tests = ['gym', 'admin']
  .flatMap((folder) => readdirSync(join(E2E, folder)).filter((f) => f.endsWith('.mjs')).map((f) => `${folder}/${f}`))
  .filter((t) => !filters.length || filters.some((f) => t.includes(f)));
if (!tests.length) {
  console.error(`No test matches ${filters.join(', ')}.`);
  process.exit(1);
}
const apps = [GYM, ADMIN].filter((app) => tests.some((t) => t.startsWith(`${app.name}/`)));

function run(cmd, cmdArgs, opts = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, cmdArgs, { cwd: ROOT, ...opts });
    let output = '';
    child.stdout?.on('data', (d) => (output += d));
    child.stderr?.on('data', (d) => (output += d));
    const timer = opts.timeout && setTimeout(() => child.kill(), opts.timeout);
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, output });
    });
  });
}

const portFree = (port) => new Promise((resolve) => {
  const server = createServer().once('error', () => resolve(false));
  server.listen(port, () => server.close(() => resolve(true)));
});

async function waitUntilUp(url) {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(url)).ok) return true;
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

for (const app of apps) {
  if (!(await portFree(app.port))) {
    console.error(`Port ${app.port} is in use. Stop whatever runs there (an earlier test run or preview) and try again.`);
    process.exit(1);
  }
}

if (build) {
  console.log(`Building the ${apps.map((a) => a.name).join(' and ')} demo…`);
  const results = await Promise.all(apps.map((app) =>
    run(process.execPath, [VITE, 'build', ...app.config, '--mode', 'demo', '--outDir', app.dir, '--emptyOutDir'])));
  const failed = results.findIndex((r) => r.code !== 0);
  if (failed >= 0) {
    console.error(results[failed].output);
    console.error(`The ${apps[failed].name} demo did not build.`);
    process.exit(1);
  }
}

const servers = apps.map((app) => spawn(process.execPath,
  [VITE, 'preview', ...app.config, '--mode', 'demo', '--outDir', app.dir, '--port', String(app.port), '--strictPort'],
  { cwd: ROOT, stdio: 'ignore' }));
const stopServers = () => servers.forEach((s) => s.kill());
process.on('SIGINT', () => {
  stopServers();
  process.exit(130);
});

let exitCode = 0;
try {
  for (const app of apps) {
    if (!(await waitUntilUp(`http://localhost:${app.port}/`))) throw new Error(`The ${app.name} demo did not start on port ${app.port}.`);
  }
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  const env = {
    ...process.env,
    GYM_URL: `http://localhost:${GYM.port}`,
    ADMIN_URL: `http://localhost:${ADMIN.port}`,
    E2E_OUT: OUT,
    E2E_MODE: 'demo',
  };

  console.log(`Running ${tests.length} test${tests.length === 1 ? '' : 's'}…\n`);
  const results = [];
  const queue = [...tests];
  await Promise.all(Array.from({ length: AT_ONCE }, async () => {
    while (queue.length) {
      const test = queue.shift();
      const started = Date.now();
      const { code, output } = await run(process.execPath, [join(E2E, test)], { env, timeout: TEST_TIMEOUT_MS });
      const seconds = Math.round((Date.now() - started) / 1000);
      writeFileSync(join(OUT, `${test.replace('/', '-').replace('.mjs', '')}.log`), output);
      results.push({ test, ok: code === 0, seconds });
      console.log(`${code === 0 ? 'pass' : 'FAIL'}  ${test.padEnd(42)} ${seconds}s`);
    }
  }));

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed. Output and screenshots: ${relative(ROOT, OUT)}`);
  if (failed.length) {
    console.log(`Read ${failed.map((r) => `${relative(ROOT, OUT)}/${r.test.replace('/', '-').replace('.mjs', '')}.log`).join(', ')}`);
    exitCode = 1;
  }
} catch (e) {
  console.error(e.message);
  exitCode = 1;
} finally {
  stopServers();
}
process.exit(exitCode);
