// Personal training: the owner adds a pack the gym sells; the front desk sells one to a member (a
// payment that leaves the membership end date alone), ticks a session off, takes it back and ticks it
// again; the member sees sessions left on Me; the owner's report shows the coach's sessions and sales.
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
p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket/.test(m.text()) && errors.push(m.text()));

async function login(phone, clear) {
  await p.goto(`${BASE}/welcome`); await p.waitForTimeout(1000);
  await p.evaluate((clear) => (clear ? localStorage.clear() : localStorage.removeItem('gymo-session')), clear);
  await p.reload(); await p.waitForTimeout(1000);
  await p.locator('form input[type=tel]').fill(phone); await p.locator('form input[type=password]').fill('gymo1234');
  await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(2500);
}
const go = async (path, wait = 1800) => { await p.goto(`${BASE}${path}`); await p.waitForTimeout(wait); };
const bodyHas = async (re) => re.test(await p.locator('body').innerText());
const modal = () => p.locator('ion-modal.show-modal');
const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('gymo-db-v1')));

// ---- the owner adds a pack
await login('09 123 456 789', true);
await go('/owner/more', 2200);
const card = p.locator('.pt-packages');
console.log('packs card:', clean(await card.innerText()));
expect(clean(await card.innerText()).includes('10 sessions'), 'More lists the gym\'s training packs');
await card.locator('ion-button', { hasText: 'Add a pack' }).click(); await p.waitForTimeout(900);
const inputs = modal().locator('ion-input input');
await inputs.nth(0).fill('5 sessions'); await inputs.nth(1).fill('5'); await inputs.nth(2).fill('130000'); await inputs.nth(3).fill('30');
await modal().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Pack saved/), 'toast: Pack saved');
expect(clean(await card.innerText()).includes('5 sessions · use within 30 days'), 'the new pack is listed');

// ---- the front desk sells Ko Htet 10 sessions with Ko Zaw
await login('09 450 888 999', false);
const endBefore = (await db()).users.find((u) => u.id === 'u_htet').membershipEnd;
await go('/owner/members/u_htet', 2200);
await p.locator('ion-button', { hasText: 'Sell a training pack' }).click(); await p.waitForTimeout(1000);
await modal().locator('ion-input input').first().fill('Ko Zaw');
await p.screenshot({ path: `${out}/pt-sell.png` });
await modal().locator('ion-toolbar ion-button', { hasText: /^Sell$/ }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Training pack sold to Ko Htet/), 'toast: Training pack sold to Ko Htet');
const packs = () => p.locator('.pt-packs');
console.log('packs:', clean(await packs().innerText()));
expect(clean(await packs().innerText()).includes('10 of 10 left'), 'the pack shows 10 of 10 left');
const after = await db();
expect(after.users.find((u) => u.id === 'u_htet').membershipEnd === endBefore, 'the membership end date stays the same');
expect(after.payments.some((x) => x.memberId === 'u_htet' && x.ptSessions === 10 && x.amount === 250000), 'the sale is a payment for 10 sessions');
expect(await bodyHas(/Training · 10 sessions/), 'the payment history says what it was for');

// ---- ticking a session off, undoing it, ticking again
const tick = async () => {
  await packs().locator('ion-button', { hasText: 'Session done' }).click(); await p.waitForTimeout(800);
  return p.locator('ion-alert input').inputValue();
};
expect(await tick() === 'Ko Zaw', 'the coach is filled in from the pack');
await p.locator('ion-alert button', { hasText: 'Session done' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Session ticked off · 9 left/), 'toast: Session ticked off · 9 left');
await p.locator('.pt-sessions ion-button', { hasText: 'Undo' }).click(); await p.waitForTimeout(800);
await p.locator('ion-alert button', { hasText: 'Undo' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Session taken back/), 'the front desk takes a mistake back');
expect(clean(await packs().innerText()).includes('10 of 10 left'), 'back to 10 left');
await tick();
await p.locator('ion-alert button', { hasText: 'Session done' }).click(); await p.waitForTimeout(1500);
expect(clean(await packs().innerText()).includes('9 of 10 left'), 'ticked again: 9 of 10 left');
await p.locator('.pt-packs').scrollIntoViewIfNeeded();
await p.screenshot({ path: `${out}/pt-desk.png` });

// ---- Ko Htet sees it on Me
await login('09 420 333 444', false);
await go('/member/me', 2500);
const mine = clean(await p.locator('.pt-mine').innerText());
console.log('member sees:', mine);
expect(mine.includes('9 sessions left') && mine.includes('Ko Zaw'), 'the member sees sessions left and the coach');
await p.locator('.pt-mine').scrollIntoViewIfNeeded();
await p.screenshot({ path: `${out}/pt-member.png` });

// ---- the owner's report
await login('09 123 456 789', false);
await go('/owner/dashboard/report', 2500);
const report = clean(await p.locator('.training-report').innerText());
console.log('training report:', report);
expect(report.includes('Ko Zaw') && /packs? sold/.test(report), 'the report shows the coach\'s sessions and sales');
expect(report.includes('paid sessions still to give'), 'and the sessions still owed');
await p.locator('.training-report').scrollIntoViewIfNeeded();
await p.screenshot({ path: `${out}/pt-report.png` });

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
