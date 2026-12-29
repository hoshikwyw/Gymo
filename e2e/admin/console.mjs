// Admin app: only Gymo admins get in; payments confirmed and refused, plans, wallet accounts, Burmese at 320px, log out.
import { chromium } from 'playwright-core';
const BASE = process.env.ADMIN_URL ?? 'http://localhost:5198';
const out = process.env.E2E_OUT ?? 'e2e/.out';
const errors = [];
const browser = await chromium.launch({ channel: 'chrome' });
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket|ERR_/.test(m.text()) && errors.push(m.text()));
const page = () => p.locator('.ion-page:not(.ion-page-hidden)').last();
const toasts = async () => clean((await p.locator('body').innerText()).match(/(Welcome[^\n]*|This account is not[^\n]*|Wrong phone[^\n]*|Phone number or password[^\n]*|Please fill[^\n]*|Payment confirmed|Payment refused|Plan saved|Account saved|Account removed|Logged out|Support phone saved)/g)?.join(' | ') ?? '');
const path = () => new URL(p.url()).pathname;
const session = () => p.evaluate(() => JSON.parse(localStorage.getItem('gymo-session') ?? '{}').state?.userId ?? null);

await p.goto(`${BASE}/`); await p.waitForTimeout(1200);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200);
console.log('fresh / ->', path());
console.log('robots meta:', await p.locator('meta[name=robots]').getAttribute('content'), '| title:', await p.title());
console.log('robots.txt:', clean(await (await p.request.get(`${BASE}/robots.txt`)).text()));
console.log('login text:', clean(await page().locator('.admin-login').innerText()).slice(0, 160));
await p.screenshot({ path: `${out}/aa-login-en.png` });

async function login(phone, pw = 'gymo1234') {
  await page().locator('form input[type=tel]').fill(phone);
  await page().locator('form input[type=password]').fill(pw);
  await page().locator('form ion-button[type=submit]').click(); await p.waitForTimeout(2000);
}
// empty form
await page().locator('form ion-button[type=submit]').click(); await p.waitForTimeout(600);
console.log('empty:', await toasts());
// a member, a staff person, and a gym owner who is not on the team are all turned away
for (const phone of ['09 250 111 222', '09 450 888 999', '09 250 111 201', '09 000 000 000']) {
  await login(phone); console.log(phone, '->', path(), '| session', await session(), '|', await toasts());
  await p.waitForTimeout(3500);
}
await p.goto(`${BASE}/`); await p.waitForTimeout(1000);
console.log('still locked ->', path());

// the Gymo admin
await login('09 123 456 789');
console.log('admin ->', path(), '| session', await session(), '|', await toasts());
console.log('tab:', await page().locator('ion-segment.admin-tabs').getAttribute('value'));
console.log('stats:', clean(await page().locator('.stats').first().innerText()));
console.log('mrr:', clean(await page().locator('.admin-mrr').innerText()));
console.log('back button:', await page().locator('ion-back-button').count(), '| logout:', await page().locator('ion-toolbar ion-button', { hasText: 'Log out' }).count());
await p.screenshot({ path: `${out}/aa-overview.png` });

// Payments: confirm one, refuse the other
await page().locator('ion-segment-button').nth(1).click(); await p.waitForTimeout(800);
console.log('rows:', clean((await page().locator('ion-list ion-item').allInnerTexts()).slice(0, 2).join(' || ')));
await page().locator('ion-list ion-item').first().click(); await p.waitForTimeout(1500);
const sheet = p.locator('ion-modal.show-modal');
console.log('sheet:', clean(await sheet.locator('.admin-details').innerText()).slice(0, 200));
console.log('proof img:', await sheet.locator('.admin-proof img').count());
await sheet.locator('ion-button', { hasText: 'Confirm payment' }).click(); await p.waitForTimeout(700);
await p.locator('ion-alert button', { hasText: 'Confirm payment' }).click(); await p.waitForTimeout(1800);
console.log('approve:', await toasts());
await page().locator('ion-segment-button').nth(1).click(); await p.waitForTimeout(800);
const waitingRow = page().locator('ion-list ion-item', { hasText: /Waiting|Nova|Beast/ }).first();
await waitingRow.click(); await p.waitForTimeout(1200);
const notRecv = p.locator('ion-modal.show-modal ion-button', { hasText: 'Not received' });
if (await notRecv.count()) {
  await notRecv.click(); await p.waitForTimeout(700);
  await p.locator('ion-alert textarea').fill('Amount not received in WavePay');
  await p.locator('ion-alert button', { hasText: 'Not received' }).click(); await p.waitForTimeout(1800);
  console.log('reject:', await toasts());
} else { console.log('reject: no waiting payment left'); await p.locator('ion-modal.show-modal ion-button', { hasText: 'Close' }).last().click(); }
console.log('waiting tile:', clean(await page().locator('.stats .stat').first().innerText()));

