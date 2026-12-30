// How busy is it now: a member sees the card on Today (how many came in the last 90 minutes and the
// usual visits per hour on this weekday, with the hour it is now marked); the front desk checks someone
// in and Home counts them; the owner turns it off for members (the member no longer sees it) and on again.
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
const card = () => page().locator('[data-testid=busy-card]');
const bodyHas = async (re) => re.test(await p.locator('body').innerText());

// ---- The member's Today
await login('09 250 111 222', true);
await go('/member/today', 2500);
const first = clean(await card().innerText());
expect(first.includes('How busy is it now') && first.includes('Nobody came in the last 90 minutes'), 'Today: how busy, nobody in the last 90 minutes');
expect(['Quiet', 'Not too busy', 'Busy'].includes(clean(await card().locator('[data-testid=busy-level]').innerText())), 'with how busy that is');
expect(await card().locator('figure.bar-chart svg').count() === 1 && await card().locator('.chart-mark').count() === 1,
  'a chart of the usual visits per hour, with the hour it is now marked');
expect(/Usually busiest around 6\s?pm/.test(first), 'usually busiest around 6 pm');
expect(await card().locator('[data-testid=busy-show]').count() === 0, 'members have no switch');

// ---- The front desk checks Su Myat in
await login('09 450 888 999', false);
await go('/owner/members/u_sumyat', 2200);
await p.locator('ion-button:visible', { hasText: 'Check in now' }).click(); await p.waitForTimeout(1500);
await go('/owner/dashboard', 2500);
expect(clean(await card().innerText()).includes('1 came in the last 90 minutes'), 'Home counts her: 1 came in the last 90 minutes');
expect(await card().locator('[data-testid=busy-show]').count() === 0, 'only the owner has the switch');

// ---- The owner turns it off for members, then on again
await login('09 123 456 789', false);
await go('/owner/dashboard', 2500);
const toggle = card().locator('[data-testid=busy-show]');
expect(await toggle.evaluate((e) => e.checked), 'the owner\'s switch is on');
await toggle.click(); await p.waitForTimeout(1600);
expect(await bodyHas(/Members no longer see how busy it is/) && (await db()).gyms.some((g) => g.showBusy === false),
  'turned off');
expect(await card().count() === 1, 'the owner still sees the card');

await login('09 250 111 222', false);
await go('/member/today', 2500);
expect(await card().count() === 0, 'the member no longer sees it');

await login('09 123 456 789', false);
await go('/owner/dashboard', 2500);
await card().locator('[data-testid=busy-show]').click(); await p.waitForTimeout(1600);
expect(await bodyHas(/Members can see how busy it is/), 'turned on again');
await login('09 250 111 222', false);
await go('/member/today', 2500);
expect(clean(await card().innerText()).includes('1 came in the last 90 minutes'), 'the member sees it again, with Su Myat counted');

expect(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
await browser.close();
if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
console.log('\nall passed');
