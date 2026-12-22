#!/usr/bin/env node
/**
 * Installs new database migrations (supabase/migrations) on the TEST or LIVE project.
 *
 *   npm run db:push:staging        the TEST project (.env.staging.local)
 *   npm run db:push:production     the LIVE project (.env.production.local), after you confirm
 *   add -- --dry-run               only list what would be installed
 *
 * Always push to staging first and try the app there. It needs SUPABASE_DB_URL in the env file
 * (or in the shell, as CI does). Before a live push, take a backup: npm run backup.
 */
import { ask, readEnv, safeDbUrl, supabaseCli, targetArg, TARGETS, withShellEnv } from './env.mjs';

const target = targetArg('staging');
const dryRun = process.argv.includes('--dry-run');
const confirmed = process.argv.includes('--yes');
const env = withShellEnv(readEnv(target, { optional: Boolean(process.env.SUPABASE_DB_URL) }).env, ['SUPABASE_DB_URL']);
const url = env.SUPABASE_DB_URL;
if (!url) {
  console.error(`✗ SUPABASE_DB_URL is not set for ${target}. Add it to ${TARGETS[target]} (docs/PRODUCTION.md, step 3).`);
  process.exit(1);
}

console.log(`Database: ${safeDbUrl(url)} (${target})\n`);
// The list of migrations that are not installed yet.
if ((await supabaseCli(['db', 'push', `--remote=${url}`, '--dry-run'])) !== 0) process.exit(1);
if (dryRun) process.exit(0);

if (target === 'production' && !confirmed) {
  console.log('\nThis changes the LIVE database that gyms are using. Did you push to staging and test there,');
  console.log('and take a backup (npm run backup)?');
  if ((await ask('Type "production" to continue: ')) !== 'production') {
    console.log('Stopped. Nothing was changed.');
    process.exit(1);
  }
}

process.exit(await supabaseCli(['db', 'push', `--remote=${url}`, '--yes']));
