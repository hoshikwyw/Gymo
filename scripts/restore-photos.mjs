#!/usr/bin/env node
/**
 * Uploads backed-up photos (from npm run backup) into a project, after its database was restored.
 *
 *   node scripts/restore-photos.mjs staging backups/production/storage
 *
 * Only adds photos that are missing; it never replaces or deletes a photo already there.
 * Practise on the TEST project first (docs/PRODUCTION.md → "Restore"). A LIVE restore asks you to confirm.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, relative, sep } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { ask, readEnv, targetArg, TARGETS, withShellEnv } from './env.mjs';

const target = targetArg('staging');
const from = process.argv.slice(2).filter((a) => !a.startsWith('-'))[1];
if (!from || !existsSync(from)) {
  console.error('✗ Give the backup\'s storage folder, for example: node scripts/restore-photos.mjs staging backups/production/storage');
  process.exit(1);
}
const env = withShellEnv(readEnv(target).env, ['SUPABASE_SECRET_KEY', 'VITE_SUPABASE_URL']);
if (!env.SUPABASE_SECRET_KEY || !env.VITE_SUPABASE_URL) {
  console.error(`✗ VITE_SUPABASE_URL and SUPABASE_SECRET_KEY must be set in ${TARGETS[target]}.`);
  process.exit(1);
}
if (target === 'production' && !process.argv.includes('--yes')) {
  if ((await ask(`This adds photos to the LIVE project ${env.VITE_SUPABASE_URL}. Type "production" to continue: `)) !== 'production') {
    console.log('Stopped. Nothing was changed.');
    process.exit(1);
  }
}

const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const walk = (dir) => readdirSync(dir).flatMap((name) => {
  const p = join(dir, name);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

const supabase = createClient(env.VITE_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
let added = 0;
let skipped = 0;
let failed = 0;
// Each folder in the backup's storage folder is a bucket (for Gymo: "photos").
for (const bucket of readdirSync(from).filter((d) => statSync(join(from, d)).isDirectory())) {
  const queue = walk(join(from, bucket));
  console.log(`Bucket "${bucket}": ${queue.length} files`);
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let file = queue.shift(); file; file = queue.shift()) {
      const path = relative(join(from, bucket), file).split(sep).join('/');
      const { error } = await supabase.storage.from(bucket).upload(path, readFileSync(file), {
        upsert: false,
        contentType: TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
      });
      if (!error) added++;
      else if (/exists|duplicate/i.test(error.message)) skipped++;
      else {
        failed++;
        console.error(`  ✗ ${bucket}/${path}: ${error.message}`);
      }
    }
  }));
}
console.log(`\n${failed ? '✗' : '✓'} ${added} photos added, ${skipped} were already there${failed ? `, ${failed} FAILED` : ''}.`);
process.exit(failed ? 1 : 0);
