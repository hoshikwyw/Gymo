// The gym's Gymo plan: choose a plan, send a wallet payment with a screenshot, and the plan states.
import { chromium } from 'playwright-core';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
const out = process.env.E2E_OUT ?? 'e2e/.out';
const errors = [];
const browser = await chromium.launch({ channel: 'chrome' });
const clean = (s) => s.replace(/\s+/g, ' ').trim();

async function session(phone, { clear = false, width = 375 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 812 }, deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket/.test(m.text()) && errors.push(m.text()));
  await p.goto(`${BASE}/welcome`); await p.waitForTimeout(1000);
  if (clear) { await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1000); }
  await p.locator('form input[type=tel]').fill(phone); await p.locator('form input[type=password]').fill('gymo1234');
  await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(2500);
  return p;
}
const setLook = (p, lang, theme) => p.evaluate(([lang, theme]) => {
  const s = JSON.parse(localStorage.getItem('gymo-session'));
  s.state.lang = lang; s.state.theme = theme; s.version = 1;
  localStorage.setItem('gymo-session', JSON.stringify(s));
}, [lang, theme]);
const setPaid = (p, days) => p.evaluate((days) => {
  const db = JSON.parse(localStorage.getItem('gymo-db-v1'));
  db.gyms[0].paidUntil = new Date(Date.now() + days * 864e5).toISOString();
  localStorage.setItem('gymo-db-v1', JSON.stringify(db));
}, days);
const toastText = async (p) => clean((await p.locator('body').innerText()).match(/(Sent\.[^\n]*|Add a screenshot[^\n]*|Payment cancelled|A payment is already[^\n]*)/g)?.join(' | ') ?? '');

const o = await session('09 123 456 789', { clear: true });
await o.goto(`${BASE}/owner/more`); await o.waitForTimeout(1500);
console.log('more row:', clean(await o.locator('ion-item', { hasText: 'Gymo plan' }).innerText()));
await o.locator('ion-item', { hasText: 'Gymo plan' }).click(); await o.waitForTimeout(1500);
console.log('url:', new URL(o.url()).pathname);
console.log('status:', clean(await o.locator('.sub-status').innerText()));
console.log('noPayTo:', (await o.locator('text=payment accounts are not listed').count()) > 0);
await o.screenshot({ path: `${out}/sub-en-light-top.png`, fullPage: true });

await o.locator('.sub-plan-card', { hasText: 'Growth' }).click();
await o.locator('ion-chip', { hasText: '3 months' }).click(); await o.waitForTimeout(300);
console.log('total:', clean(await o.locator('.sub-total').innerText()));
console.log('checked:', await o.locator('.sub-plan-card[aria-checked=true]').innerText().then(clean));
await o.locator('ion-button', { hasText: 'Send payment' }).click(); await o.waitForTimeout(800);
console.log('no proof toast:', await toastText(o));
await o.waitForTimeout(3500);
await o.locator('input[type=file]').setInputFiles(`${out}/sub-en-light-top.png`); await o.waitForTimeout(2500);
await o.locator('ion-input', { hasText: 'Transaction' }).locator('input').fill('01003984 5521 7781');
await o.locator('ion-button', { hasText: 'Send payment' }).click(); await o.waitForTimeout(1500);
console.log('send toast:', await toastText(o));
console.log('pending:', clean(await o.locator('.sub-pending').innerText()));
await o.screenshot({ path: `${out}/sub-en-pending.png`, fullPage: true });
await o.locator('.sub-pending ion-button').click(); await o.waitForTimeout(700);
await o.locator('ion-alert button', { hasText: 'Cancel this payment' }).click(); await o.waitForTimeout(1500);
console.log('cancel toast:', await toastText(o));
console.log('history:', clean(await o.locator('ion-list', { hasText: 'Cancelled' }).innerText()));

// Banners: ending soon, late, locked.
for (const [days, name] of [[5, 'soon'], [-3, 'grace'], [-10, 'locked']]) {
  await setPaid(o, days);
  await o.goto(`${BASE}/owner/dashboard`); await o.waitForTimeout(1800);
  const b = o.locator('.sub-banner');
  console.log(`owner ${name}:`, (await b.count()) ? clean(await b.innerText()) : '(none)');
  if (name !== 'soon') await o.screenshot({ path: `${out}/sub-dash-${name}.png` });
}
await o.goto(`${BASE}/owner/more/subscription`); await o.waitForTimeout(1500);
console.log('locked status:', clean(await o.locator('.sub-status').innerText()));
await o.locator('.sub-banner, .sub-status').first().waitFor();

const s = await session('09 450 888 999');
await setPaid(s, -10); await s.goto(`${BASE}/owner/dashboard`); await s.waitForTimeout(1800);
console.log('staff banner:', (await s.locator('.sub-banner').count()) ? clean(await s.locator('.sub-banner').innerText()) : '(none)');
console.log('staff more row:', await s.locator('ion-item', { hasText: 'Gymo plan' }).count());
await s.goto(`${BASE}/owner/more/subscription`); await s.waitForTimeout(1200);
console.log('staff direct url:', new URL(s.url()).pathname);

const mem = await session('09 250 111 222');
console.log('member before:', await mem.locator('.sub-banner').count());
await setPaid(mem, -10); await mem.goto(`${BASE}/member/today`); await mem.waitForTimeout(1800);
console.log('member banner:', (await mem.locator('.sub-banner').count()) ? clean(await mem.locator('.sub-banner').innerText()) : '(none)');

// Burmese, dark and light, at 360px, while late.
for (const theme of ['dark', 'light']) {
  const m = await session('09 123 456 789', { width: 360 });
  await setPaid(m, -3);
  await setLook(m, 'my', theme);
  await m.goto(`${BASE}/owner/dashboard`); await m.waitForTimeout(1800);
  await m.screenshot({ path: `${out}/sub-my-${theme}-dash.png` });
  await m.goto(`${BASE}/owner/more/subscription`); await m.waitForTimeout(1800);
  await m.screenshot({ path: `${out}/sub-my-${theme}.png`, fullPage: true });
  const wide = await m.evaluate(() => [...document.querySelectorAll('.sub-plan-card, .sub-total, .sub-status, ion-segment')].filter((e) => e.scrollWidth > e.clientWidth + 1).length);
  console.log(`my ${theme} overflow:`, wide);
}
await setPaid(o, 23);
console.log('errors:', errors);
await browser.close();
if (errors.length) process.exit(1);
