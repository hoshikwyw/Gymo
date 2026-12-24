// Win back: the front desk sees members whose membership ended in the last 90 days, filters by when,
// picks several and sends one SMS (logged for each, with the comeback offer in the message); renewing a
// lapsed member with the offer adds the free days and marks the payment; the owner changes the offer and
// sees who came back in the report.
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
p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket|Failed to load resource|sms:|viber:|scheme/.test(m.text()) && errors.push(m.text()));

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
const rows = () => p.locator('.winback-list:visible ion-item');
const DAY = 86_400_000;

// ---- the front desk; Su Myat ended 10 days ago and Ko Htet 45 (Aung Paing 5, in the demo)
await login('09 450 888 999', true);
await p.evaluate((DAY) => {
  const d = JSON.parse(localStorage.getItem('gymo-db-v1'));
  d.users.find((u) => u.id === 'u_sumyat').membershipEnd = new Date(Date.now() - 10 * DAY).toISOString();
  d.users.find((u) => u.id === 'u_htet').membershipEnd = new Date(Date.now() - 45 * DAY).toISOString();
  localStorage.setItem('gymo-db-v1', JSON.stringify(d));
}, DAY);
await go('/owner/dashboard', 2200);
const link = p.locator('ion-item', { hasText: 'Win back' });
expect(clean(await link.innerText()).includes('3 members ended in the last 90 days'), 'Home shows 3 members to win back');
await link.click(); await p.waitForTimeout(1800);
const offer = clean(await p.locator('.winback-offer:visible').innerText());
console.log('offer:', offer);
expect(offer.includes('7 free days') && await p.locator('.winback-offer:visible ion-button').count() === 0, 'the desk sees the 7 free days offer but cannot change it');
expect(await rows().count() === 3, 'three members are listed');
await p.locator('ion-segment-button', { hasText: '31–60' }).click(); await p.waitForTimeout(500);
expect(await rows().count() === 1 && clean(await rows().first().innerText()).includes('Ko Htet'), '31–60 days shows Ko Htet');
await p.locator('ion-segment-button', { hasText: 'All' }).click(); await p.waitForTimeout(500);

// ---- message all three with one SMS
await p.locator('ion-button', { hasText: 'Pick all' }).click(); await p.waitForTimeout(400);
await p.locator('.winback-send ion-button').click(); await p.waitForTimeout(1000);
await modal().locator('ion-segment-button', { hasText: 'English' }).click(); await p.waitForTimeout(500);
const text = await modal().locator('textarea').inputValue();
console.log('message:', text.replace(/\n/g, ' | '));
expect(text.startsWith('Hello,') && text.includes('we miss you at Power House Gym') && text.includes('get 7 free days'), 'the message greets everyone and has the offer');
await p.screenshot({ path: `${out}/win-back-message.png` });
expect(await modal().locator('ion-button', { hasText: 'Send one SMS to 3' }).count() === 1, 'one SMS can go to all three');
// Copying for Viber stays in the app (the SMS button leaves it for the phone's SMS app).
await modal().locator('ion-button', { hasText: 'Copy for Viber' }).click(); await p.waitForTimeout(2000);
const sent = (await db()).reminders.filter((r) => r.kind === 'winback');
expect(await bodyHas(/Message copied/) && sent.length === 3 && new Set(sent.map((r) => r.memberId)).size === 3,
  'a win-back message is logged for each of the three');
await go('/owner/dashboard/winback', 1800);
expect(clean(await rows().first().innerText()).includes('Ma Hnin'), 'the list shows who messaged them');
await p.screenshot({ path: `${out}/win-back.png` });

// ---- Su Myat comes back with the offer
await go('/owner/members/u_sumyat', 2200);
await p.locator('ion-button:visible', { hasText: 'Renew' }).first().click(); await p.waitForTimeout(1000);
await modal().locator('ion-chip', { hasText: 'Comeback offer: 7 free days' }).click(); await p.waitForTimeout(400);
await modal().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
const back = await db();
const su = back.users.find((u) => u.id === 'u_sumyat');
const pay = back.payments.filter((x) => x.memberId === 'u_sumyat').sort((a, b) => b.paidAt.localeCompare(a.paidAt))[0];
const days = Math.round((new Date(su.membershipEnd) - Date.now()) / DAY);
console.log('days left:', days);
expect(pay.comeback === true && days >= 35 && days <= 39, 'she gets a month and 7 free days, marked as a comeback');
await go('/owner/members/u_paing', 2200);
await p.locator('ion-button:visible', { hasText: 'Renew' }).first().click(); await p.waitForTimeout(1000);
expect(await modal().locator('ion-chip', { hasText: 'Comeback offer' }).count() === 1, 'the offer is offered for Aung Paing too');
await modal().locator('ion-toolbar ion-button', { hasText: 'Cancel' }).click(); await p.waitForTimeout(800);
await go('/owner/members/u_thiri', 2200);
await p.locator('ion-button:visible', { hasText: 'Renew' }).first().click(); await p.waitForTimeout(1000);
expect(await modal().locator('ion-chip', { hasText: 'Comeback offer' }).count() === 0, 'but not for Ma Thiri, who is still a member');
await modal().locator('ion-toolbar ion-button', { hasText: 'Cancel' }).click(); await p.waitForTimeout(800);

// ---- the owner changes the offer and sees the numbers
await login('09 123 456 789');
await go('/owner/dashboard/winback', 2000);
expect(clean(await p.locator('.winback-numbers:visible').innerText()).includes('1 / 3'), 'the owner sees 1 of 3 came back this month');
await p.locator('.winback-offer:visible ion-button', { hasText: 'Edit' }).click(); await p.waitForTimeout(900);
await modal().locator('ion-segment-button', { hasText: '% off' }).click(); await p.waitForTimeout(300);
await modal().locator('ion-input input').first().fill('10');
await modal().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Comeback offer saved/) && clean(await p.locator('.winback-offer:visible').innerText()).includes('10% off'), 'the owner changes it to 10% off');
expect((await db()).gyms[0].comeback.kind === 'percent', 'the offer is saved as 10% off');
await go('/owner/members/u_paing', 2200);
await p.locator('ion-button:visible', { hasText: 'Renew' }).first().click(); await p.waitForTimeout(1000);
await modal().locator('ion-chip', { hasText: 'Comeback offer: 10% off' }).click(); await p.waitForTimeout(400);
expect(await modal().locator('input[type=number]').inputValue() === '45000', 'applying 10% off makes 1 month 45,000 Ks');
await modal().locator('ion-toolbar ion-button', { hasText: 'Cancel' }).click(); await p.waitForTimeout(800);
await go('/owner/dashboard/report', 2500);
const report = clean(await p.locator('.winback-report').innerText().catch(() => ''));
console.log('report:', report);
expect(report.includes('1 / 3') && report.includes('1 renewal used the comeback offer'), 'the report shows who came back and the offer used');

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
