#!/usr/bin/env node
/**
 * Backs up a Gymo project to this computer: the whole database, and every photo in storage.
 *
 *   npm run backup                    the LIVE project (.env.production.local)
 *   npm run backup -- staging         the TEST project
 *   add -- --out D:\gymo-backups      save somewhere else (default: backups/<target>, never committed)
 *
 * Supabase's own daily backups (paid plans) cover the database only, not the photos, and are
 * kept for 7 days. This copy is yours: keep it on a second drive or cloud folder too.
 *
 *   backups/production/2026-12-22-0300/   roles, schema, data and history .sql (one folder per run)
 *   backups/production/storage/           the photos, updated each run (only new files download)
 *
 * Old copies expire so deleted accounts really go (the privacy policy promises it): database
 * folders older than BACKUP_KEEP_DAYS (default 30; the newest 3 always stay), and photos that were
 * deleted from the project more than BACKUP_KEEP_DAYS ago.
 *
 * Needs SUPABASE_DB_URL and SUPABASE_SECRET_KEY in the env file (or the shell), and Docker running
 * (the Supabase CLI runs pg_dump in Docker). Restoring: docs/PRODUCTION.md → "Restore".
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { readEnv, safeDbUrl, supabaseCli, targetArg, TARGETS, withShellEnv } from './env.mjs';

const KEYS = ['SUPABASE_DB_URL', 'SUPABASE_SECRET_KEY', 'VITE_SUPABASE_URL', 'BACKUP_KEEP_DAYS'];
const target = targetArg('production');
const env = withShellEnv(readEnv(target).env, KEYS);
const outArg = process.argv.indexOf('--out');
const root = outArg > 0 ? process.argv[outArg + 1] : join('backups', target);
const keepDays = Number(env.BACKUP_KEEP_DAYS) || 30;
const DAY = 24 * 60 * 60 * 1000;

for (const k of ['SUPABASE_DB_URL', 'SUPABASE_SECRET_KEY', 'VITE_SUPABASE_URL']) {
  if (!env[k]) {
    console.error(`✗ ${k} is not set for ${target}. Add it to ${TARGETS[target]} (docs/PRODUCTION.md).`);
    process.exit(1);
  }
}
if (!env.SUPABASE_SECRET_KEY.startsWith('sb_secret_') && !env.SUPABASE_SECRET_KEY.startsWith('ey')) {
  console.error('✗ SUPABASE_SECRET_KEY does not look like a secret key (sb_secret_…).');
  process.exit(1);
}

const started = Date.now();
const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
const dumpDir = join(root, stamp);
mkdirSync(dumpDir, { recursive: true });

// 1. The database: roles, then the structure, then all rows (accounts, gyms, members, payments…).
console.log(`Database ${safeDbUrl(env.SUPABASE_DB_URL)} → ${dumpDir}`);
const remote = `--remote=${env.SUPABASE_DB_URL}`;
const dumps = [
  ['roles.sql', ['--role-only']],
  ['schema.sql', []],
  ['data.sql', ['--data-only', '--use-copy']],
  // Which migrations are installed, so db:push still knows after a restore.
  ['history-schema.sql', ['--schema', 'supabase_migrations']],
  ['history.sql', ['--data-only', '--use-copy', '--schema', 'supabase_migrations']],
];
for (const [file, extra] of dumps) {
  const code = await supabaseCli(['db', 'dump', remote, '-f', join(dumpDir, file), ...extra], { quiet: true });
  if (code !== 0 || !existsSync(join(dumpDir, file))) {
    console.error(`✗ Could not dump ${file}. Is Docker running, and is SUPABASE_DB_URL right?`);
    process.exit(1);
  }
  console.log(`  ✓ ${file} (${(statSync(join(dumpDir, file)).size / 1024).toFixed(0)} KB)`);
}

// 2. Photos: copy every file in every bucket; files already copied with the same size are skipped.
const storageDir = join(root, 'storage');
const manifestFile = join(storageDir, 'manifest.json');
/** @type {Record<string, { size: number, missingSince?: string }>} */
const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')) : {};
const supabase = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });

async function listAll(bucket, prefix = '') {
  const files = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage.from(bucket).list(prefix, { limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } });
    if (error) throw new Error(`${bucket}/${prefix}: ${error.message}`);
    for (const item of data) {
      const path = prefix ? `${prefix}/${item.name}` : item.name;
      // Folders have no id.
      if (item.id === null) files.push(...(await listAll(bucket, path)));
      else files.push({ path, size: item.metadata?.size ?? -1 });
    }
    if (data.length < 1000) return files;
  }
}

const { data: buckets, error: bucketError } = await supabase.storage.listBuckets();
if (bucketError) {
  console.error(`✗ Could not list storage: ${bucketError.message}. Check VITE_SUPABASE_URL and SUPABASE_SECRET_KEY.`);
  process.exit(1);
}
const seen = new Set();
let downloaded = 0;
let failed = 0;
for (const bucket of buckets) {
  const files = await listAll(bucket.id);
  const todo = files.filter((f) => {
    const key = `${bucket.id}/${f.path}`;
    seen.add(key);
    const local = join(storageDir, bucket.id, f.path);
    return !(existsSync(local) && statSync(local).size === f.size);
  });
  console.log(`Photos in "${bucket.id}": ${files.length} files, ${todo.length} new or changed`);
  // A few downloads at a time: quicker, without overloading a slow connection.
  const queue = [...todo];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let f = queue.shift(); f; f = queue.shift()) {
      const { data, error } = await supabase.storage.from(bucket.id).download(f.path);
      if (error) {
        failed++;
        console.error(`  ✗ ${bucket.id}/${f.path}: ${error.message}`);
        continue;
      }
      const local = join(storageDir, bucket.id, f.path);
      mkdirSync(dirname(local), { recursive: true });
      writeFileSync(local, Buffer.from(await data.arrayBuffer()));
      downloaded++;
    }
  }));
  for (const f of files) manifest[`${bucket.id}/${f.path}`] = { size: f.size };
}

// 3. Expire old copies.
let expiredPhotos = 0;
for (const [key, entry] of Object.entries(manifest)) {
  if (seen.has(key)) continue;
  entry.missingSince ??= now.toISOString();
  if (started - Date.parse(entry.missingSince) > keepDays * DAY) {
    rmSync(join(storageDir, ...key.split('/')), { force: true });
    delete manifest[key];
    expiredPhotos++;
  }
}
mkdirSync(storageDir, { recursive: true });
writeFileSync(manifestFile, JSON.stringify(manifest, null, 1));

const runs = readdirSync(root).filter((d) => /^\d{4}-\d{2}-\d{2}-\d{4}$/.test(d)).sort();
let expiredRuns = 0;
for (const d of runs.slice(0, -3)) {
  const [y, m, day] = d.split('-').map(Number);
  if (started - new Date(y, m - 1, day).getTime() > keepDays * DAY) {
    rmSync(join(root, d), { recursive: true, force: true });
    expiredRuns++;
  }
}

console.log(`\n${failed ? '✗' : '✓'} Backup finished in ${Math.round((Date.now() - started) / 1000)} s: ` +
  `${downloaded} photos downloaded${failed ? `, ${failed} FAILED (run again)` : ''}` +
  `${expiredRuns || expiredPhotos ? `; expired ${expiredRuns} old database copies and ${expiredPhotos} deleted photos` : ''}.`);
process.exit(failed ? 1 : 0);
