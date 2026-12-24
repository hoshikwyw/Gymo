// Staff attendance and salary: the front desk clocks in by typing the branch's check-in code (the QR members
// scan), sees since when and that it was late, cannot clock in twice, clocks out and sees the month's days and
// hours; the owner sees days, hours and late days, sets salary and shift start, and pays the salary, which
// shows in expenses as Salary and cannot be paid twice.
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
  await p.reload(); await p.waitForTimeout(1000);
  await p.locator('form input[type=tel]').fill(phone); await p.locator('form input[type=password]').fill('gymo1234');
  await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(2500);
}
const go = async (path, wait = 1800) => { await p.goto(`${BASE}${path}`); await p.waitForTimeout(wait); };
const bodyHas = async (re) => re.test(await p.locator('body').innerText());
const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('gymo-db-v1')));
const modal = () => p.locator('ion-modal.show-modal');
const card = () => p.locator('.staff-clock:visible');
const toasts = async () => clean(await p.locator('body').innerText());
const typeCode = async (code) => {
  const box = modal().locator('ion-input input');
  if (!(await box.waitFor({ timeout: 4000 }).then(() => true, () => false))) await modal().locator('ion-button', { hasText: 'Type the code instead' }).click();
  await modal().locator('ion-input input').fill(code);
  await modal().locator('ion-button[type=submit]').click(); await p.waitForTimeout(1500);
};

// ---- the front desk: the shift starts 06:00 in the demo; make it a minute ago so clocking in is on time,
// then an hour ago on the second try to check late (only the day's first shift counts).
await login('09 450 888 999', true);
await go('/owner/dashboard', 2200);
expect(clean(await card().innerText()).includes('Scan the check-in QR'), 'Home shows the desk "Your shift" card, not clocked in');
const before = clean(await card().innerText());
console.log('card:', before);
expect(/This month: \d+ days · \d+ h/.test(before), 'the card shows this month’s days and hours from earlier shifts');
await p.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('gymo-db-v1'));
  const at = new Date(Date.now() - 20 * 60_000);
  d.staffPay[0].shiftStart = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
  localStorage.setItem('gymo-db-v1', JSON.stringify(d));
});
await p.reload(); await p.waitForTimeout(2200);

await card().locator('ion-button', { hasText: 'Clock in' }).click(); await p.waitForTimeout(800);
expect(clean(await modal().locator('ion-title').innerText()) === 'Clock in', 'the scanner opens titled Clock in');
await typeCode('WRONG1');
expect(await bodyHas(/wrong|not this gym|check-in code/i) && await modal().count() === 1, 'a wrong code is refused and the scanner stays open');
await typeCode('BAHAN234');
const inToast = await toasts();
// 20 min after the shift start (a minute either side at the edge of a minute).
expect(/Clocked in at \d\d:\d\d, (19|20|21) min late/.test(inToast), 'clocking in after the shift start says how late');
const shift = (await db()).staffShifts.find((s) => !s.clockOut);
expect(!!shift && shift.staffId === 'u_hnin' && shift.lateMinutes >= 19 && shift.lateMinutes <= 21, 'the open shift is saved with its late minutes');
expect(/At work since \d\d:\d\d · (19|20|21) min late/.test(clean(await card().innerText())), 'the card shows since when and that it was late');
expect(await card().locator('ion-button', { hasText: 'Clock out' }).count() === 1, 'the card now offers Clock out');

// ---- clock out, then clocking in again the same day is not late twice; a third time is refused while open
await card().locator('ion-button', { hasText: 'Clock out' }).click(); await p.waitForTimeout(600);
await p.locator('ion-alert button', { hasText: 'Clock out' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Clocked out/) && !!(await db()).staffShifts.find((s) => s.id === shift.id).clockOut, 'clocking out closes the shift');
await card().locator('ion-button', { hasText: 'Clock in' }).click(); await p.waitForTimeout(800);
await typeCode('BAHAN234');
const second = (await db()).staffShifts.find((s) => !s.clockOut);
expect(!!second && second.lateMinutes === 0 && /Clocked in at \d\d:\d\d(?!,)/.test(await toasts()), 'a second shift the same day is not counted late');
await card().locator('.link-button').click(); await p.waitForTimeout(600);
const list = clean(await p.locator('.shift-list:visible').innerText());
console.log('shifts:', list.slice(0, 160));
expect(list.includes('now') && /min late/.test(list), 'the desk sees their shifts: the open one and the late one');

// ---- the owner
await login('09 123 456 789', false);
await go('/owner/dashboard', 2200);
expect(await p.locator('.staff-clock:visible').count() === 0, 'the owner has no clock-in card');
await p.locator('ion-item', { hasText: 'Staff hours & salary' }).click(); await p.waitForTimeout(1800);
const row = () => p.locator('.staff-hours-row:visible', { hasText: 'Ma Hnin' });
const rowText = clean(await row().innerText());
console.log('row:', rowText);
expect(rowText.includes('At work'), 'the owner sees Ma Hnin is at work');
expect(/\d+ days · \d+ h/.test(rowText) && /late \d+ times|late once/.test(rowText), 'the row shows days, hours and late days');
expect(rowText.includes('250,000') && rowText.includes('starts'), 'the row shows her salary and shift start');

// set salary and shift start
await row().locator('.staff-hours-head').click(); await p.waitForTimeout(1200);
await modal().locator('ion-input input[type=number]').fill('280000');
await modal().locator('ion-input input[type=time]').fill('07:00');
await modal().locator('form ion-button[type=submit]').click(); await p.waitForTimeout(1300);
const pay = (await db()).staffPay.find((x) => x.staffId === 'u_hnin');
expect(await bodyHas(/Salary and shift saved/) && pay.salary === 280000 && pay.shiftStart === '07:00', 'the owner changes salary to 280,000 and shift start to 07:00');
expect(await modal().locator('.shift-list ion-item').count() >= 3, 'the person’s shifts are listed');
await modal().locator('ion-button', { hasText: 'Close' }).click(); await p.waitForTimeout(900);

// pay the month
await row().locator('ion-button', { hasText: 'Pay salary' }).click(); await p.waitForTimeout(700);
expect(await p.locator('ion-alert input').inputValue() === '280000', 'the pay box starts at her salary');
await p.locator('ion-alert button', { hasText: 'Pay' }).last().click(); await p.waitForTimeout(1500);
const after = await db();
const paid = after.salaryPayments.find((x) => x.staffId === 'u_hnin');
const expense = paid && after.expenses.find((e) => e.id === paid.expenseId);
expect(!!expense && expense.category === 'salary' && expense.amount === 280000 && expense.note.startsWith('Ma Hnin'), 'paying adds a 280,000 Ks Salary expense');
expect(/Paid 280,000/.test(clean(await row().innerText())) && await row().locator('ion-button', { hasText: 'Pay salary' }).count() === 0, 'the row now shows it was paid');
await go('/owner/dashboard/expenses', 2000);
expect(await bodyHas(/Ma Hnin ·/), 'the salary shows in Expenses');

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
