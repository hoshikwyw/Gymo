// Daily cash close: the front desk takes a cash renewal, then closes the drawer without seeing what it
// should hold: counted note by note, with water paid out of the drawer and cash handed to the owner.
// It matches. The owner sees what is in the drawer now, every close and the month's short and over,
// the water in Expenses, and a short count of their own. Offline, closing waits for the internet.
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
p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text()) && errors.push(m.text()));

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
const drawer = async () => clean(await p.locator('.cash-drawer:visible').innerText());
const list = async () => ((await p.locator('.cash-closes:visible').count()) ? clean(await p.locator('.cash-closes:visible').innerText()) : '');
// The two demo closes are this month unless today is the 1st or 2nd.
const demoThisMonth = new Date().getDate() > 2;

// ---- the front desk takes 50,000 Ks cash, then opens the drawer from Home
await login('09 450 888 999', true);
await go('/owner/members/u_sumyat', 2200);
await p.locator('ion-button:visible', { hasText: 'Renew' }).first().click(); await p.waitForTimeout(1000);
await modal().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/renewed until/), 'the front desk renews Su Myat for cash');
await go('/owner/dashboard', 2000);
await p.locator('ion-item', { hasText: 'Cash drawer' }).click(); await p.waitForTimeout(1800);
console.log('drawer (desk):', await drawer());
expect((await drawer()).includes('by Ma Hnin') && (await drawer()).includes('count the cash'), 'the desk sees the last close and is asked to count');
expect(!/\d+,\d{3} Ks/.test(await drawer()), 'but not what the drawer should hold');
if (demoThisMonth) expect((await list()).includes('2,000 Ks short') && (await list()).includes('Matched'), 'their earlier closes are listed');

// ---- the count: by notes, water paid out, 50,000 Ks to the owner
await p.locator('.cash-drawer:visible ion-button', { hasText: 'Close the cash' }).click(); await p.waitForTimeout(900);
await modal().locator('ion-toggle').click(); await p.waitForTimeout(300);
const notes = modal().locator('.cash-notes ion-input input');
await notes.nth(0).fill('6'); await notes.nth(2).fill('2');
expect(clean(await modal().locator('.cash-notes-total').innerText()).includes('62,000 Ks'), 'six 10,000s and two 1,000s make 62,000 Ks');
await modal().locator('ion-button', { hasText: /^Add$/ }).click(); await p.waitForTimeout(400);
await modal().locator('.cash-out ion-select').click(); await p.waitForTimeout(600);
await p.locator('ion-action-sheet button', { hasText: 'Water' }).click(); await p.waitForTimeout(600);
const outInputs = modal().locator('.cash-out ion-input input');
await outInputs.nth(0).fill('1000'); await outInputs.nth(1).fill('Ice');
await modal().locator('ion-input', { hasText: 'Taken out' }).locator('input').fill('50000');
expect(clean(await modal().locator('.cash-left').innerText()).includes('12,000 Ks'), '12,000 Ks will stay in the drawer');
await p.screenshot({ path: `${out}/cash-count.png` });
await modal().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1600);
expect(await bodyHas(/Cash closed/), 'toast: Cash closed');
const result = clean(await p.locator('ion-alert').innerText());
console.log('result:', result);
expect(result.includes('The count matches') && result.includes('should be 62,000 Ks'), 'it matches: 13,000 left + 50,000 cash − 1,000 water');
await p.screenshot({ path: `${out}/cash-result.png` });
await p.locator('ion-alert button', { hasText: 'Done' }).click(); await p.waitForTimeout(800);
const after = await db();
const close = after.cashCloses.at(-1);
expect(close.closedBy === 'u_hnin' && close.difference === 0 && close.taken === 50000 && close.cashIn === 50000, 'the close is recorded');
expect(after.expenses.some((e) => e.cashCloseId === close.id && e.category === 'water' && e.amount === 1000), 'the water is an expense');
expect(after.payments.filter((x) => x.cashCloseId === close.id).length === 1, 'the close took the cash payment');

// ---- the owner
await login('09 123 456 789', false);
await go('/owner/dashboard/cash', 2000);
console.log('drawer (owner):', await drawer());
expect((await drawer()).includes('12,000 Ks'), 'the owner sees 12,000 Ks in the drawer');
const month = clean(await p.locator('.cash-month:visible').innerText());
console.log('month:', month);
expect(month.startsWith(demoThisMonth ? '3 closes' : '1 close') && month.includes(demoThisMonth ? '2,000 Ks short' : '0 Ks short'), 'and the month\'s closes, short and over');
await p.locator('.cash-closes:visible ion-item').first().click(); await p.waitForTimeout(900);
const detail = clean(await modal().innerText());
console.log('detail:', detail);
expect(detail.includes('Ma Hnin') && detail.includes('Paid out of the drawer −1,000 Ks') && detail.includes('Left in the drawer 12,000 Ks'),
  'a close opens line by line');
await modal().locator('ion-toolbar ion-button', { hasText: 'Close' }).click(); await p.waitForTimeout(700);

// ---- the owner counts short
await p.locator('.cash-drawer:visible ion-button', { hasText: 'Close the cash' }).click(); await p.waitForTimeout(900);
await modal().locator('ion-input', { hasText: 'Counted' }).locator('input').fill('10000');
await modal().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1600);
expect(clean(await p.locator('ion-alert').innerText()).includes('2,000 Ks short'), 'a count of 10,000 Ks is 2,000 Ks short');
await p.locator('ion-alert button', { hasText: 'Done' }).click(); await p.waitForTimeout(800);
expect((await list()).includes('2,000 Ks short'), 'the list shows it');
await p.screenshot({ path: `${out}/cash-owner.png` });

await go('/owner/dashboard/expenses', 2000);
expect(await bodyHas(/Water · Ice/) && await bodyHas(/from the cash drawer/), 'Expenses shows the water, from the cash drawer');

// ---- offline, closing waits for the internet
await go('/owner/dashboard/cash', 2000);
await ctx.setOffline(true); await p.waitForTimeout(800);
expect(await p.locator('.cash-drawer:visible ion-button[disabled]', { hasText: 'Close the cash' }).count() === 1 && await bodyHas(/needs the internet/),
  'offline the button waits for the internet');
await ctx.setOffline(false);

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
