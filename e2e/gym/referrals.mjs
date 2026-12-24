// Bring a friend: Ma Thiri sees her friend code and the free days she got for Nay Lin; a friend joins
// with her invite link; the front desk renews the friend, which adds 7 free days to Ma Thiri, and can
// no longer change who brought them; the desk adds a member "brought by" Ko Htet; the owner changes
// the reward and sees the month's referrals in the report.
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
const user = async (id) => (await db()).users.find((u) => u.id === id);
const modal = () => p.locator('ion-modal.show-modal');
const card = () => p.locator('.referral-card:visible');

// ---- Ma Thiri's card on Me
await login('09 250 111 222', true);
await go('/member/me', 2000);
const mine = clean(await card().innerText());
console.log('card:', mine);
expect(mine.includes('THIRI7') && mine.includes('Get 7 free days'), 'Ma Thiri sees her code and the reward');
expect(mine.includes('Nay Lin') && mine.includes('7 free days added') && mine.includes('You got 7 free days so far'), 'she sees Nay Lin and the 7 days she got');
await card().scrollIntoViewIfNeeded();
await p.screenshot({ path: `${out}/referral-card.png` });
const thiriEnd = (await user('u_thiri')).membershipEnd;

// ---- a friend joins with her invite link
await p.evaluate(() => localStorage.removeItem('gymo-session'));
await go('/welcome?mode=join&code=POWER1&ref=THIRI7', 1500);
const refInput = p.locator('form ion-input').last().locator('input');
expect(await refInput.inputValue() === 'THIRI7', 'the link fills in the friend code');
await p.locator('form input[autocomplete=name]').fill('Zin Mar');
await p.locator('form input[type=tel]').fill('09 799 123 456');
await p.locator('form input[type=password]').fill('gymo1234');
await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(2500);
const zin = (await db()).users.find((u) => u.name === 'Zin Mar');
expect(zin?.referredBy === 'u_thiri' && /^[A-Z2-9]{6}$/.test(zin?.referralCode ?? ''), 'Zin Mar is remembered as brought by Ma Thiri, with her own code');

// ---- the front desk renews Zin Mar: Ma Thiri gets 7 free days
await login('09 450 888 999');
await go(`/owner/members/${zin.id}`, 2200);
expect(await bodyHas(/Bring a friend/) && (await p.locator('ion-select:visible').last().evaluate((e) => e.value)) === 'u_thiri', 'her page shows Brought by Ma Thiri');
await p.locator('ion-button:visible', { hasText: 'Renew' }).first().click(); await p.waitForTimeout(1000);
await modal().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/renewed until/), 'the front desk renews Zin Mar');
const after = await db();
const reward = (after.referralRewards ?? []).find((r) => r.friendId === zin.id);
const gained = (new Date(after.users.find((u) => u.id === 'u_thiri').membershipEnd) - new Date(thiriEnd)) / 86_400_000;
expect(reward?.days === 7 && reward.referrerId === 'u_thiri' && Math.round(gained) === 7, 'Ma Thiri gets 7 free days on her membership');

// ---- now it cannot change
await p.locator('ion-select:visible').last().click(); await p.waitForTimeout(700);
await p.locator('ion-action-sheet button', { hasText: 'Ko Htet' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Free days were already given for this friend/), 'changing who brought her is refused once the reward was given');
expect((await user(zin.id)).referredBy === 'u_thiri', 'she stays brought by Ma Thiri');

// ---- the desk adds a member brought by Ko Htet
await go('/owner/members', 1800);
await p.locator('ion-fab-button:visible').click(); await p.waitForTimeout(900);
await modal().locator('ion-input input').nth(0).fill('Aye Aye');
await modal().locator('ion-input input').nth(1).fill('09 788 555 222');
await modal().locator('ion-select').click(); await p.waitForTimeout(700);
await p.locator('ion-action-sheet button', { hasText: 'Ko Htet' }).click(); await p.waitForTimeout(400);
await modal().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(2000);
const aye = (await db()).users.find((u) => u.name === 'Aye Aye');
expect(aye?.referredBy === 'u_htet', 'Aye Aye is saved as brought by Ko Htet');
await go('/owner/members/u_htet', 2000);
expect(await bodyHas(/Brought 1 friend: Aye Aye/), 'Ko Htet\'s page lists the friend he brought');

// ---- the owner changes the reward and sees the report
await login('09 123 456 789');
await go('/owner/more', 2000);
const setting = p.locator('.card:visible', { hasText: 'When a member brings a friend' });
expect(await setting.locator('ion-segment-button.segment-button-checked').innerText() === '7 days', 'the owner sees the reward is 7 days');
await setting.locator('ion-segment-button', { hasText: '14 days' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Friend reward saved/) && (await db()).gyms[0].referralDays === 14, 'the owner changes it to 14 days');
await go('/owner/dashboard/report', 2500);
const report = clean(await p.locator('.referral-report').innerText().catch(() => ''));
console.log('report:', report);
expect(report.includes('Ma Thiri') && report.includes('free days given'), 'the report shows the month\'s referrals');

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
