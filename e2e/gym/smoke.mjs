// Quick tour: demo owner login, More, switch to Burmese, log out, join a gym with its code as a new member.
import { chromium } from 'playwright-core';

const out = process.env.E2E_OUT ?? 'e2e/.out';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));

const shot = async (name) => page.screenshot({ path: `${out}/${name}.png` });
const visibleText = () => page.evaluate(() => {
  const pages = [...document.querySelectorAll('.ion-page:not(.ion-page-hidden)')];
  return pages.map((p) => p.innerText.replace(/\s+/g, ' ').slice(0, 200)).join(' || ');
});

await page.goto(`${BASE}/`);
await page.waitForTimeout(1500);
console.log('URL1', page.url());
await shot('1-welcome');

// Demo login as owner
await page.getByText('Ko Zaw').click();
await page.waitForTimeout(1200);
console.log('URL2', page.url(), '|', await visibleText());
await shot('2-owner');

await page.locator('ion-tab-button[tab="more"]').click();
await page.waitForTimeout(800);
console.log('URL3', page.url(), '|', await visibleText());
await shot('3-owner-more');

// Switch language to Burmese
await page.locator('ion-segment-button:visible', { hasText: 'မြန်မာ' }).click();
await page.waitForTimeout(800);
await shot('4-burmese');

// Log out: a row at the bottom of the settings list since the password-reset part (no confirmation).
await page.locator('.settings-list.log-out ion-item:visible', { hasText: 'ထွက်မည်' }).click();
await page.waitForTimeout(1000);
console.log('URL4', page.url());

// Join as new member with gym code
await page.locator('ion-segment ion-segment-button:visible', { hasText: 'ဂျင်ဝင်မည်' }).click();
await page.waitForTimeout(300);
await page.locator('form ion-input:visible').nth(0).locator('input').fill('power1');
await page.locator('form ion-input:visible').nth(1).locator('input').fill('Test User');
await page.locator('form ion-input:visible').nth(2).locator('input').fill('09 111 222 333');
await page.locator('form ion-input:visible').nth(3).locator('input').fill('testuser1');
await page.locator('form ion-button[type=submit]').click();
await page.waitForTimeout(400);
await shot('5-join-loading');
await page.waitForTimeout(1500);
console.log('URL5', page.url(), '|', await visibleText());
await shot('6-member');

await page.locator('ion-tab-button[tab="me"]').click();
await page.waitForTimeout(800);
console.log('URL6', page.url(), '|', await visibleText());

console.log('ERRORS', JSON.stringify(errors, null, 1));
await browser.close();
if (errors.length) process.exit(1);
