// Discounts and promo codes: the owner sees the running code and the ended sale, makes a sale for
// everyone (a code another discount uses is refused); the front desk renews Ko Htet with the New Year
// code; Ma Thiri renewing in the app gets the sale at once, a wrong code is refused and NEWYEAR takes
// 20% off what she pays; the owner sees what New Year gave, deletes the unused sale and stops New Year.
import { chromium } from 'playwright-core';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
const errors = [];
const failures = [];
const browser = await chromium.launch({ channel: 'chrome' });
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const expect = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  if (!ok) failures.push(what);
};
const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket|Failed to load resource/.test(m.text()) && errors.push(m.text()));

async function login(phone, clear) {
  await p.goto(`${BASE}/welcome`); await p.waitForTimeout(1000);
  await p.evaluate((clear) => (clear ? localStorage.clear() : localStorage.removeItem('gymo-session')), clear);
  for (let tries = 0; tries < 3; tries++) {
    await p.goto(`${BASE}/welcome`);
    if (await p.locator('form input[type=tel]').waitFor({ timeout: 8000 }).then(() => true, () => false)) break;
  }
  await p.locator('form input[type=tel]').fill(phone); await p.locator('form input[type=password]').fill('gymo1234');
  await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(2500);
}
const go = async (path, wait = 1800) => { await p.goto(`${BASE}${path}`); await p.waitForTimeout(wait); };
const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('gymo-db-v1')));
const page = () => p.locator('.ion-page:not(.ion-page-hidden)').last();
const modal = () => p.locator('ion-modal.show-modal').last();
const bodyHas = async (re) => re.test(await p.locator('body').innerText());
const day = (n) => p.evaluate((n) => {
  const d = new Date(Date.now() + n * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}, n);
const newDiscount = async (name, kind, value, code) => {
  await page().locator('[data-testid=discount-add]').click(); await p.waitForTimeout(1000);
  await modal().locator('[data-testid=discount-name] input').fill(name);
  await modal().locator('ion-chip', { hasText: kind }).click();
  await modal().locator('[data-testid=discount-value] input').fill(String(value));
  await modal().locator('[data-testid=discount-from] input').fill(await day(0));
  await modal().locator('[data-testid=discount-to] input').fill(await day(7)); await p.waitForTimeout(300);
  if (code) {
    await modal().locator('ion-chip', { hasText: 'With a code' }).click();
    await modal().locator('[data-testid=discount-code] input').fill(code);
  }
  await modal().locator('[data-testid=discount-save]').click(); await p.waitForTimeout(1500);
};

// ---- The owner's discounts
await login('09 123 456 789', true);
await go('/owner/dashboard', 2200);
expect(clean(await page().locator('ion-item', { hasText: 'Discounts' }).innerText()).includes('1 running'), 'Home: Discounts, 1 running');
await go('/owner/dashboard/discounts', 2000);
const start = clean(await page().innerText());
expect(start.includes('Running') && start.includes('New Year · 20% off') && start.includes('Code NEWYEAR')
  && start.includes('Ended') && start.includes('Opening week · 5,000 Ks off') && start.includes('For everyone'), 'the running code and the ended sale');
await newDiscount('Thingyan sale', 'Kyats', 5000);
const sale = (await db()).discounts.find((d) => d.name === 'Thingyan sale');
expect(await bodyHas(/Discount saved/) && sale?.kind === 'amount' && sale.value === 5000 && sale.code === null, 'a 5,000 Ks sale for everyone');
await newDiscount('Copy', 'Percent', 10, 'newyear');
expect(await bodyHas(/Another discount already uses this code/), 'a code another discount uses is refused');
await modal().locator('ion-button', { hasText: 'Cancel' }).click(); await p.waitForTimeout(800);

// ---- The front desk renews Ko Htet with the New Year code
await login('09 450 888 999', false);
await go('/owner/members/u_htet', 2200);
await p.locator('ion-button:visible', { hasText: 'Renew membership' }).first().click(); await p.waitForTimeout(1200);
await modal().locator('ion-chip', { hasText: '1 month' }).first().click();
await modal().locator('[data-testid=renew-discounts] ion-chip', { hasText: 'New Year' }).click(); await p.waitForTimeout(400);
expect(await modal().locator('input[type=number]').first().inputValue() === '40000', 'New Year takes 20% off: 40,000 Ks');
await modal().locator('ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1800);
const paid = (await db()).payments.filter((x) => x.memberId === 'u_htet').sort((a, b) => b.paidAt.localeCompare(a.paidAt))[0];
expect(paid.amount === 40000 && paid.discountId === 'dc_newyear' && paid.discountOff === 10000, 'the payment keeps the discount and what came off');

// ---- Ma Thiri renews in the app
await login('09 250 111 222', false);
await go('/member/me', 2200);
await p.locator('ion-button:visible', { hasText: 'Renew in the app' }).first().click(); await p.waitForTimeout(1200);
await modal().locator('ion-chip', { hasText: '1 month' }).click(); await p.waitForTimeout(300);
expect(clean(await modal().locator('[data-testid=renew-off]').innerText()).includes('Thingyan sale: 5,000 Ks off') && await bodyHas(/Pay 45,000 Ks to/),
  'the sale for everyone comes off at once');
await modal().locator('[data-testid=renew-code] input').fill('NOPE1'); await modal().locator('[data-testid=renew-code-check]').click(); await p.waitForTimeout(1200);
expect(await bodyHas(/This code is not valid/), 'a wrong code is refused');
await modal().locator('[data-testid=renew-code] input').fill('newyear'); await modal().locator('[data-testid=renew-code-check]').click(); await p.waitForTimeout(1200);
expect(await bodyHas(/Pay 40,000 Ks to/), 'NEWYEAR: she pays 40,000 Ks');
const png = await p.screenshot({ type: 'png' });
await modal().locator('input[type=file]').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: png }); await p.waitForTimeout(2500);
await modal().locator('ion-input:not([data-testid=renew-code]) input').fill('KP 5555 0000 11');
await modal().locator('ion-button', { hasText: 'Send' }).click(); await p.waitForTimeout(1800);
const asked = (await db()).renewalRequests.find((r) => r.memberId === 'u_thiri' && r.status === 'pending');
expect(asked?.amount === 40000 && asked.discountId === 'dc_newyear' && asked.discountOff === 10000, 'her request keeps the code\'s discount');

