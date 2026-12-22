#!/usr/bin/env node
/**
 * Checks that a Supabase project is ready for Gymo, before you build the app for phones.
 *
 *   npm run check:supabase                checks the LIVE project in .env.production.local
 *   npm run check:supabase -- staging     checks the TEST project in .env.staging.local
 *   npm run check:supabase -- local       checks the local Supabase in .env.local
 *
 * It only reads public settings and calls one read-only function, so it is safe on a live project.
 */
import { readEnv, targetArg } from './env.mjs';

const target = targetArg('production');
const { file, env } = readEnv(target);
const url = env.VITE_SUPABASE_URL?.replace(/\/$/, '');
const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;

let failed = false;
const ok = (msg) => console.log(`✓ ${msg}`);
const bad = (msg) => { console.log(`✗ ${msg}`); failed = true; };

console.log(`Checking ${file}: ${url || '(no URL)'}\n`);
if (!url || !key) {
  bad('VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY must both be set.');
  process.exit(1);
}

// The key ships inside the app, so it must be the public one.
const jwtRole = (() => {
  try { return JSON.parse(Buffer.from(key.split('.')[1], 'base64url').toString()).role; } catch { return undefined; }
})();
if (key.startsWith('sb_secret_') || jwtRole === 'service_role') {
  bad('This is the SECRET key. Never put it in the app: anyone could read it and bypass all security. Use the publishable key.');
} else {
  ok('Key is the public (publishable) key.');
}

if (target !== 'local' && /127\.0\.0\.1|localhost/.test(url)) {
  bad('URL points at this computer. Phones cannot reach it; use your hosted project URL (https://<ref>.supabase.co).');
}

// Anything starting with VITE_ is built into the app, where anyone can read it.
for (const [k, v] of Object.entries(env)) {
  if (k.startsWith('VITE_') && (v.startsWith('sb_secret_') || /^postgres(ql)?:\/\//.test(v) || /^sntrys_/.test(v))) {
    bad(`${k} holds a secret (a secret key, database address or Sentry token). Only VITE_SUPABASE_URL, ` +
      'VITE_SUPABASE_PUBLISHABLE_KEY and VITE_SENTRY_DSN may start with VITE_.');
  }
}
if (target !== 'local') {
  if (env.VITE_SENTRY_DSN) ok('Crash reports are on (VITE_SENTRY_DSN).');
  else console.log('• Crash reports are off: VITE_SENTRY_DSN is empty. You will not hear about crashes on phones.');
}

const headers = { apikey: key, 'content-type': 'application/json' };
try {
  const res = await fetch(`${url}/auth/v1/settings`, { headers });
  const s = await res.json();
  if (!res.ok) bad(`Could not read auth settings (${res.status}). Check the URL and key.`);
  else {
    if (s.disable_signup) bad('Sign-ups are turned off. Dashboard → Authentication → Sign In / Providers → allow new users to sign up.');
    else ok('Sign-ups are on.');
    if (!s.external?.email) bad('Email provider is off. Dashboard → Authentication → Sign In / Providers → Email: turn it on.');
    else ok('Email/password sign-in is on (the app signs in with phone + password through it).');
    if (!s.mailer_autoconfirm) {
      bad('"Confirm email" is on. Dashboard → Authentication → Sign In / Providers → Email: turn OFF "Confirm email". ' +
        'Gymo logins use internal addresses that cannot receive mail, so nobody could finish signing up.');
    } else ok('"Confirm email" is off.');
  }
} catch (e) {
  bad(`Cannot reach ${url} (${e.message}).`);
}

try {
  const res = await fetch(`${url}/rest/v1/rpc/gym_by_code`, { method: 'POST', headers, body: JSON.stringify({ code: 'CHECK0' }) });
  if (res.ok) ok('Database schema is installed (migrations pushed).');
  else bad(`Database schema is missing (${res.status}). Run: npm run db:push`);
} catch (e) {
  bad(`Cannot reach the database API (${e.message}).`);
}

console.log(failed ? '\nFix the ✗ items above, then run this again.' : '\nAll good: build with npm run build, or npm run sync for the phone apps.');
process.exit(failed ? 1 : 0);
