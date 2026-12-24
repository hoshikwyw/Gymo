// Owner members list: filters, search, add a member, renew 3 months by KBZPay, assign a plan, remove.
import { chromium } from 'playwright-core';

const out = process.env.E2E_OUT ?? 'e2e/.out';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
const shot = (name) => page.screenshot({ path: `${out}/p2-${name}.png` });
const wait = (ms = 900) => page.waitForTimeout(ms);
// A screen's name is the large heading at the top of the shown page (the bar title stays empty until you scroll).
const title = () => page.evaluate(() => {
  const shown = [...document.querySelectorAll('.ion-page:not(.ion-page-hidden)')].pop();
  // Forms such as the plan editor have no large heading, only the bar title.
  return (shown?.querySelector('h1')?.innerText || shown?.querySelector('ion-title')?.innerText || '').trim();
});
const toasts = () => page.evaluate(() => document.body.innerText.match(/(Member added|Membership renewed[^\n]*|Plan assigned|Member removed|Saving…)/g));
const vis = (sel, opts) => page.locator(`${sel}:visible`, opts);

await page.goto(`${BASE}/`);
await page.evaluate(() => localStorage.clear());
await page.reload();
await wait(1200);
await page.getByText('Ko Zaw').click();
await wait(1500);
console.log('dashboard:', page.url(), await title());
console.log('dashboard text:', (await page.locator('.ion-page:not(.ion-page-hidden) ion-content:visible').first().innerText()).replace(/\s+/g, ' ').slice(0, 400));
await shot('1-dashboard');

// Open a member from "Renew soon"
await vis('ion-item', { hasText: 'Ko Htet' }).first().getByText('Ko Htet').click();
await wait();
console.log('from dashboard ->', page.url(), await title());
await vis('ion-back-button').first().click();
await wait();
console.log('back ->', page.url(), await title());

// Members tab: filters + search
await vis('ion-tab-button[tab="members"]').click();
await wait();
console.log('members:', page.url(), await title(), 'rows:', await vis('ion-list ion-item').count());
await shot('2-members');
await vis('ion-segment-button', { hasText: 'Expiring' }).click();
await wait(500);
console.log('expiring rows:', await vis('ion-list ion-item').count());
await vis('ion-segment-button', { hasText: 'All' }).click();
await wait(500);
await vis('ion-searchbar input').fill('paing');
await wait(600);
console.log('search "paing" rows:', await vis('ion-list ion-item').count());
await vis('ion-searchbar input').fill('');
await wait(400);

// Add member
await vis('ion-fab-button').click();
await wait(700);
await page.locator('ion-modal ion-input input').nth(0).fill('Hnin Wai');
await page.locator('ion-modal ion-input input').nth(1).fill('09 777 123 456');
await page.locator('ion-modal ion-button', { hasText: 'Save' }).click();
await wait(150);
console.log('toast while saving:', await toasts());
await wait(1500);
console.log('after add ->', page.url(), await title(), 'toasts:', await toasts());
await shot('3-new-member');

// Renew 3 months with KBZPay
await vis('ion-button', { hasText: 'Renew membership' }).click();
await wait(800);
await shot('4-renew-modal');
await page.locator('ion-modal ion-chip', { hasText: '3 months' }).click();
await page.locator('ion-modal ion-segment-button', { hasText: 'KBZPay' }).click();
await wait(300);
// The renew form also has a transaction number field for wallets now: read the amount by its type.
console.log('amount:', await page.locator('ion-modal input[type=number]').inputValue());
await page.locator('ion-modal ion-button', { hasText: 'Save' }).click();
await wait(1500);
console.log('after renew toasts:', await toasts());
const detail = (await page.locator('.ion-page:not(.ion-page-hidden) ion-content:visible').last().innerText()).replace(/\s+/g, ' ');
console.log('detail:', detail.slice(0, 500));
await shot('5-renewed');

// Assign plan
await vis('ion-select').first().click();
await wait(700);
await page.locator('ion-action-sheet button', { hasText: 'Push / Pull / Legs' }).click();
await wait(1500);
console.log('after assign toasts:', await toasts());

// Remove member
await vis('ion-button', { hasText: 'Remove member' }).click();
await wait(600);
await page.locator('ion-alert button', { hasText: 'Delete' }).click();
await wait(1600);
console.log('after remove ->', page.url(), await title(), 'toasts:', await toasts());
console.log('members rows now:', await vis('ion-list ion-item').count());

// Burmese dashboard
await page.evaluate(() => {
  const s = JSON.parse(localStorage.getItem('gymo-session'));
  s.state.lang = 'my';
  localStorage.setItem('gymo-session', JSON.stringify(s));
});
await page.goto(`${BASE}/owner/dashboard`);
await wait(1500);
await shot('6-dashboard-my');

console.log('ERRORS', JSON.stringify(errors, null, 1));
await browser.close();
if (errors.length) process.exit(1);