// Gyms: search and change a plan
await page().locator('ion-segment-button').nth(2).click(); await p.waitForTimeout(800);
await page().locator('ion-searchbar input').fill('iron'); await p.waitForTimeout(400);
console.log('search iron:', await page().locator('ion-list ion-item').count());
await page().locator('ion-list ion-item').first().click(); await p.waitForTimeout(1200);
const g = p.locator('ion-modal.show-modal');
await g.locator('ion-chip', { hasText: '+1 month' }).click(); await p.waitForTimeout(300);
await g.locator('ion-button', { hasText: 'Save plan' }).click(); await p.waitForTimeout(600);
await p.locator('ion-alert button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
console.log('save plan:', await toasts());
await g.locator('ion-button', { hasText: 'Close' }).click(); await p.waitForTimeout(800);

// Accounts
await page().locator('ion-segment.admin-tabs ion-segment-button', { hasText: 'Accounts' }).click(); await p.waitForTimeout(800);
await page().locator('ion-item', { hasText: 'KBZPay' }).click(); await p.waitForTimeout(700);
await p.locator('ion-alert input').nth(0).fill('Gymo Co');
await p.locator('ion-alert input').nth(1).fill('09 777 000 111');
await p.locator('ion-alert button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
console.log('account:', await toasts(), '|', clean(await page().locator('ion-item', { hasText: 'KBZPay' }).innerText()));
await page().locator('ion-content').evaluate((c) => c.scrollToBottom()); await p.waitForTimeout(400);
await p.screenshot({ path: `${out}/aa-accounts.png` });

// reload keeps the admin in; unknown address goes home
await p.reload(); await p.waitForTimeout(1800);
console.log('reload ->', path(), '| console shown', await page().locator('.admin-tabs').count());
await p.goto(`${BASE}/owner/dashboard`); await p.waitForTimeout(1500);
console.log('/owner/dashboard ->', path());

// Burmese + dark at 320px, using the switch at the bottom
await p.setViewportSize({ width: 320, height: 700 });
await page().locator('ion-content').evaluate((c) => c.scrollToBottom()); await p.waitForTimeout(400);
await page().locator('.admin-lang ion-segment-button', { hasText: 'မြန်မာ' }).click(); await p.waitForTimeout(800);
await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('gymo-session')); s.state.theme = 'dark'; localStorage.setItem('gymo-session', JSON.stringify(s)); });
await p.reload(); await p.waitForTimeout(2000);
console.log('my title:', clean(await page().locator('ion-title').first().innerText()), '| segment:', clean(await page().locator('ion-segment.admin-tabs').innerText()));
const over = () => p.evaluate(() => [...document.querySelectorAll('.ion-page:not(.ion-page-hidden) *')]
  .filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && e.getBoundingClientRect().width > 0)
  .map((e) => `${e.tagName}.${e.className}`).slice(0, 5));
console.log('my overflow:', await over());
console.log('seg cut:', await page().locator('ion-segment.admin-tabs ion-segment-button').evaluateAll((bs) => bs.map((b) => {
  const l = b.querySelector('ion-label'); return l && l.scrollWidth > l.clientWidth + 1 ? l.textContent : null; }).filter(Boolean)));
await p.screenshot({ path: `${out}/aa-my-dark.png` });

// Log out
await page().locator('ion-toolbar ion-button').last().click(); await p.waitForTimeout(1500);
console.log('logout ->', path(), '| session', await session(), '|', clean(await page().locator('.admin-login h2').innerText()));
console.log('login my overflow:', await over());
await p.screenshot({ path: `${out}/aa-login-my-dark.png` });
await p.reload(); await p.waitForTimeout(1200);
console.log('after reload ->', path());
await browser.close();
console.log('errors:', errors.length ? errors : 'none');
if (errors.length) process.exit(1);
