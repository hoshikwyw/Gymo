// Pause a membership for travel and resume it early; the end date moves by the unused days.
import { chromium } from 'playwright-core';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
// demo: the offline demo's ids. sb: a Supabase build seeded with supabase/seed.sql (E2E_MODE=sb).
const tag = process.env.E2E_MODE ?? 'demo';
const ID = tag === 'demo' ? { thiri: 'u_thiri', eimon: 'u_eimon' } : { thiri: '20000000-0000-4000-8000-000000000002', eimon: '20000000-0000-4000-8000-000000000008' };
const out = process.env.E2E_OUT ?? 'e2e/.out';
const errors = [];
const browser = await chromium.launch({ channel: 'chrome' });
async function session(phone, clear) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket/.test(m.text()) && errors.push(m.text()));
  await p.goto(`${BASE}/welcome`); await p.waitForTimeout(1200);
  if (clear) { await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200); }
  await p.locator('form input[type=tel]').fill(phone);
  await p.locator('form input[type=password]').fill('gymo1234');
  await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(3500);
  return p;
}
const toasts = async (p) => [...new Set((await p.locator('body').innerText()).match(/(Membership resumed|[^\n]*membership is paused\. It now ends[^\n]*|This membership is [^\n]*)/g) ?? [])];
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const card = (p) => p.locator('.card:visible', { hasText: 'Membership' }).first();

const o = await session('09 123 456 789', tag === 'demo');
await o.goto(`${BASE}/owner/members`); await o.waitForTimeout(2500);
console.log('filters:', clean(await o.locator('ion-segment:visible').innerText()));
console.log('Ei Mon row:', clean(await o.locator('ion-item:visible', { hasText: 'Ei Mon' }).innerText()));

// Ei Mon: paused in the demo data, resume early.
await o.goto(`${BASE}/owner/members/${ID.eimon}`); await o.waitForTimeout(3000);
const before = clean(await card(o).innerText());
console.log('Ei Mon card:', before);
console.log('check-in button:', await o.locator('ion-button:visible', { hasText: 'Check in now' }).count());
await o.screenshot({ path: `${out}/p20-${tag}-eimon.png` });
await o.locator('ion-button:visible', { hasText: 'Resume now' }).click(); await o.waitForTimeout(600);
console.log('confirm:', clean(await o.locator('ion-alert .alert-message').innerText()));
await o.locator('ion-alert button', { hasText: 'Resume now' }).click(); await o.waitForTimeout(2500);
console.log('resumed:', await toasts(o), '|', clean(await card(o).innerText()));

// Ma Thiri: pause 14 days for travel.
await o.goto(`${BASE}/owner/members/${ID.thiri}`); await o.waitForTimeout(3000);
console.log('Thiri before:', clean(await card(o).locator('.muted').first().innerText()));
await o.locator('ion-button:visible', { hasText: 'Pause membership' }).click(); await o.waitForTimeout(900);
const modal = o.locator('ion-modal.show-modal');
await modal.locator('.pause-reasons ion-button', { hasText: 'Travel' }).click();
console.log('summary 14:', clean(await modal.locator('.pause-summary').innerText()));
await modal.locator('ion-input input[type=number]').fill('120'); await o.waitForTimeout(300);
await modal.locator('ion-button', { hasText: /^Pause$/ }).click(); await o.waitForTimeout(800);
console.log('120 days:', (await o.locator('body').innerText()).includes('From 1 to 90 days') ? 'refused' : 'NOT refused');
await modal.locator('.pause-days ion-button', { hasText: '14 days' }).click(); await o.waitForTimeout(300);
await o.screenshot({ path: `${out}/p20-${tag}-modal.png` });
await modal.locator('ion-button', { hasText: /^Pause$/ }).click(); await o.waitForTimeout(2500);
console.log('paused:', await toasts(o), '|', clean(await card(o).innerText()));
await o.screenshot({ path: `${out}/p20-${tag}-thiri.png` });

// Ma Thiri sees it.
if (tag !== 'demo') {
  const m = await session('09 250 111 222', false);
  console.log('member hero:', clean(await m.locator('.hero').innerText()));
  await m.screenshot({ path: `${out}/p20-${tag}-member.png` });
  await m.goto(`${BASE}/member/me`); await m.waitForTimeout(2500);
  console.log('member me:', clean(await m.locator('.pause-note').innerText()));
}
// Resume her again.
await o.locator('ion-button:visible', { hasText: 'Resume now' }).click(); await o.waitForTimeout(600);
await o.locator('ion-alert button', { hasText: 'Resume now' }).click(); await o.waitForTimeout(2500);
console.log('Thiri after resume:', clean(await card(o).locator('.muted').first().innerText()));
console.log('ERRORS', errors);
await browser.close();
if (errors.length) process.exit(1);
