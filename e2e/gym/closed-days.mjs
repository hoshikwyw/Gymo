// Gym closed days: the owner adds days the gym will be closed (with a preview of who gets days back, and
// a warning for days already closed), then a day closed today, which adds a day to running memberships
// at once. Members see the closure on Today with the day they got and are notified, the front desk sees
// the list without the add button, and removing the closure takes the day back.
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
const user = async (id) => (await db()).users.find((u) => u.id === id);
const bodyHas = async (re) => re.test(await p.locator('body').innerText());
// A date key n days from today, in the browser's calendar like the app.
const day = (n) => p.evaluate((n) => {
  const d = new Date(Date.now() + n * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}, n);
const setDates = async (from, to) => {
  await modal().locator('[data-testid=closure-from] input').fill(from); await p.waitForTimeout(200);
  await modal().locator('[data-testid=closure-to] input').fill(to); await p.waitForTimeout(400);
};

// ---- The owner sees the demo closures and adds days coming up
await login('09 123 456 789', true);
await go('/owner/dashboard', 2200);
expect(await page().locator('ion-item', { hasText: 'Closed days' }).count() === 1, 'Home has a Closed days row');
await go('/owner/dashboard/closures', 2000);
const start = clean(await page().innerText());
expect(start.includes('Coming up') && start.includes('Thingyan water festival') && start.includes('Past') && start.includes('Power cut'),
  'the list shows Thingyan coming up and the past power cut');
expect(start.includes('Added to 2 memberships (2 days)') && start.includes('Days are added to memberships on the first closed day'),
  'each says what it did to memberships');

await page().locator('[data-testid=closure-add]').click(); await p.waitForTimeout(1000);
const thingyan = (await db()).closures.find((c) => c.id === 'cl_thingyan');
await setDates(thingyan.starts, thingyan.ends);
expect(await bodyHas(/already closed on some of these days/) && await modal().locator('ion-button', { hasText: 'Add and tell everyone' }).evaluate((e) => e.disabled),
  'days already closed: a warning, and it cannot be saved');
await setDates(await day(3), await day(5));
expect(clean(await modal().innerText()).includes('3 days'), 'three days picked');
expect(/About \d+ members? gets? up to 3 days back/.test(await modal().locator('[data-testid=closure-preview]').innerText()),
  'the preview says about how many members get days');
await modal().locator('ion-chip', { hasText: 'Repairs' }).click();
await modal().locator('ion-input', { hasText: 'Note' }).locator('input').fill('New floor');
await modal().locator('ion-button', { hasText: 'Add and tell everyone' }).click(); await p.waitForTimeout(1600);
const soon = (await db()).closures.find((c) => c.reason === 'New floor');
expect(await bodyHas(/Closed days added/) && soon?.kind === 'repairs' && soon.extend && !soon.appliedAt && soon.extensions.length === 0,
  'saved: repairs, days to be added on the first closed day');
expect((await db()).notifications.some((n) => n.profileId === 'u_thiri' && n.kind === 'gymClosed' && n.data.starts === soon.starts),
  'members are told');

// ---- Closed today: running memberships get the day at once
const before = { thiri: (await user('u_thiri')).membershipEnd };
const todayKey = await day(0);
await page().locator('[data-testid=closure-add]').click(); await p.waitForTimeout(1000);
await setDates(await day(0), await day(0));
await modal().locator('ion-chip', { hasText: 'Power cut' }).click();
await modal().locator('ion-button', { hasText: 'Add and tell everyone' }).click(); await p.waitForTimeout(1600);
const after = await db();
const today = after.closures.find((c) => c.kind === 'power' && c.id !== 'cl_power');
const thiriNow = (await user('u_thiri')).membershipEnd;
expect(today?.appliedAt && Math.round((new Date(thiriNow) - new Date(before.thiri)) / 86_400_000) === 1,
  'closed today: Ma Thiri gets 1 day at once');
const ended = after.users.filter((u) => u.role === 'member' && u.membershipEnd && new Date(u.membershipEnd) < new Date(`${todayKey}T00:00:00`));
expect(ended.length > 0 && ended.every((u) => !today.extensions.some((e) => e.memberId === u.id)), 'memberships that already ended get nothing');
expect(clean(await page().locator('[data-testid=closure-row]').first().innerText()).includes('Added to'), 'the row says how many memberships got days');
await go('/owner/dashboard', 2200);
expect(clean(await page().locator('[data-testid=closure-card]').innerText()).includes('The gym is closed today'), 'Home: the gym is closed today');
expect(clean(await page().locator('ion-item', { hasText: 'Closed days' }).innerText()).includes('Closed today'), 'and the row says so');

// ---- The member sees it on Today and in Notifications
await login('09 250 111 222', false);
await go('/member/today', 2400);
const card = clean(await page().locator('[data-testid=closure-card]').innerText());
expect(card.includes('The gym is closed today') && card.includes('1 day was added to your membership'), 'Today: closed today, 1 day added');
await go('/member/notifications', 2200);
const inbox = clean(await page().innerText());
expect(inbox.includes('Gym closed') && inbox.includes('Days added'), 'Notifications: gym closed and days added');

// ---- The front desk sees the list, without adding or removing
await login('09 450 888 999', false);
await go('/owner/dashboard/closures', 2000);
expect(await page().locator('[data-testid=closure-row]').count() === 4 && await page().locator('[data-testid=closure-add]').count() === 0
  && await page().locator('[data-testid=closure-remove]').count() === 0, 'the desk sees 4 closures and cannot change them');

// ---- The owner removes today's closure: the day is taken back
await login('09 123 456 789', false);
await go('/owner/dashboard/closures', 2000);
await page().locator('[data-testid=closure-row]').first().locator('[data-testid=closure-remove]').click(); await p.waitForTimeout(800);
expect(await bodyHas(/loses them again \(\d+ days in total\)/), 'the alert says the days are taken back');
await p.locator('ion-alert button', { hasText: 'Remove' }).click(); await p.waitForTimeout(1600);
expect(await bodyHas(/Closed days removed/) && (await user('u_thiri')).membershipEnd === before.thiri && !(await db()).closures.some((c) => c.id === today.id),
  'removed: Ma Thiri\'s end date is back');

expect(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
await browser.close();
if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
console.log('\nall passed');
