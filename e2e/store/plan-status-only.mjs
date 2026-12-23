// The phone apps' build (VITE_STORE_RULES=true): the Gymo plan page and the home banner show the plan's
// status only. Google Play and the App Store don't allow paying for the plan, or pointing to another way
// to pay, inside the app, so there must be no prices, pay buttons, payment accounts or payment history.
import { chromium } from 'playwright-core';
const BASE = process.env.STORE_URL ?? 'http://localhost:5199';
const out = process.env.E2E_OUT ?? 'e2e/.out';
const errors = [];
const failures = [];
const browser = await chromium.launch({ channel: 'chrome' });
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const expect = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};

async function session(phone, { width = 375 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height: 812 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket/.test(m.text()) && errors.push(m.text()));
  await p.goto(`${BASE}/welcome`); await p.waitForTimeout(1000);
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1000);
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
  db.supportPhone = '09 777 000 111';
  localStorage.setItem('gymo-db-v1', JSON.stringify(db));
}, days);
/** Words that would mean paying, or a way to pay, is shown. */
const PAY_WORDS = /\bKs\b|ကျပ်|pay|kbzpay|wavepay|ayapay|screenshot|per month|ပေးချေ/i;

const o = await session('09 123 456 789');
for (const [days, name] of [[20, 'paid'], [5, 'soon'], [-3, 'grace'], [-10, 'locked']]) {
  await setPaid(o, days);
  await o.goto(`${BASE}/owner/dashboard`); await o.waitForTimeout(1800);
  const banner = (await o.locator('.sub-banner').count()) ? clean(await o.locator('.sub-banner').innerText()) : '';
  if (banner) {
    expect(!PAY_WORDS.test(banner), `${name} banner has no pay wording: "${banner}"`);
    expect(/See plan/.test(banner), `${name} banner button is "See plan"`);
  }
  await o.goto(`${BASE}/owner/more`); await o.waitForTimeout(1500);
  const row = clean(await o.locator('ion-item', { hasText: 'Gymo plan' }).innerText());
  expect(!PAY_WORDS.test(row), `${name} More row has no pay wording: "${row}"`);
  await o.goto(`${BASE}/owner/more/subscription`); await o.waitForTimeout(1800);
  const page = clean(await o.locator('ion-content').last().innerText());
  console.log(`${name} page:`, page);
  expect(!PAY_WORDS.test(page), `${name} plan page has no prices or pay wording`);
  expect((await o.locator('.sub-status').count()) === 1, `${name} plan page shows the status card`);
  expect((await o.locator('.sub-plan-card, .sub-total, .sub-pending, input[type=file], ion-segment').count()) === 0,
    `${name} plan page has no plan picker, total, waiting payment, screenshot or wallet choice`);
  expect((await o.locator('.sub-contact .contact-buttons').count()) === 1, `${name} plan page has the contact card with Call and Viber`);
  await o.screenshot({ path: `${out}/store-${name}.png`, fullPage: true });
}

// Burmese, dark and light, at 320px, while late.
for (const theme of ['dark', 'light']) {
  const m = await session('09 123 456 789', { width: 320 });
  await setPaid(m, -3);
  await setLook(m, 'my', theme);
  await m.goto(`${BASE}/owner/dashboard`); await m.waitForTimeout(1800);
  const banner = clean(await m.locator('.sub-banner').innerText());
  expect(!PAY_WORDS.test(banner), `my ${theme} banner has no pay wording: "${banner}"`);
  await m.screenshot({ path: `${out}/store-my-${theme}-dash.png` });
  await m.goto(`${BASE}/owner/more`); await m.waitForTimeout(1500);
  const row = clean(await m.locator('ion-item', { hasText: 'Gymo' }).first().innerText());
  expect(!PAY_WORDS.test(row), `my ${theme} More row has no pay wording: "${row}"`);
  await m.goto(`${BASE}/owner/more/subscription`); await m.waitForTimeout(1800);
  const page = clean(await m.locator('ion-content').last().innerText());
  expect(!PAY_WORDS.test(page), `my ${theme} plan page has no pay wording: "${page}"`);
  await m.screenshot({ path: `${out}/store-my-${theme}.png`, fullPage: true });
  const wide = await m.evaluate(() => [...document.querySelectorAll('.sub-status, .sub-contact, .sub-banner')]
    .filter((e) => e.scrollWidth > e.clientWidth + 1).length);
  expect(wide === 0, `my ${theme} nothing overflows at 320px`);
}

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
