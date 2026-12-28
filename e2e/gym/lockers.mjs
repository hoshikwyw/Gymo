// Lockers: Home shows how many are free; the front desk rents a free locker to a member from the grid,
// extends a locker that ends soon, takes one back, and rents one from a member's page; the member sees
// their locker on Me; the owner sets the monthly rent, adds lockers by range and removes one.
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
  // On a busy machine the first load after signing out can miss the form: load the welcome page again.
  for (let tries = 0; tries < 3; tries++) {
    await p.goto(`${BASE}/welcome`);
    if (await p.locator('form input[type=tel]').waitFor({ timeout: 8000 }).then(() => true, () => false)) break;
  }
  await p.locator('form input[type=tel]').fill(phone); await p.locator('form input[type=password]').fill('gymo1234');
  await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(2500);
}
const go = async (path, wait = 1800) => { await p.goto(`${BASE}${path}`); await p.waitForTimeout(wait); };
const bodyHas = async (re) => re.test(await p.locator('body').innerText());
const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('gymo-db-v1')));
const modal = () => p.locator('ion-modal.show-modal');
const tile = (n) => p.locator('.locker-tile:visible').filter({ has: p.locator('.locker-number', { hasText: new RegExp(`^${n}$`) }) });
const alertButton = async (text) => { await p.locator('ion-alert button', { hasText: text }).click(); await p.waitForTimeout(1500); };
const rentalsOf = (d, memberId, lockerId) => (d.lockerRentals ?? []).filter((r) => r.memberId === memberId && r.lockerId === lockerId);

// ---- Home and the grid
await login('09 450 888 999', true);
await go('/owner/dashboard', 2200);
const link = p.locator('ion-item', { hasText: 'Lockers' });
expect(clean(await link.innerText()).includes('18 free of 20'), 'Home: 18 free of 20');
await link.click(); await p.waitForTimeout(1800);
expect(await p.locator('.locker-tile:visible').count() === 20, 'the grid shows 20 lockers');
expect(await tile(7).evaluate((e) => e.classList.contains('ending')) && clean(await tile(7).innerText()).includes('Ko Htet'),
  'locker 7 is Ko Htet\'s and ends soon');
expect(await tile(3).evaluate((e) => e.classList.contains('taken')) && clean(await tile(3).innerText()).includes('Ma Thiri'), 'locker 3 is Ma Thiri\'s');

// ---- rent a free locker from the grid
await tile(5).click(); await p.waitForTimeout(900);
await modal().locator('ion-button', { hasText: /^\s*Rent\s*$/ }).click(); await p.waitForTimeout(1200);
await modal().locator('[data-testid=locker-member-search] input').fill('Nay'); await p.waitForTimeout(700);
await modal().locator('ion-item', { hasText: 'Nay Lin' }).click(); await p.waitForTimeout(500);
await modal().locator('ion-chip', { hasText: '3 months' }).click(); await p.waitForTimeout(400);
const save = modal().locator('[data-testid=locker-rent-save]');
expect(clean(await save.innerText()).includes('30,000 Ks'), 'the price for 3 months is 30,000 Ks');
await save.click(); await p.waitForTimeout(1800);
let d = await db();
const naylin = rentalsOf(d, 'u_naylin', 'lk5')[0];
const pay = d.payments.find((x) => x.id === naylin?.paymentId);
expect(await bodyHas(/Locker 5 is rented until/) && pay?.amount === 30000 && pay.lockerMonths === 3 && pay.method === 'cash' && !pay.months,
  'locker 5 is rented to Nay Lin: 30,000 Ks cash, 3 months of locker, no membership months');
expect(clean(await tile(5).innerText()).includes('Nay Lin'), 'the grid shows locker 5 taken by Nay Lin');

