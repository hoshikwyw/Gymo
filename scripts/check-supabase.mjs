#!/usr/bin/env node
/**
 * Checks that a Supabase project is ready for Gymo, before you build the app for phones.
 *
 *   npm run check:supabase              checks the project in .env.production.local
 *   npm run check:supabase -- local     checks the project in .env.local
 *
 * It only reads public settings and calls one read-only function, so it is safe on a live project.
 */
import { existsSync, readFileSync } from 'node:fs';

const file = process.argv[2] === 'local' ? '.env.local' : '.env.production.local';
if (!existsSync(file)) {
  console.error(`✗ ${file} not found. Copy .env.example to ${file} and fill in your project's URL and publishable key.`);
  process.exit(1);
}
const env = Object.fromEntries(
  readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].replace(/^["']|["']$/g, '')]),
);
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

if (file === '.env.production.local' && /127\.0\.0\.1|localhost/.test(url)) {
  bad('URL points at this computer. Phones cannot reach it; use your hosted project URL (https://<ref>.supabase.co).');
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
