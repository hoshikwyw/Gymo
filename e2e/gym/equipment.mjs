// Equipment and repairs: Home counts machines out of order and services due; the front desk marks a
// machine out of order with a note, logs a repair with no cost and a service; members see what is out of
// order on Today; the owner logs a repair with a cost (saved as a repairs expense) and sees it in the
// machine's history, adds a machine and removes one.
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
const modal = () => p.locator('ion-modal.show-modal').last();
const machine = (name) => p.locator('.equipment-row:visible', { has: p.locator('h3', { hasText: new RegExp(`^${name}$`) }) });
const eq = (d, id) => d.equipment.find((e) => e.id === id);
const today = new Date().toLocaleDateString('en-CA');

// ---- Home and the list
await login('09 450 888 999', true);
await go('/owner/dashboard', 2200);
const link = p.locator('ion-item', { hasText: 'Equipment' });
expect(clean(await link.innerText()).includes('1 out of order · 1 service due'), 'Home: 1 out of order, 1 service due');
await link.click(); await p.waitForTimeout(1800);
expect(await bodyHas(/1 machine out of order/) && clean(await machine('Treadmill 2').innerText()).includes('Belt slips at high speed'),
  'Treadmill 2 is out of order: belt slips');
expect(await bodyHas(/1 service due/) && await machine('Rowing machine').evaluate((e) => !!e.closest('ion-list')), 'the rowing machine is due its service');

// ---- out of order
await machine('Treadmill 1').click(); await p.waitForTimeout(900);
await modal().locator('[data-testid=equipment-broken]').click(); await p.waitForTimeout(800);
await p.locator('ion-alert input').fill('Screen does not turn on');
await p.locator('ion-alert button', { hasText: 'Mark out of order' }).click(); await p.waitForTimeout(1500);
let d = await db();
expect(await bodyHas(/Treadmill 1 is marked out of order/) && !!eq(d, 'eq1').brokenAt && eq(d, 'eq1').brokenNote === 'Screen does not turn on'
  && eq(d, 'eq1').brokenBy === 'u_hnin', 'the desk marks Treadmill 1 out of order, with what is wrong');
await modal().locator('ion-button', { hasText: 'Close' }).click(); await p.waitForTimeout(700);

// ---- a repair at the desk, with no cost
await machine('Treadmill 2').click(); await p.waitForTimeout(900);
await modal().locator('[data-testid=equipment-fixed]').click(); await p.waitForTimeout(1000);
expect(await modal().locator('[data-testid=repair-cost]').count() === 0 && clean(await modal().innerText()).includes('The owner can add what it cost'),
  'the desk does not enter a cost');
await modal().locator('[data-testid=repair-note] input').fill('New belt');
await modal().locator('[data-testid=repair-save]').click(); await p.waitForTimeout(1500);
d = await db();
const fix = d.equipmentRepairs?.find((r) => r.equipmentId === 'eq2');
expect(await bodyHas(/Treadmill 2 works again/) && !eq(d, 'eq2').brokenAt && fix?.cost === 0 && fix.problem === 'Belt slips at high speed' && fix.note === 'New belt',
  'Treadmill 2 works again; the repair keeps what was wrong and what was done');

// ---- a service
await machine('Rowing machine').click(); await p.waitForTimeout(900);
await modal().locator('[data-testid=equipment-serviced]').click(); await p.waitForTimeout(1000);
await modal().locator('[data-testid=repair-save]').click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Rowing machine serviced today/) && eq(await db(), 'eq3').lastService === today && !(await bodyHas(/service due/)),
  'the rowing machine is serviced today and no longer due');

// ---- the member
await login('09 250 111 222', false);
await go('/member/today', 2200);
const card = clean(await p.locator('.out-of-order:visible').innerText());
expect(card.includes('1 machine out of order') && card.includes('Treadmill 1') && !card.includes('Treadmill 2'), 'Ma Thiri sees Treadmill 1 is out of order on Today');

// ---- the owner
await login('09 123 456 789', false);
await go('/owner/dashboard/equipment', 2000);
await machine('Treadmill 1').click(); await p.waitForTimeout(900);
await modal().locator('[data-testid=equipment-fixed]').click(); await p.waitForTimeout(1000);
await modal().locator('[data-testid=repair-note] input').fill('New screen');
await modal().locator('[data-testid=repair-cost] input').fill('45000');
await modal().locator('[data-testid=repair-save]').click(); await p.waitForTimeout(1500);
d = await db();
const ex = d.expenses.find((x) => x.note === 'Treadmill 1: New screen');
expect(await bodyHas(/Treadmill 1 works again/) && ex?.category === 'repairs' && ex.amount === 45000 && ex.spentOn === today,
  'the owner logs the repair for 45,000 Ks: a repairs expense today');
await machine('Treadmill 1').click(); await p.waitForTimeout(900);
const history = clean(await modal().innerText());
expect(history.includes('Repairs and services') && history.includes('45,000 Ks') && history.includes('Screen does not turn on → New screen'),
  'the owner sees the repair and its cost in the history');
await modal().locator('ion-button', { hasText: 'Close' }).click(); await p.waitForTimeout(700);

await p.locator('[data-testid=equipment-add]').click(); await p.waitForTimeout(900);
await modal().locator('[data-testid=equipment-name] input').fill('Bike 1');
await modal().locator('ion-chip', { hasText: /^\s*Cardio\s*$/ }).click();
await modal().locator('ion-chip', { hasText: '6 months' }).click();
await modal().locator('[data-testid=equipment-save]').click(); await p.waitForTimeout(1500);
const bike = (await db()).equipment.find((e) => e.name === 'Bike 1');
expect(await bodyHas(/Bike 1 added/) && bike?.area === 'Cardio' && bike.serviceMonths === 6 && bike.lastService === today,
  'the owner adds Bike 1 in Cardio, serviced every 6 months');

await machine('Smith machine').click(); await p.waitForTimeout(900);
await modal().locator('ion-button', { hasText: 'Edit' }).click(); await p.waitForTimeout(1200);
await modal().locator('ion-button', { hasText: 'Remove machine' }).click(); await p.waitForTimeout(800);
await p.locator('ion-alert button', { hasText: 'Remove' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Smith machine removed/) && !eq(await db(), 'eq6'), 'the owner removes the Smith machine (never repaired: gone)');

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
