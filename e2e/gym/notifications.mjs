// Notifications: the bell on each tab counts what is new; the Notifications page lists messages from the
// gym and from Gymo, filters them, marks them read on opening and opens the screen a message is about.
// The owner sends announcements to everyone, members or the front desk, and each sees only theirs.
// A renewal at the desk lands in the member's notifications.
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
const bell = () => page().locator('[data-testid=bell]');
const rows = async () => (await page().locator('[data-testid=notif]').allInnerTexts()).map(clean);
const mine = (d, who) => d.notifications.filter((n) => n.profileId === who);

// ---- A member's bell and page
await login('09 250 111 222', true);
await go('/member/today', 2200);
expect(await bell().getAttribute('aria-label') === 'Notifications, 2 new' && clean(await bell().innerText()) === '2',
  'Today: the bell shows 2 new (the opening hours and a message from Gymo)');
for (const tab of ['/member/progress', '/member/community', '/member/me']) {
  await go(tab, 1500);
  expect(await bell().count() === 1, `the bell is on ${tab}`);
}
await go('/member/today', 1800);
await bell().click(); await p.waitForTimeout(2000);
expect(p.url().endsWith('/member/notifications'), 'the bell opens Notifications');
let list = await rows();
expect(list.length === 3 && list[0].includes('From Gymo') && list[0].includes('New in Gymo: the leaderboard') && list[0].includes('New'),
  'newest first: the message from Gymo, marked new');
expect(list[1].includes('From your gym') && list[1].includes('New opening hours') && list[1].includes('5:30 AM') && list[1].includes('New'),
  'the announcement with its text, marked new');
expect(list[2].includes('Membership renewed') && !list[2].includes('New'), 'an older renewal, already read');
let d = await db();
expect(mine(d, 'u_thiri').every((n) => n.readAt), 'opening the page marks them all read');
await page().locator('ion-segment-button', { hasText: 'Gymo' }).click(); await p.waitForTimeout(600);
list = await rows();
expect(list.length === 1 && list[0].includes('New in Gymo'), 'Gymo: only the message from Gymo');
await page().locator('ion-segment-button', { hasText: 'My gym' }).click(); await p.waitForTimeout(600);
list = await rows();
expect(list.length === 2 && list.every((r) => r.includes('From your gym')), 'My gym: the two from the gym');
await page().locator('[data-testid=notif]', { hasText: 'New opening hours' }).click(); await p.waitForTimeout(1600);
expect(p.url().endsWith('/member/today'), 'tapping the announcement opens Today');
expect(await bell().locator('.page-bell-badge').count() === 0 && await bell().getAttribute('aria-label') === 'Notifications',
  'the bell has nothing new now');

// ---- The owner sends to members, then to the front desk
await login('09 123 456 789', false);
await go('/owner/more', 2000);
expect(await bell().count() === 1, 'the owner has the bell too (on More)');
async function announce(audience, title, body) {
  await page().locator('.section-head', { hasText: 'Announcements' }).locator('ion-button').click(); await p.waitForTimeout(900);
  const modal = p.locator('ion-modal.show-modal').last();
  await modal.locator('ion-segment-button', { hasText: audience }).click(); await p.waitForTimeout(300);
  await modal.locator('ion-input input').fill(title);
  await modal.locator('ion-textarea textarea').fill(body);
  await modal.locator('ion-button', { hasText: 'Post' }).click(); await p.waitForTimeout(1600);
}
await announce('Members', 'Members yoga', 'Free yoga for members on Sunday 8:00.');
await announce('Front desk', 'Desk meeting', 'Team meeting on Monday at 9:00.');
d = await db();
const who = (title) => d.notifications.filter((n) => n.data.title === title).map((n) => n.profileId).sort().join(',');
expect(who('Members yoga') === 'u_htet,u_paing,u_thiri', 'members only: the members who use the app got it');
expect(who('Desk meeting') === 'u_hnin', 'front desk only: Ma Hnin got it');
expect(d.announcements.find((a) => a.title === 'Members yoga').audience === 'members', 'saved for members');
const moreText = clean(await page().locator('ion-list', { hasText: 'Members yoga' }).innerText());
expect(moreText.includes('Members ·') && moreText.includes('Front desk ·'), 'the owner sees who each announcement went to');

// ---- Each sees only theirs
await login('09 250 111 222', false);
await go('/member/today', 2200);
const today = clean(await page().innerText());
expect(today.includes('Members yoga') && !today.includes('Desk meeting'), 'the member sees the members announcement on Today, not the desk one');
expect(clean(await bell().innerText()) === '1', 'and her bell shows 1 new');
await login('09 450 888 999', false);
await go('/owner/more', 2000);
const deskMore = clean(await page().innerText());
expect(deskMore.includes('Desk meeting') && !deskMore.includes('Members yoga'), 'the front desk sees the desk announcement, not the members one');
await bell().click(); await p.waitForTimeout(1800);
list = await rows();
expect(p.url().endsWith('/owner/notifications') && list.some((r) => r.includes('Desk meeting')) && !list.some((r) => r.includes('Members yoga')),
  'the desk\'s Notifications have the desk meeting');

// ---- A renewal at the desk lands in the member's notifications
await go('/owner/members/u_htet', 2200);
await p.locator('ion-button:visible', { hasText: 'Renew' }).first().click(); await p.waitForTimeout(1000);
await p.locator('ion-modal.show-modal').last().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1800);
d = await db();
const renewed = mine(d, 'u_htet').find((n) => n.kind === 'renewed');
expect(!!renewed && renewed.data.date === new Date(d.users.find((u) => u.id === 'u_htet').membershipEnd).toLocaleDateString('en-CA'),
  'Ko Htet gets "Membership renewed" with his new end date in his notifications');

expect(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
await browser.close();
if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
console.log('\nall passed');
