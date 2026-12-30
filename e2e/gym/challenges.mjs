// Challenges and badges: the member sees the running demo challenge on Today with their days so far,
// their badge on Me and badge counts on the leaderboard. The owner sets a new challenge (a goal bigger
// than its days cannot be saved), members are told, and when the front desk checks Su Myat in she earns
// the badge and is notified. The desk sees the list without adding or removing; removing the challenge
// takes its badges away.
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
const bodyHas = async (re) => re.test(await p.locator('body').innerText());
const day = (n) => p.evaluate((n) => {
  const d = new Date(Date.now() + n * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}, n);
const setDates = async (from, to) => {
  await modal().locator('[data-testid=challenge-from] input').fill(from); await p.waitForTimeout(200);
  await modal().locator('[data-testid=challenge-to] input').fill(to); await p.waitForTimeout(400);
};
const saveButton = () => modal().locator('[data-testid=challenge-save]');

// ---- The member: progress on Today, the badge on Me, badge counts on the leaderboard
await login('09 250 111 222', true);
await go('/member/today', 2400);
const card = page().locator('[data-testid=challenge-card]', { hasText: 'Come 12 days' });
const cardText = clean(await card.innerText());
expect(/\d+ of 12 days/.test(cardText) && /days left|Last day today/.test(cardText), 'Today shows the running challenge with days so far and days left');
expect(await card.locator('[role=progressbar][aria-valuemax="12"]').count() === 1, 'with a progress bar screen readers can read');
await go('/member/me', 2200);
const shelf = clean(await page().locator('[data-testid=badge-shelf]').innerText());
expect(shelf.includes('My badges') && shelf.includes('Starter: 6 days') && shelf.includes('Earned'), 'Me shows her badge');
await go('/member/community/leaderboard', 2200);
expect(await page().locator('.lb-badges[aria-label="1 badge"]').count() >= 1, 'the leaderboard shows badge counts');

// ---- The owner sets a challenge
await login('09 123 456 789', false);
await go('/owner/dashboard', 2200);
expect(clean(await page().locator('ion-item', { hasText: 'Challenges' }).innerText()).includes('1 running'), 'Home has a Challenges row: 1 running');
await go('/owner/dashboard/challenges', 2000);
const list = clean(await page().innerText());
expect(list.includes('Running') && list.includes('Come 12 days') && list.includes('Finished') && list.includes('2 finished'),
  'the list shows the running challenge and the finished one with 2 badges');
await page().locator('[data-testid=challenge-row]', { hasText: 'Come 12 days' }).click(); await p.waitForTimeout(1200);
expect(/Ma Thiri \d+\/12/.test(clean(await modal().innerText())), 'tapping it shows each member\'s days');
await modal().locator('ion-button', { hasText: 'Close' }).click(); await p.waitForTimeout(800);

await page().locator('[data-testid=challenge-add]').click(); await p.waitForTimeout(1000);
await modal().locator('[data-testid=challenge-name] input').fill('First week');
await setDates(await day(0), await day(2));
expect(await bodyHas(/more days than the challenge \(3\)/) && await saveButton().evaluate((e) => e.disabled), 'a goal of 12 in 3 days cannot be saved');
await setDates(await day(0), await day(6));
await modal().locator('[data-testid=challenge-goal] input').fill('1'); await p.waitForTimeout(300);
await modal().locator('[role=radio][aria-label=Bolt]').click();
expect(!(await saveButton().evaluate((e) => e.disabled)), 'one day in a week can be saved');
const sumyatBadge = async () => (await db()).badges.some((b) => b.challengeId === made?.id && b.memberId === 'u_sumyat');
let made;
await saveButton().click(); await p.waitForTimeout(1600);
made = (await db()).challenges.find((c) => c.title === 'First week');
expect(await bodyHas(/Challenge set/) && made?.goal === 1 && made.icon === 'bolt', 'saved: one day, the bolt badge');
expect((await db()).notifications.some((n) => n.profileId === 'u_thiri' && n.kind === 'challengeNew' && n.data.title === 'First week'), 'members are told');
expect(!(await sumyatBadge()), 'Su Myat has not come yet: no badge');

// ---- The front desk checks Su Myat in: she earns the badge
await login('09 450 888 999', false);
await go('/owner/members/u_sumyat', 2200);
await p.locator('ion-button:visible', { hasText: 'Check in now' }).click(); await p.waitForTimeout(1500);
await go('/owner/dashboard/challenges', 2000);
expect(await sumyatBadge(), 'after her visit Su Myat has the badge');
expect((await db()).notifications.some((n) => n.profileId === 'u_sumyat' && n.kind === 'badgeEarned' && n.data.title === 'First week')
  || !(await db()).users.find((u) => u.id === 'u_sumyat').appLinked, 'and is notified (when she has the app)');
expect(await page().locator('[data-testid=challenge-row]').count() === 3 && await page().locator('[data-testid=challenge-add]').count() === 0,
  'the desk sees 3 challenges and cannot add');
await page().locator('[data-testid=challenge-row]', { hasText: 'First week' }).click(); await p.waitForTimeout(1200);
expect(clean(await modal().innerText()).includes('Su Myat') && await modal().locator('[data-testid=challenge-remove]').count() === 0,
  'the desk sees who finished, without remove');

// ---- The owner removes it: the badges go too
await login('09 123 456 789', false);
await go('/owner/dashboard/challenges', 2000);
await page().locator('[data-testid=challenge-row]', { hasText: 'First week' }).click(); await p.waitForTimeout(1200);
await modal().locator('[data-testid=challenge-remove]').click(); await p.waitForTimeout(800);
expect(await bodyHas(/lose it \(\d+\)/), 'the alert says members lose the badge');
await p.locator('ion-alert button', { hasText: 'Remove' }).click(); await p.waitForTimeout(1600);
const after = await db();
expect(await bodyHas(/Challenge removed/) && !after.challenges.some((c) => c.id === made.id) && !after.badges.some((b) => b.challengeId === made.id),
  'removed with its badges');

expect(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
await browser.close();
if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
console.log('\nall passed');
