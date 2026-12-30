// Text size: the welcome screen has no text size switch; it is chosen in Settings, kept after logging out and in
// again, and changed back; the text
// really grows, and with large text the members list puts the status under the name instead of beside it.
import { chromium } from 'playwright-core';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
const errors = [];
const failures = [];
const browser = await chromium.launch({ channel: 'chrome' });
const expect = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};
const p = await (await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 })).newPage();
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket|Failed to load resource/.test(m.text()) && errors.push(m.text()));
const htmlClass = () => p.evaluate(() => document.documentElement.className);
const bodyPx = () => p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.welcome-head p')).fontSize));
const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('gymo-session')).state.textSize);

await p.goto(`${BASE}/welcome`); await p.waitForTimeout(1000);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
const before = await bodyPx();
expect(!/text-large/.test(await htmlClass()), 'text starts at Standard');
expect(await p.locator('.welcome-sheet ion-segment').count() === 1 && await p.locator('.welcome-mode ion-segment-button').count() === 3,
  'the welcome screen has only the Log in / Join / New gym switch, no text size');

// log in as the owner and choose Largest in Settings
const logIn = async () => {
  await p.locator('form input[type=tel]').fill('09 123 456 789'); await p.locator('form input[type=password]').fill('gymo1234');
  await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(2500);
};
await logIn();
await p.goto(`${BASE}/owner/more`); await p.waitForTimeout(2000);
const sizeRow = p.locator('.settings-list ion-item', { hasText: 'Text size' });
await sizeRow.scrollIntoViewIfNeeded();
await sizeRow.locator('ion-segment-button').nth(2).click(); await p.waitForTimeout(800);
expect(/text-larger/.test(await htmlClass()) && await saved() === 'larger', 'Settings sets Largest');

// log out and back in: the size is kept, and the text is about 30% bigger
await p.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('gymo-session'));
  s.state = { ...s.state, userId: null, gymId: null, role: null };
  localStorage.setItem('gymo-session', JSON.stringify(s));
});
await p.goto(`${BASE}/welcome`); await p.waitForTimeout(2000);
const after = await bodyPx();
console.log('welcome text:', before, '->', after);
expect(/text-larger/.test(await htmlClass()) && after > before * 1.2, 'logged out, the welcome text is about 30% bigger');
await logIn();
expect(/text-larger/.test(await htmlClass()) && await saved() === 'larger', 'the size is kept after logging in');
await p.goto(`${BASE}/owner/members`); await p.waitForTimeout(2000);
const row = p.locator('.ion-page:not(.ion-page-hidden) ion-item', { hasText: 'Ko Htet' }).first();
expect(await row.locator('.member-status-line').count() === 1 && await row.locator('.member-end').count() === 0, 'with large text the member status sits under the name');

// change it back in Settings
await p.goto(`${BASE}/owner/more`); await p.waitForTimeout(2000);
const setting = p.locator('.settings-list ion-item', { hasText: 'Text size' });
await setting.scrollIntoViewIfNeeded();
expect((await setting.innerText()).includes('Largest'), 'Settings shows Largest');
await setting.locator('ion-segment-button').nth(0).click(); await p.waitForTimeout(800);
expect(!/text-large/.test(await htmlClass()) && await saved() === 'normal' && await p.locator('body').innerText().then((t) => /Text size changed/.test(t)), 'Settings changes it back to Standard');
await p.goto(`${BASE}/owner/members`); await p.waitForTimeout(2000);
expect(await p.locator('.ion-page:not(.ion-page-hidden) .member-end').count() > 0, 'with standard text the status is beside the name again');

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
