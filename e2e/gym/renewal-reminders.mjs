// Renewal reminders by SMS and Viber, in Burmese and English, and who reminded whom when.
import { chromium } from 'playwright-core';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
// demo: the offline demo's ids. sb: a Supabase build seeded with supabase/seed.sql (E2E_MODE=sb).
const tag = process.env.E2E_MODE ?? 'demo';
const HTET = tag === 'demo' ? 'u_htet' : '20000000-0000-4000-8000-000000000003';
const out = process.env.E2E_OUT ?? 'e2e/.out';
const errors = [];
const browser = await chromium.launch({ channel: 'chrome' });
async function session(phone, clear) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket|sms:|viber:|scheme/.test(m.text()) && errors.push(m.text()));
  await p.goto(`${BASE}/welcome`); await p.waitForTimeout(1200);
  if (clear) { await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200); }
  await p.locator('form input[type=tel]').fill(phone); await p.locator('form input[type=password]').fill('gymo1234');
  await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(3500);
  return p;
}
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const toasts = async (p) => [...new Set((await p.locator('body').innerText()).match(/(Reminder noted[^\n]*|Message copied[^\n]*)/g) ?? [])];
const row = (p, name) => p.locator('ion-item.renew-row:visible', { hasText: name });

// Front desk sends Ko Htet an SMS reminder from the dashboard.
const s = await session('09 450 888 999', tag === 'demo');
console.log('Paing row:', clean(await row(s, 'Aung Paing').innerText()));
await s.screenshot({ path: `${out}/p22-${tag}-dash.png` });
await row(s, 'Ko Htet').locator('ion-button', { hasText: 'Remind' }).click(); await s.waitForTimeout(900);
const modal = s.locator('ion-modal.show-modal');
const msg = () => modal.locator('ion-textarea textarea').inputValue();
console.log('my message:\n' + await msg());
await s.screenshot({ path: `${out}/p22-${tag}-modal-my.png` });
await modal.locator('ion-segment-button', { hasText: 'English' }).click(); await s.waitForTimeout(500);
console.log('en message:\n' + await msg());
await modal.locator('ion-textarea textarea').fill((await msg()) + ' See you!');
await modal.locator('ion-button', { hasText: 'Send SMS' }).click(); await s.waitForTimeout(2500);
console.log('sms:', await toasts(s), '| url', new URL(s.url()).pathname, '| modal open', await s.locator('ion-modal.show-modal').count());
console.log('Htet row:', clean(await row(s, 'Ko Htet').innerText()));

// Owner sends Viber from the member page.
const o = await session('09 123 456 789', false);
await o.goto(`${BASE}/owner/members/${HTET}`); await o.waitForTimeout(3000);
console.log('member card:', clean(await o.locator('.card:visible', { hasText: 'Membership' }).first().innerText()));
await o.locator('ion-button:visible', { hasText: 'Send renewal reminder' }).click(); await o.waitForTimeout(900);
const om = o.locator('ion-modal.show-modal');
if (tag !== 'demo') console.log('owner modal last:', clean(await om.locator('.reminder-last').innerText()));
await om.locator('ion-button', { hasText: 'Viber' }).click(); await o.waitForTimeout(2500);
console.log('viber:', await toasts(o));
console.log('clipboard starts:', JSON.stringify((await o.evaluate(() => navigator.clipboard.readText())).slice(0, 40)));
console.log('after:', clean(await o.locator('.card:visible .reminder-last').first().innerText()));
await o.screenshot({ path: `${out}/p22-${tag}-member.png`, fullPage: true });
// Not shown for an active member
await o.goto(`${BASE}/owner/members/${tag === 'demo' ? 'u_naylin' : '20000000-0000-4000-8000-000000000006'}`); await o.waitForTimeout(2500);
console.log('active member reminder button:', await o.locator('ion-button:visible', { hasText: 'Send renewal reminder' }).count());
console.log('ERRORS', errors);
await browser.close();
if (errors.length) process.exit(1);
