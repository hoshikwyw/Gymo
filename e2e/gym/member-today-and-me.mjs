// Member Today: check in with the gym code, tick exercises, finish a workout; edit the profile on Me.
import { chromium } from 'playwright-core';

const out = process.env.E2E_OUT ?? 'e2e/.out';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
const shot = (name) => page.screenshot({ path: `${out}/p4-${name}.png` });
const wait = (ms = 900) => page.waitForTimeout(ms);
const vis = (sel, opts) => page.locator(`${sel}:visible`, opts);
const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('gymo-db-v1')));
const toastText = () => page.evaluate(() => [...document.querySelectorAll('.tst-viewport .tst')].map((e) => e.innerText.replace(/\s+/g, ' ')));
const content = async () => (await page.locator('.ion-page:not(.ion-page-hidden) ion-content:visible').last().innerText()).replace(/\s+/g, ' ');
const loginAs = async (userId, lang = 'en') => {
  await page.evaluate(([userId, lang]) => {
    localStorage.setItem('gymo-session', JSON.stringify({ state: { userId, gymId: 'gym_powerhouse', role: 'member', lang }, version: 0 }));
  }, [userId, lang]);
  await page.goto(`${BASE}/member/today`);
  await wait(1500);
};

for (let i = 0; i < 20; i++) {
  try { await page.goto(`${BASE}/`); break; } catch { await wait(500); }
}
await page.evaluate(() => localStorage.clear());

// --- Ko Htet: expiring, not checked in, PPL plan day 0 (Push)
await loginAs('u_htet');
console.log('htet today:', (await content()).slice(0, 420));
await shot('1-today');
await vis('ion-button', { hasText: 'Finish workout' }).click();
await wait(500);
console.log('finish with none:', await toastText());
await vis('ion-button', { hasText: 'Check in' }).click();
await page.waitForTimeout(800);
// Without a camera the scanner opens the code form by itself.
const typeBtn = page.locator('ion-modal ion-button', { hasText: 'Type the code instead' });
const codeBox = page.locator('ion-modal ion-input input');
if (!(await codeBox.waitFor({ timeout: 4000 }).then(() => true, () => false))) await typeBtn.click();
await page.locator('ion-modal ion-input input').fill('BAHAN234');
await page.locator('ion-modal ion-button[type=submit]').click();
await wait(1300);
console.log('check in:', await toastText(), '| pill:', await vis('.checked-in-pill').innerText(), 'check-in buttons left:', await vis('.hero ion-button').count());
console.log('checkIns for htet:', (await db()).checkIns.filter((c) => c.memberId === 'u_htet').length);

// Tick two exercises, reload, they persist
await vis('ion-checkbox').nth(0).click();
await vis('ion-checkbox').nth(1).click();
await wait(300);
await page.reload();
await wait(1500);
const ticked = await page.evaluate(() => [...document.querySelectorAll('ion-checkbox')].filter((c) => c.offsetParent).map((c) => c.checked));
console.log('after reload ticked:', ticked, '|', (await content()).match(/\d of \d done/)?.[0]);
await shot('2-checklist');
await vis('ion-button', { hasText: 'Finish workout' }).click();
await wait(1500);
console.log('finish:', await toastText());
const htet = (await db()).users.find((u) => u.id === 'u_htet');
console.log('planDay now:', htet.planDay, 'logs:', JSON.stringify((await db()).workoutLogs));
console.log('after finish:', (await content()).slice(0, 300));
await shot('3-done');
await vis('ion-button', { hasText: 'Do another workout' }).click();
await wait(500);
console.log('another:', (await content()).match(/Pull[^]*?done/)?.[0]?.slice(0, 120));

// Me tab
await vis('ion-tab-button[tab="me"]').click();
await wait(1000);
console.log('me:', (await content()).slice(0, 400));
// "Edit profile" now sits under the name, not inside a card.
await vis('ion-button', { hasText: 'Edit profile' }).click();
await wait(800);
await page.locator('ion-modal ion-input input').nth(0).fill('Ko Htet Aung');
await page.locator('ion-modal ion-input input').nth(2).fill('173');
await page.locator('ion-modal ion-button', { hasText: 'Save' }).click();
await wait(1300);
console.log('profile:', await toastText(), JSON.stringify((await db()).users.find((u) => u.id === 'u_htet')).slice(0, 200));
await shot('4-me');

// --- Ma Thiri: already checked in today (seed)
await loginAs('u_thiri');
console.log('thiri pill:', await vis('.checked-in-pill').innerText());

// --- Aung Paing: expired, Burmese
await loginAs('u_paing', 'my');
console.log('paing:', (await content()).slice(0, 300));
console.log('paing has check-in button:', await vis('.hero ion-button', { hasText: 'ဝင်ရောက်မည်' }).count());
await shot('5-expired-my');

console.log('ERRORS', JSON.stringify(errors, null, 1));
await browser.close();
if (errors.length) process.exit(1);
