// Expenses and profit: the owner opens Expenses from Home, adds a one-off cost, a monthly cost (this
// month's is added by itself), changes and deletes an expense, stops the monthly cost, downloads the
// month for Excel, and sees profit in the monthly report.
import { readFileSync } from 'node:fs';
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
const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, acceptDownloads: true });
const p = await ctx.newPage();
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket/.test(m.text()) && errors.push(m.text()));

async function login(phone, clear) {
  await p.goto(`${BASE}/welcome`); await p.waitForTimeout(1000);
  await p.evaluate((clear) => (clear ? localStorage.clear() : localStorage.removeItem('gymo-session')), clear);
  await p.reload(); await p.waitForTimeout(1000);
  await p.locator('form input[type=tel]').fill(phone); await p.locator('form input[type=password]').fill('gymo1234');
  await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(2500);
}
const bodyHas = async (re) => re.test(await p.locator('body').innerText());
const modal = () => p.locator('ion-modal.show-modal');
const page = () => p;
const total = async () => clean(await page().locator('.expenses-total .big-number').innerText());
const list = async () => clean(await page().locator('.expense-list').innerText());
const today = new Date().getDate();

// ---- from Home to Expenses
await login('09 123 456 789', true);
await p.locator('ion-item', { hasText: 'Expenses' }).click(); await p.waitForTimeout(1800);
console.log('total:', await total(), '| list:', await list());
expect((await total()).includes('355,000'), 'the demo month shows 355,000 Ks spent');
expect((await list()).includes('Rent') && (await list()).includes('monthly'), 'rent is marked as a monthly cost');

// ---- a one-off cost
const fill = async (category, amount, note) => {
  await modal().locator('ion-chip', { hasText: category }).click();
  const inputs = modal().locator('ion-input input');
  await inputs.nth(0).fill(String(amount));
  if (note) await inputs.nth(2).fill(note);
};
await page().locator('ion-button:visible', { hasText: 'Add an expense' }).click(); await p.waitForTimeout(900);
await fill('Water', 20000, 'December water');
await modal().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Expense added/), 'toast: Expense added');
expect((await total()).includes('375,000'), 'the total goes up to 375,000 Ks');

// ---- a monthly cost: this month's is added at once if its day has come
await page().locator('ion-button:visible', { hasText: 'Add an expense' }).click(); await p.waitForTimeout(900);
await fill('Salaries', 400000, 'Ma Hnin');
await modal().locator('ion-toggle').click(); await p.waitForTimeout(300);
await p.screenshot({ path: `${out}/expenses-add.png` });
await modal().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Monthly cost added/), 'toast: Monthly cost added');
const monthly = clean(await page().locator('.monthly-costs').innerText());
console.log('monthly:', monthly);
expect(monthly.includes('Salaries') && monthly.includes(`every month on day ${Math.min(28, today)}`), 'it is listed under Every month');
// The day is today, or the 28th at the latest: it has always come, so this month's salaries are added at once.
expect((await list()).includes('Salaries'), 'this month\'s salaries were added (the day has come)');

// ---- change and delete an expense
await page().locator('.expense-list ion-item', { hasText: 'Water' }).click(); await p.waitForTimeout(900);
await modal().locator('ion-input input').first().fill('25000');
await modal().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Expense saved/) && (await list()).includes('25,000'), 'the owner corrects an amount');
await page().locator('.expense-list ion-item', { hasText: 'Water' }).click(); await p.waitForTimeout(900);
await modal().locator('ion-button', { hasText: 'Delete expense' }).click(); await p.waitForTimeout(700);
await p.locator('ion-alert button', { hasText: 'Delete' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Expense deleted/) && !(await list()).includes('Water'), 'and deletes one');

// ---- stop the monthly cost: what was added stays
await page().locator('.monthly-costs ion-item', { hasText: 'Salaries' }).click(); await p.waitForTimeout(900);
await modal().locator('ion-button', { hasText: 'Stop this monthly cost' }).click(); await p.waitForTimeout(700);
await p.locator('ion-alert button', { hasText: 'Stop this monthly cost' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Monthly cost stopped/), 'toast: Monthly cost stopped');
expect(!clean(await page().locator('ion-content:visible').last().innerText()).includes('every month on day ' + Math.min(28, today) + ' 400,000'),
  'it is gone from Every month');
await p.screenshot({ path: `${out}/expenses-page.png` });

// ---- download the month
const [dl] = await Promise.all([p.waitForEvent('download'), page().locator('ion-button:visible', { hasText: 'Download this month for Excel' }).click()]);
const csv = readFileSync(await dl.path(), 'utf8');
console.log('csv:', csv.split('\r\n').slice(0, 2).join(' | '));
expect(csv.includes('Date,What for,Amount (Ks)') && csv.includes('Rent,250000'), 'the CSV has the month\'s expenses');

// ---- profit in the monthly report
await p.goto(`${BASE}/owner/dashboard/report`); await p.waitForTimeout(2500);
const profit = clean(await p.locator('.profit-card').innerText());
console.log('profit:', profit);
expect(/Income .* Expenses −[\d,]+ Ks (Profit|Loss)/.test(profit), 'the report shows income, expenses and profit');
expect(profit.includes('Where the money went') && profit.includes('Rent'), 'and where the money went');
expect(await p.locator('.profit-months li').count() === 6, 'and the last six months');
await p.locator('.profit-card').scrollIntoViewIfNeeded();
await p.screenshot({ path: `${out}/expenses-profit.png` });

// ---- the front desk has no Expenses
await login('09 450 888 999', false);
expect(!(await bodyHas(/Rent, salaries, electricity/)), 'the front desk does not see Expenses on Home');

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
