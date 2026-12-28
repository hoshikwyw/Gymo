// Day passes: the front desk sells a pass to a walk-in visitor (the first visit), ticks off a visit on a
// pass of several visits once a day, finds a visitor by phone, sells offline and sends later; the sale is
// in the shop's Sold today and taking it back takes the pass back; the owner changes the passes and sees
// passes sold and visitors who became members in the report.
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
p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket|Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text()) && errors.push(m.text()));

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
const top = () => p.locator('.day-pass-top:visible');
const row = (name) => p.locator('.day-pass-row:visible', { hasText: name });

// ---- the front desk sells a day pass
await login('09 450 888 999', true);
await go('/owner/dashboard', 2200);
await p.locator('ion-item', { hasText: 'Day passes' }).click(); await p.waitForTimeout(1800);
expect(clean(await top().innerText()).includes('Visitors today 0'), 'no visitors yet today');
expect(await row('Min Thu').count() === 1 && clean(await row('Min Thu').innerText()).includes('3 of 10 used'), 'Min Thu’s 10-visit pass is in use, 3 of 10 used');
await top().locator('ion-button', { hasText: 'Sell a pass' }).click(); await p.waitForTimeout(900);
await modal().locator('ion-chip', { hasText: 'Day pass' }).click(); await p.waitForTimeout(300);
expect(clean(await modal().innerText()).includes('1 visit, today only'), 'the day pass is one visit, today only');
await modal().locator('ion-input input').nth(0).fill('Ko Zin');
await modal().locator('ion-input input[type=tel]').fill('123');
await modal().locator('form ion-button[type=submit]').click(); await p.waitForTimeout(800);
expect(await bodyHas(/not a Myanmar mobile number/) && await modal().count() === 1, 'a wrong phone is refused');
await modal().locator('ion-input input[type=tel]').fill('');
expect(clean(await modal().locator('form ion-button[type=submit]').innerText()).includes('5,000'), 'the button says the price');
await modal().locator('form ion-button[type=submit]').click(); await p.waitForTimeout(1500);
let d = await db();
const zin = d.dayPasses.find((x) => x.name === 'Ko Zin');
const zinSale = zin && d.sales.find((s) => s.id === zin.saleId);
expect(await bodyHas(/Ko Zin: pass sold for 5,000 Ks/) && zin?.used === 1 && zinSale?.method === 'cash' && zinSale?.total === 5000,
  'the desk sells Ko Zin a 5,000 Ks day pass for cash');
expect(clean(await top().innerText()).includes('Visitors today 1'), 'one visitor today');

// ---- a pass of several visits: check in once a day
await row('Min Thu').locator('ion-button', { hasText: 'Check in' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Min Thu checked in · 6 visits left/), 'Min Thu checks in: 6 visits left');
expect(clean(await row('Min Thu').innerText()).includes('Came today') && await row('Min Thu').locator('ion-button').count() === 0,
  'no second check-in today');
expect((await db()).dayPasses.find((x) => x.name === 'Min Thu').used === 4, 'four of ten used');
await p.locator('ion-searchbar input').fill('788'); await p.waitForTimeout(500);
expect(await p.locator('.day-pass-row:visible').count() === 1 && await row('Min Thu').count() === 1, 'finding 788 shows only Min Thu');
await p.locator('ion-searchbar input').fill(''); await p.waitForTimeout(400);

// ---- offline: sold on the phone, sent later
await ctx.setOffline(true); await p.waitForTimeout(800);
await top().locator('ion-button', { hasText: 'Sell a pass' }).click(); await p.waitForTimeout(900);
await modal().locator('ion-chip', { hasText: '10 visits' }).click(); await p.waitForTimeout(300);
await modal().locator('ion-input input').nth(0).fill('Ma Ei');
await modal().locator('ion-input input[type=tel]').fill('09 799 333 111');
await modal().locator('ion-segment-button', { hasText: 'KBZPay' }).click(); await p.waitForTimeout(300);
await modal().locator('form ion-button[type=submit]').click(); await p.waitForTimeout(1200);
const box = await p.evaluate(() => JSON.parse(localStorage.getItem('gymo-outbox')).state.items);
expect(box.length === 1 && box[0].action.kind === 'sellPass' && box[0].action.name === 'Ma Ei', 'offline, the sale is saved on the phone');
expect(clean(await top().innerText()).includes('Visitors today 3'), 'the saved sale counts as a visitor today');
await ctx.setOffline(false); await p.waitForTimeout(3500);
d = await db();
const ei = d.dayPasses.find((x) => x.name === 'Ma Ei');
expect(!!ei && ei.visits === 10 && d.sales.find((s) => s.id === ei.saleId)?.method === 'kbzpay', 'back online, Ma Ei’s 10-visit pass is sent');

// ---- the sale is in the shop; taking it back takes the pass back
await go('/owner/dashboard/shop', 2000);
const sold = p.locator('.shop-sales:visible ion-item', { hasText: 'Day pass' });
expect(await sold.count() === 1, 'Ko Zin’s pass is in the shop’s Sold today');
await sold.locator('ion-button').click(); await p.waitForTimeout(700);
await p.locator('ion-alert button', { hasText: 'Take back' }).click(); await p.waitForTimeout(1500);
expect(!(await db()).dayPasses.some((x) => x.name === 'Ko Zin'), 'taking the sale back takes the pass back');

// ---- the owner
await login('09 123 456 789', false);
await go('/owner/more', 2000);
const card = p.locator('.day-pass-settings:visible');
await card.scrollIntoViewIfNeeded();
expect(clean(await card.innerText()).includes('10 visits') && clean(await card.innerText()).includes('10 visits within 60 days'), 'More shows the passes');
await card.locator('ion-button', { hasText: 'Edit' }).click(); await p.waitForTimeout(900);
await modal().locator('ion-button', { hasText: 'Add a pass' }).click(); await p.waitForTimeout(400);
const third = modal().locator('.day-pass-edit').nth(2);
await third.locator('ion-input input').nth(0).fill('Morning 5');
await third.locator('ion-input input').nth(1).fill('20000');
await third.locator('ion-input input').nth(2).fill('5');
await third.locator('ion-input input').nth(3).fill('3');
await modal().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(800);
expect(await bodyHas(/the visits must fit in the days/) && (await db()).gyms[0].dayPasses.length === 2, '5 visits in 3 days is refused');
await third.locator('ion-input input').nth(3).fill('30');
await modal().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1300);
const passes = (await db()).gyms[0].dayPasses;
expect(await bodyHas(/Day passes saved/) && passes.length === 3 && passes[2].name === 'Morning 5' && passes[2].days === 30, 'the owner adds Morning 5');

await go('/owner/dashboard/report', 2500);
const report = clean(await p.locator('.day-pass-report').innerText().catch(() => ''));
console.log('report:', report);
expect(/\d+ passes? sold/.test(report) && report.includes('Ks'), 'the report shows passes sold and their income');
const sameMonth = new Date(Date.now() - 14 * 86_400_000).getMonth() === new Date().getMonth();
expect(!sameMonth || report.includes('1 visitor became a member'), 'Nay Lin came on a day pass and became a member');

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