// ---- The owner sees what it gave, deletes the unused sale and stops New Year
await login('09 123 456 789', false);
await go('/owner/dashboard/discounts', 2000);
expect(clean(await page().locator('[data-testid=discount-row]', { hasText: 'New Year' }).innerText()).includes('Used 1 of 30 · 10,000 Ks given'),
  'New Year: used 1 of 30, 10,000 Ks given');
await page().locator('[data-testid=discount-row]', { hasText: 'Thingyan sale' }).locator('[data-testid=discount-stop]').click(); await p.waitForTimeout(700);
expect(await bodyHas(/never used, so it is deleted/), 'the unused sale will be deleted');
await p.locator('ion-alert button', { hasText: 'Stop' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Discount deleted/) && !(await db()).discounts.some((d) => d.name === 'Thingyan sale'), 'deleted');
await page().locator('[data-testid=discount-row]', { hasText: 'New Year' }).locator('[data-testid=discount-stop]').click(); await p.waitForTimeout(700);
await p.locator('ion-alert button', { hasText: 'Stop' }).click(); await p.waitForTimeout(1500);
const ny = (await db()).discounts.find((d) => d.id === 'dc_newyear');
expect(await bodyHas(/Discount stopped/) && !!ny.stoppedAt, 'New Year is stopped');
const ended = clean(await page().innerText());
expect(!ended.includes('Running') && ended.indexOf('Ended') < ended.indexOf('New Year') && ended.includes('Stopped'), 'it moves to Ended, marked Stopped');

expect(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
await browser.close();
if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
console.log('\nall passed');
