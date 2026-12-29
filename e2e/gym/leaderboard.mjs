// Attendance leaderboard: members by the days they came this week, month or year (a day counts once,
// however many check-ins). A member sees their place on Today, opens the board from there or from
// Community, switches between week, month and year, and takes themselves off the board and back on.
// The front desk sees the same board, with no switch.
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
const bodyHas = async (re) => re.test(await p.locator('body').innerText());
const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('gymo-db-v1')));
const page = () => p.locator('.ion-page:not(.ion-page-hidden)').last();

/** The board worked out here from the saved data, on its own: distinct local days since the period began. */
const expected = (period) => p.evaluate((period) => {
  const d = JSON.parse(localStorage.getItem('gymo-db-v1'));
  const key = (t) => new Date(t).toLocaleDateString('en-CA');
  const now = new Date();
  const monday = new Date(now); monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const since = period === 'year' ? `${now.getFullYear()}-01-01` : period === 'month' ? key(now).slice(0, 8) + '01' : key(monday);
  const days = {};
  for (const c of d.checkIns) if (c.memberId && c.gymId === 'gym_powerhouse' && key(c.at) >= since) (days[c.memberId] ??= new Set()).add(key(c.at));
  const rows = d.users.filter((u) => u.role === 'member' && days[u.id] && !u.hideFromLeaderboard)
    .map((u) => ({ id: u.id, name: u.name, days: days[u.id].size }))
    .sort((a, b) => b.days - a.days || a.name.localeCompare(b.name));
  rows.forEach((r, i) => (r.rank = i > 0 && rows[i - 1].days === r.days ? rows[i - 1].rank : i + 1));
  return rows;
}, period);
const dayWord = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
const podiumNames = async () => (await page().locator('.lb-step-name').allInnerTexts()).map(clean);
const listNames = async () => (await page().locator('.lb-list .lb-name').allInnerTexts()).map((s) => clean(s).replace(/ · You$/, ''));

// ---- A second check-in today for Ma Thiri: the same day must count once.
await login('09 250 111 222', true);
await p.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('gymo-db-v1'));
  const first = d.checkIns.find((c) => c.id === 'ci1');
  d.checkIns.push({ ...first, id: 'ci_again', at: new Date(new Date(first.at).getTime() + 60_000).toISOString() });
  localStorage.setItem('gymo-db-v1', JSON.stringify(d));
});
await go('/member/today', 2200);
let month = await expected('month');
const thiri = month.find((r) => r.id === 'u_thiri');
expect(!!thiri, 'Ma Thiri is on this month\'s board');
const place = p.locator('[data-testid=lb-place]');
expect(clean(await place.innerText()).includes(`You’re #${thiri.rank} this month`) && clean(await place.innerText()).includes(`${thiri.days} ${thiri.days === 1 ? 'day' : 'days'} at the gym this month`),
  `Today shows her place: #${thiri.rank}, ${dayWord(thiri.days)} (two check-ins today count as one day)`);
await place.click(); await p.waitForTimeout(1800);
expect(p.url().endsWith('/member/community/leaderboard'), 'the Today card opens the leaderboard');

// ---- Week, month and year
for (const [period, label] of [['month', 'This month'], ['week', 'This week'], ['year', 'This year']]) {
  await page().locator('ion-segment-button', { hasText: label }).click(); await p.waitForTimeout(1200);
  const rows = await expected(period);
  const top = rows.filter((r) => r.rank <= 3).slice(0, 3);
  const podiumOrder = [top[1], top[0], top[2]].filter(Boolean).map((r) => r.name);
  expect(JSON.stringify(await podiumNames()) === JSON.stringify(podiumOrder), `${label}: the podium is ${podiumOrder.join(', ')} (second, first, third)`);
  expect(JSON.stringify(await listNames()) === JSON.stringify(rows.slice(top.length).map((r) => r.name)), `${label}: the rest are listed by days (${rows.length} on the board)`);
  const mine = rows.find((r) => r.id === 'u_thiri');
  const status = clean(await page().locator('.lb-me').innerText());
  expect(mine ? status.includes(`You’re #${mine.rank} ${label.toLowerCase()}`) && status.includes(dayWord(mine.days)) : /get on the board/.test(status),
    `${label}: her own place is shown${mine ? ` (#${mine.rank}, ${dayWord(mine.days)})` : ''}`);
}
const week = await expected('week'); const year = await expected('year'); month = await expected('month');
const days = (rows) => rows.find((r) => r.id === 'u_thiri')?.days ?? 0;
expect(days(week) <= days(month) && days(month) <= days(year), 'her days: week ≤ month ≤ year');

// ---- Off the board and back on
const toggle = page().locator('[data-testid=lb-show-me]');
expect(await toggle.evaluate((e) => e.checked), 'the "Show me on the leaderboard" switch is on');
await toggle.click(); await p.waitForTimeout(1600);
let d = await db();
expect(d.users.find((u) => u.id === 'u_thiri').hideFromLeaderboard === true && await bodyHas(/You’re off the leaderboard/), 'she turns it off: saved, with a message');
expect(await bodyHas(/You are not on the leaderboard/) && !(await podiumNames()).includes('Ma Thiri') && !(await listNames()).includes('Ma Thiri'),
  'her name is gone from the board');
await go('/member/today', 2000);
expect(await p.locator('[data-testid=lb-place]').count() === 0, 'Today no longer shows her place');
await go('/member/community/leaderboard', 1800);
await page().locator('[data-testid=lb-show-me]').click(); await p.waitForTimeout(1600);
d = await db();
expect(d.users.find((u) => u.id === 'u_thiri').hideFromLeaderboard === false && (await podiumNames()).concat(await listNames()).includes('Ma Thiri'),
  'she turns it back on and is on the board again');

// ---- Community card
await go('/member/community', 2000);
const card = page().locator('.card.leaderboard');
expect(clean(await card.innerText()).includes('Most days at the gym this month') && clean(await card.innerText()).includes(dayWord(month[0].days)),
  'Community: the card counts days this month');
await card.locator('[data-testid=lb-see-all]').click(); await p.waitForTimeout(1600);
expect(p.url().endsWith('/member/community/leaderboard'), 'See all opens the leaderboard');

// ---- The front desk sees the same board, with no switch
await login('09 450 888 999', false);
await go('/owner/community', 2000);
await page().locator('[data-testid=lb-see-all]').click(); await p.waitForTimeout(1800);
const deskTop = month.filter((r) => r.rank <= 3).slice(0, 3);
expect(p.url().endsWith('/owner/community/leaderboard') && (await podiumNames()).length === deskTop.length
  && await page().locator('[data-testid=lb-show-me]').count() === 0 && await page().locator('.lb-me').count() === 0,
  'the desk opens the same board, without the member switch');

expect(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
await browser.close();
if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
console.log('\nall passed');
