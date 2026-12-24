// Membership types: the owner adds a Couple type (a second "student" is refused); the front desk renews
// Su Myat as a Student at the Student price, her page shows the type, and the next renewal offers it
// first; a member renewing in the app sees the types and their prices; the owner takes off the used
// Student type (it stays on old payments) and deletes the unused Couple type; the report shows income by type.
import { chromium } from 'playwright-core';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
const out = process.env.E2E_OUT ?? 'e2e/.out';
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
  await p.reload(); await p.waitForTimeout(1000);
  await p.locator('form input[type=tel]').fill(phone); await p.locator('form input[type=password]').fill('gymo1234');
  await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(2500);
}
const go = async (path, wait = 1800) => { await p.goto(`${BASE}${path}`); await p.waitForTimeout(wait); };
const bodyHas = async (re) => re.test(await p.locator('body').innerText());
const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('gymo-db-v1')));
const modal = () => p.locator('ion-modal.show-modal');
const card = () => p.locator('.membership-types:visible');
const chip = (text) => modal().locator('.type-picker .chip-button, .type-picker ion-chip, .type-picker button', { hasText: text }).first();

async function addType(name, rows) {
  await card().locator('ion-button', { hasText: 'Add type' }).click(); await p.waitForTimeout(900);
  await modal().locator('ion-input input').nth(0).fill(name);
  for (let i = 0; i < rows.length; i++) {
    if (i > 0) { await modal().locator('ion-button', { hasText: 'Add price' }).click(); await p.waitForTimeout(200); }
    await modal().locator('ion-input input').nth(2 + i * 2).fill(String(rows[i][0]));
    await modal().locator('ion-input input').nth(3 + i * 2).fill(String(rows[i][1]));
  }
  await modal().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
}

// ---- the owner's types
await login('09 123 456 789', true);
await go('/owner/more', 2000);
const list = clean(await card().innerText());
console.log('types:', list);
expect(list.includes('Student') && list.includes('1 month 35,000 Ks') && list.includes('Morning only'), 'the owner sees the Student and Morning only types');
await addType('Couple', [[1, 90000], [3, 250000]]);
expect(await bodyHas(/Membership type saved/) && clean(await card().innerText()).includes('3 months 250,000 Ks'), 'the owner adds a Couple type');
await addType('student', [[1, 30000]]);
expect(await bodyHas(/already a membership type with this name/), 'a second type called student is refused');
await modal().locator('ion-toolbar ion-button', { hasText: 'Cancel' }).click(); await p.waitForTimeout(800);
await card().scrollIntoViewIfNeeded();
await p.screenshot({ path: `${out}/membership-types.png` });

// ---- the front desk renews Su Myat as a Student
await login('09 450 888 999');
await go('/owner/members/u_sumyat', 2200);
await p.locator('ion-button:visible', { hasText: 'Renew' }).first().click(); await p.waitForTimeout(1000);
expect(await modal().locator('.type-picker').count() === 1, 'the renew form offers the membership types');
await chip('Student').click(); await p.waitForTimeout(400);
const chips = clean(await modal().locator('.chips').nth(1).innerText());
console.log('student chips:', chips);
expect(chips.includes('35,000 Ks') && chips.includes('95,000 Ks') && await bodyHas(/With a student card/), 'Student shows its own prices and who it is for');
expect(await modal().locator('input[type=number]').inputValue() === '35000', 'the amount is the Student price');
await p.screenshot({ path: `${out}/membership-types-renew.png` });
await modal().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/renewed until/), 'the front desk renews her');
const paid = (await db()).payments.filter((x) => x.memberId === 'u_sumyat').sort((a, b) => b.paidAt.localeCompare(a.paidAt))[0];
expect(paid.typeId === 'mt_student' && paid.amount === 35000, 'the payment is a Student payment of 35,000 Ks');
expect(clean(await p.locator('.type-tag:visible').innerText()) === 'Student', 'her membership shows Student');
expect(await bodyHas(/Cash · Student · 1 month/), 'the payment row shows the type');
await p.locator('ion-button:visible', { hasText: 'Renew' }).first().click(); await p.waitForTimeout(1000);
expect(await modal().locator('input[type=number]').inputValue() === '35000', 'the next renewal offers her Student price first');
await modal().locator('ion-toolbar ion-button', { hasText: 'Cancel' }).click(); await p.waitForTimeout(800);

// ---- a member renewing in the app
await login('09 250 111 222');
await go('/member/me', 2000);
await p.locator('ion-button:visible', { hasText: 'Renew in the app' }).click(); await p.waitForTimeout(1000);
await chip('Morning only').click(); await p.waitForTimeout(400);
expect(await bodyHas(/Pay 40,000 Ks to/), 'Ma Thiri sees the Morning only price to pay');
await modal().locator('ion-toolbar ion-button', { hasText: 'Cancel' }).click(); await p.waitForTimeout(800);

// ---- the owner takes off Student and deletes Couple
await login('09 123 456 789');
await go('/owner/more', 2000);
for (const [name, toast] of [['Student', /Taken off\. Old payments keep it/], ['Couple', /Membership type deleted/]]) {
  await card().locator('button.type-row', { hasText: name }).click(); await p.waitForTimeout(900);
  await modal().locator('ion-button', { hasText: 'Remove type' }).click(); await p.waitForTimeout(700);
  await p.locator('ion-alert button', { hasText: 'Remove type' }).click(); await p.waitForTimeout(1500);
  expect(await bodyHas(toast), `${name} is ${name === 'Student' ? 'taken off' : 'deleted'}`);
}
const after = clean(await card().innerText());
expect(after.includes('Student · taken off') && !after.includes('Couple'), 'Student stays as taken off, Couple is gone');
await go('/owner/members/u_sumyat', 2200);
expect(await bodyHas(/Cash · Student · 1 month/), 'her payment still shows Student');
await p.locator('ion-button:visible', { hasText: 'Renew' }).first().click(); await p.waitForTimeout(1000);
expect(!clean(await modal().locator('.type-picker').innerText()).includes('Student'), 'Student is no longer offered');
await modal().locator('ion-toolbar ion-button', { hasText: 'Cancel' }).click(); await p.waitForTimeout(800);

// ---- the report
await go('/owner/dashboard/report', 2500);
const report = clean(await p.locator('.type-report').innerText().catch(() => ''));
console.log('report:', report);
expect(report.includes('Student') && report.includes('35,000 Ks') && report.includes('Standard'), 'the report shows income by membership type');

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
