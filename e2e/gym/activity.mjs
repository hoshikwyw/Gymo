// Who did what: the front desk renews Ko Htet for less than the price, which the owner is told about.
// The desk sees the last shift's note on the cash drawer but has no log of its own. The owner sees
// "to check this week" on Home, the line with the real price marked "Check this", only the lines to
// check with that filter, and only their own (never flagged) when they pick themselves.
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
const rows = () => page().locator('[data-testid=activity-row]');
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

// ---- The front desk renews Ko Htet for 40,000 Ks (the price is 50,000 Ks)
await login('09 450 888 999', true);
await go('/owner/dashboard', 2200);
expect(await page().locator('[data-testid=activity-link]').count() === 0, 'the desk has no "Who did what" on Home');
await go('/owner/members/u_htet', 2200);
await p.locator('ion-button:visible', { hasText: 'Renew membership' }).first().click(); await p.waitForTimeout(1200);
await modal().locator('ion-chip', { hasText: '1 month' }).first().click(); await p.waitForTimeout(300);
await modal().locator('input[type=number]').first().fill('40000'); await p.waitForTimeout(300);
await modal().locator('ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1800);
const after = await db();
const line = after.activity.filter((a) => a.kind === 'payment' && a.memberId === 'u_htet').sort((a, b) => b.at.localeCompare(a.at))[0];
expect(line?.actorName === 'Ma Hnin' && line.amount === 40000 && line.flagged && line.detail.price === 50000,
  'logged as Ma Hnin, 40,000 Ks, flagged with the price 50,000 Ks');
expect(after.notifications.some((n) => n.profileId === 'u_owner' && n.kind === 'deskCheck' && n.data.what === 'lowPrice' && n.data.name === 'Ma Hnin'),
  'the owner is told');

// ---- The next shift's note on the drawer
await go('/owner/dashboard/cash', 2000);
expect(clean(await page().locator('[data-testid=cash-handover]').innerText()) === 'From Ma Hnin: The receipt printer needs new paper.',
  'the drawer shows the last shift’s note');

// ---- The owner
await login('09 123 456 789', false);
await go('/owner/dashboard', 2400);
const now = new Date();
const month = dayKey(now).slice(0, 7);
const weekFrom = dayKey(new Date(now.getTime() - 6 * 86_400_000));
const all = (await db()).activity.filter((a) => dayKey(new Date(a.at)).startsWith(month));
const toCheck = all.filter((a) => a.flagged && dayKey(new Date(a.at)) >= weekFrom).length;
const link = clean(await page().locator('[data-testid=activity-link]').innerText());
console.log('link:', link);
expect(link.includes('Who did what') && link.includes(toCheck === 1 ? '1 to check this week' : `${toCheck} to check this week`),
  `Home: ${toCheck} to check this week`);

await page().locator('[data-testid=activity-link]').click(); await p.waitForTimeout(2000);
expect(await rows().count() === all.length, `the month's ${all.length} lines`);
const htet = clean(await rows().filter({ hasText: 'Ko Htet paid 40,000 Ks' }).first().innerText());
console.log('line:', htet);
expect(htet.includes('Check this') && htet.includes('The price is 50,000 Ks') && htet.includes('Ma Hnin') && htet.includes('1 month · Cash'),
  'the lower price is marked, with the real price, who and what');

await page().locator('[data-testid=activity-filters] ion-chip', { hasText: 'Check this' }).click(); await p.waitForTimeout(600);
const flagged = all.filter((a) => a.flagged).length;
expect(await rows().count() === flagged && await page().locator('.activity-row:not(.flagged)').count() === 0, `"Check this" shows the ${flagged} to check`);
await p.screenshot({ path: 'e2e/.out/activity.png' });

await page().locator('[data-testid=activity-filters] ion-chip', { hasText: 'All' }).click(); await p.waitForTimeout(400);
await page().locator('[data-testid=activity-people] ion-chip', { hasText: 'Ko Zaw' }).click(); await p.waitForTimeout(600);
const mine = all.filter((a) => a.actorId === 'u_owner').length;
expect(await rows().count() === mine && await page().locator('.activity-row.flagged').count() === 0, 'his own lines, never flagged');

await browser.close();
if (errors.length) console.log('page errors:', errors);
if (failures.length || errors.length) process.exit(1);
console.log('activity: all passed');