// ---- extend the one that ends soon
await tile(7).click(); await p.waitForTimeout(900);
expect(clean(await modal().innerText()).includes('Ko Htet'), 'the sheet shows who has locker 7');
await modal().locator('ion-button', { hasText: 'Extend' }).click(); await p.waitForTimeout(1200);
expect(clean(await modal().innerText()).includes('Added after the current rent'), 'extending starts after the current rent');
const before = rentalsOf(await db(), 'u_htet', 'lk7')[0];
await modal().locator('[data-testid=locker-rent-save]').click(); await p.waitForTimeout(1800);
const htet = rentalsOf(await db(), 'u_htet', 'lk7').sort((a, b) => a.fromDate.localeCompare(b.fromDate));
const dayAfter = new Date(`${before.until}T12:00:00`); dayAfter.setDate(dayAfter.getDate() + 1);
expect(htet.length === 2 && htet[1].fromDate === dayAfter.toLocaleDateString('en-CA'), 'Ko Htet\'s locker is extended from the day after it ended');
expect(!(await tile(7).evaluate((e) => e.classList.contains('ending'))), 'locker 7 no longer ends soon');

// ---- take one back
await tile(3).click(); await p.waitForTimeout(900);
await modal().locator('ion-button', { hasText: 'Take back' }).click(); await p.waitForTimeout(800);
await alertButton('Take back');
d = await db();
expect(await bodyHas(/Locker 3 is free again/) && !!d.lockerRentals.find((r) => r.id === 'lr1').endedAt, 'the desk takes locker 3 back from Ma Thiri');
expect(await tile(3).evaluate((e) => e.classList.contains('free')), 'locker 3 is free again');

// ---- rent from a member's page
await go('/owner/members/u_paing', 2200);
const row = p.locator('.member-locker:visible ion-item');
await row.scrollIntoViewIfNeeded();
expect(clean(await row.innerText()).includes('Rent one'), 'Aung Paing has no locker yet');
await row.click(); await p.waitForTimeout(1200);
await modal().locator('ion-chip', { hasText: /^\s*10\s*$/ }).click(); await p.waitForTimeout(400);
await modal().locator('ion-segment-button', { hasText: 'KBZPay' }).click(); await p.waitForTimeout(400);
await modal().locator('ion-input', { hasText: 'Transaction number' }).locator('input').fill('01003984099999'); await p.waitForTimeout(300);
await modal().locator('[data-testid=locker-rent-save]').click(); await p.waitForTimeout(2000);
d = await db();
expect(rentalsOf(d, 'u_paing', 'lk10').length === 1 && d.payments.some((x) => x.memberId === 'u_paing' && x.lockerMonths === 1 && x.method === 'kbzpay'),
  'the desk rents locker 10 to Aung Paing by KBZPay from his page');
expect(clean(await row.innerText()).includes('Locker 10'), 'his page shows locker 10');
expect(await bodyHas(/Locker · 1 month/), 'his payments show "Locker · 1 month"');

// ---- the member
await login('09 420 333 444', false);
await go('/member/me', 2200);
expect(clean(await p.locator('.my-locker:visible').innerText()).includes('Your locker: 7'), 'Ko Htet sees his locker on Me');

// ---- the owner
await login('09 123 456 789', false);
await go('/owner/dashboard/lockers', 2000);
await p.locator('[data-testid=locker-setup]').click(); await p.waitForTimeout(900);
await modal().locator('[data-testid=locker-price] input').fill('12000');
await modal().locator('ion-button', { hasText: 'Save rent' }).click(); await p.waitForTimeout(1300);
expect(await bodyHas(/Locker rent saved/) && (await db()).gyms[0].lockerPrice === 12000, 'the owner sets the rent to 12,000 Ks');
await modal().locator('[data-testid=locker-numbers] input').fill('A1-A3');
await modal().locator('ion-button', { hasText: 'Add lockers' }).click(); await p.waitForTimeout(1300);
expect(await bodyHas(/3 lockers added/) && (await db()).lockers.length === 23, 'the owner adds A1 to A3');
await modal().locator('[data-testid=locker-numbers] input').fill('a2');
await modal().locator('ion-button', { hasText: 'Add lockers' }).click(); await p.waitForTimeout(1300);
expect(await bodyHas(/already used at this branch/) && (await db()).lockers.length === 23, 'a number already used is refused');
await modal().locator('ion-button', { hasText: 'Close' }).click(); await p.waitForTimeout(900);
await tile(20).click(); await p.waitForTimeout(900);
await modal().locator('ion-button', { hasText: 'Remove locker' }).click(); await p.waitForTimeout(800);
await alertButton('Remove');
expect(await bodyHas(/Locker 20 removed/) && !(await db()).lockers.some((l) => l.id === 'lk20'), 'the owner removes locker 20 (never rented: gone)');

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
