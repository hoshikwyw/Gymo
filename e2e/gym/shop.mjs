// Gym shop: the front desk sells water and towel hire for cash, sells the last energy drinks by KBZPay
// and takes that sale back, and sells protein shakes with no internet (sent when back online). The
// owner adds a product, restocks water with its cost as an expense, and sees the cash sales in the
// cash drawer and the month's sales in the report.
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
const tile = (name) => p.locator('.shop-tile:visible', { hasText: name });
const tileText = async (name) => clean(await tile(name).innerText());
const tap = async (name, times = 1) => { for (let i = 0; i < times; i++) { await tile(name).click({ force: true }); await p.waitForTimeout(120); } };
const sellButton = () => p.locator('.shop-cart:visible ion-button', { hasText: /^Sell/ });
const stock = async (id) => (await db()).products.find((x) => x.id === id).stock;

// ---- the front desk opens the shop from Home
await login('09 450 888 999', true);
await p.locator('ion-item', { hasText: 'Shop' }).first().click(); await p.waitForTimeout(1800);
console.log('water:', await tileText('Water 1 L'), '| energy:', await tileText('Energy drink'));
expect((await tileText('Water 1 L')).includes('40 left') && (await tileText('Energy drink')).includes('4 left'), 'the tiles show the price and what is left');
expect(await p.locator('.shop-tile:visible .shop-stock.low').count() === 1, 'the energy drink shows as running low');

// ---- 3 water and a towel for cash
await tap('Water 1 L', 3); await tap('Towel hire');
expect(clean(await sellButton().innerText()).includes('2,500 Ks'), 'the cart adds up to 2,500 Ks');
await p.screenshot({ path: `${out}/shop-cart.png` });
await sellButton().click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Sold · 2,500 Ks/), 'toast: Sold · 2,500 Ks');
expect((await tileText('Water 1 L')).includes('37 left') && await stock('pr_water') === 37, 'the water stock goes down to 37');
expect(clean(await p.locator('.shop-sales:visible').innerText()).includes('3 × Water 1 L, Towel hire'), 'the sale is listed under Sold today');

// ---- the last energy drinks by KBZPay, then taken back
await tap('Energy drink', 5);
expect(clean(await p.locator('.shop-cart:visible').innerText()).includes('Energy drink 4'), 'only the 4 left can go in the cart');
await p.locator('.shop-cart:visible ion-segment-button', { hasText: 'KBZPay' }).click(); await p.waitForTimeout(300);
await sellButton().click(); await p.waitForTimeout(1500);
expect((await tileText('Energy drink')).includes('Sold out'), 'the energy drink is sold out');
await p.locator('.shop-sales:visible ion-item', { hasText: 'Energy drink' }).locator('ion-button').click(); await p.waitForTimeout(700);
await p.locator('ion-alert button', { hasText: 'Take back' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Sale taken back/) && (await tileText('Energy drink')).includes('4 left'), 'the sale is taken back and the drinks are back');

// ---- protein shakes with no internet
await ctx.setOffline(true); await p.waitForTimeout(800);
await tap('Protein shake', 2);
await sellButton().click(); await p.waitForTimeout(1200);
expect(await bodyHas(/Saved on this phone/), 'offline the sale is saved on the phone');
expect((await tileText('Protein shake')).includes('13 left'), 'and already counts against the stock');
expect(clean(await p.locator('.desk-sync:visible').innerText()).includes('1 action waiting to send'), 'the banner counts it');
await ctx.setOffline(false); await p.waitForTimeout(3500);
expect(await bodyHas(/1 saved action sent/) && await stock('pr_shake') === 13, 'back online it is sent and recorded');
expect((await db()).sales.some((x) => x.requestId && x.total === 6000), 'with its request id');

// ---- the owner: a new product, a restock with its cost
await login('09 123 456 789', false);
await go('/owner/dashboard/shop', 1800);
await p.locator('ion-segment-button', { hasText: 'Products' }).click(); await p.waitForTimeout(800);
await p.locator('ion-button:visible', { hasText: 'Add a product' }).click(); await p.waitForTimeout(900);
const m = p.locator('ion-modal.show-modal');
await m.locator('ion-input').nth(0).locator('input').fill('Snack bar');
await m.locator('ion-input').nth(1).locator('input').fill('800');
await m.locator('ion-input').nth(2).locator('input').fill('10');
await m.locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Product added/) && clean(await p.locator('.shop-products:visible').innerText()).includes('Snack bar · 800 Ks 10 left'), 'the owner adds a snack bar');
await p.locator('.shop-products:visible ion-item', { hasText: 'Water 1 L' }).locator('ion-button', { hasText: 'Restock' }).click(); await p.waitForTimeout(700);
await p.locator('ion-alert input').nth(0).fill('24'); await p.locator('ion-alert input').nth(1).fill('9000');
await p.locator('ion-alert button', { hasText: 'Restock' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Water 1 L: 61 in stock/), 'toast: Water 1 L: 61 in stock');
await p.screenshot({ path: `${out}/shop-products.png` });
await go('/owner/dashboard/expenses', 1800);
expect(await bodyHas(/Shop stock · Water 1 L × 24/), 'the restock is a Shop stock expense');

// ---- the cash drawer and the report
await go('/owner/dashboard/cash', 1800);
const drawer = clean(await p.locator('.cash-drawer:visible').innerText());
console.log('drawer:', drawer);
expect(drawer.includes('8,500 Ks from 2 shop sales'), 'the cash drawer counts the two cash sales');
await go('/owner/dashboard/report', 2500);
const report = clean(await p.locator('.shop-report').innerText());
console.log('report:', report);
expect(report.includes('8,500 Ks') && report.includes('Protein shake') && report.includes('Water 1 L 3 sold'), 'the report shows the month\'s sales');

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
