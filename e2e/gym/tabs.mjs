// Every member and owner tab opens and shows its heading; the owner stays on the dashboard after a reload.
import { chromium } from 'playwright-core';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => ['error','warning'].includes(m.type()) && errors.push(m.text()));
// Each screen's name is the large heading at the top of the shown page (the bar title stays empty until you scroll).
const missing = [];
const vis = async () => {
  const title = await page.evaluate(() => {
    const shown = [...document.querySelectorAll('.ion-page:not(.ion-page-hidden)')].pop();
    return shown?.querySelector('h1')?.innerText.trim() ?? '';
  });
  if (!title) missing.push(page.url());
  return title;
};
await page.goto(`${BASE}/`);
await page.waitForTimeout(1200);
console.log('count tab=me', await page.locator('ion-tab-button[tab="me"]').count());
await page.getByText('Ma Thiri').click();
await page.waitForTimeout(1200);
console.log(page.url(), await vis(), 'count tab=me', await page.locator('ion-tab-button[tab="me"]').count());
for (const tab of ['progress', 'community', 'me', 'today']) {
  await page.locator(`ion-tab-button[tab="${tab}"]:visible`).click();
  await page.waitForTimeout(900);
  console.log(tab, '->', page.url(), '| titles:', await vis());
}
// owner after member: logout then login owner
await page.locator('ion-tab-button[tab="me"]:visible').click();
await page.waitForTimeout(800);
// Log out: a row at the bottom of the settings list since the password-reset part (no confirmation).
await page.locator('.settings-list.log-out ion-item:visible', { hasText: 'Log out' }).click();
await page.waitForTimeout(1000);
await page.getByText('Ko Zaw').click();
await page.waitForTimeout(1200);
for (const tab of ['members', 'more', 'dashboard']) {
  await page.locator(`ion-tab-button[tab="${tab}"]:visible`).click();
  await page.waitForTimeout(900);
  console.log(tab, '->', page.url(), '| titles:', await vis());
}
await page.reload(); await page.waitForTimeout(1200);
console.log('after reload', page.url(), await vis());
console.log('ERRORS', errors, '| screens with no heading:', missing);
await browser.close();
if (errors.length || missing.length) process.exit(1);
