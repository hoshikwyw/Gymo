/**
 * Reads the settings of one Gymo environment for the scripts in this folder.
 *
 *   local       .env.local             the Supabase on this computer (npm run db:start)
 *   staging     .env.staging.local     the TEST project
 *   production  .env.production.local  the LIVE project
 */
import { existsSync, readFileSync } from 'node:fs';

export const TARGETS = { local: '.env.local', staging: '.env.staging.local', production: '.env.production.local' };

/** The target named on the command line ("staging", "production", "local"), or `fallback`. */
export function targetArg(fallback) {
  const name = process.argv.slice(2).find((a) => !a.startsWith('-')) ?? fallback;
  if (!(name in TARGETS)) {
    console.error(`✗ Unknown target "${name}". Use one of: ${Object.keys(TARGETS).join(', ')}.`);
    process.exit(1);
  }
  return name;
}

/** `optional`: with no file, return no values (CI passes everything through the shell instead). */
export function readEnv(target, { optional = false } = {}) {
  const file = TARGETS[target];
  if (!existsSync(file)) {
    if (optional) return { file, env: {} };
    console.error(`✗ ${file} not found. Copy .env.example to ${file} and fill it in (see docs/PRODUCTION.md).`);
    process.exit(1);
  }
  const env = Object.fromEntries(
    readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/))
      .filter(Boolean)
      .map((m) => [m[1], m[2].replace(/^["']|["']$/g, '')]),
  );
  return { file, env };
}

/** Hides the password in a database address, for printing. */
export const safeDbUrl = (url) => url.replace(/\/\/([^:/@]+):[^@]*@/, '//$1:•••@');

/** Values the shell (or CI) sets win over the file, so secrets need not be written down. */
export function withShellEnv(env, keys) {
  const out = { ...env };
  for (const k of keys) if (process.env[k]) out[k] = process.env[k];
  return out;
}

/** Runs the Supabase CLI from node_modules (no shell, so passwords with symbols are safe). */
export async function supabaseCli(args, { quiet = false } = {}) {
  const { spawnSync } = await import('node:child_process');
  const r = spawnSync(process.execPath, ['node_modules/supabase/dist/supabase.js', ...args], {
    stdio: quiet ? 'pipe' : 'inherit',
    encoding: 'utf8',
  });
  return r.status ?? 1;
}

/** Asks a yes/no style question; resolves to the typed answer. */
export async function ask(question) {
  const { createInterface } = await import('node:readline/promises');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}
