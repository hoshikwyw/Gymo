// Members about to quit: the owner sees "1 paid-up member stopped coming" on Home and Su Myat (last came
// 11 days ago, still paid up) on Not coming lately; picking 14 days takes her off, 10 brings her back.
// The front desk messages her by SMS (logged, shown on her row); "in the app" is off since she has no app.
// Once she has the app, the desk tells her in the app and she gets the notification. The owner sees the
// month's numbers, and after she checks in she is off the list.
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
let p;
// A tab that went to an sms: link stops taking taps in headless Chrome, so the test opens a new one after
// (the demo's data and login stay in the browser's storage).
async function newTab() {
  await p?.close();
  p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket|Failed to load resource|sms:/.test(m.text()) && errors.push(m.text()));
}
await newTab();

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
const rows = () => page().locator('[data-testid=missing-row]');
const bodyHas = async (re) => re.test(await p.locator('body').innerText());
const pickSuMyat = async () => {
  await p.waitForTimeout(1000); // let the rows settle (the last-message line loads after them)
  await rows().filter({ hasText: 'Su Myat' }).locator('ion-checkbox').click(); await p.waitForTimeout(400);
  await page().locator('[data-testid=missing-message]').click(); await p.waitForTimeout(1200);
};

// ---- The owner
await login('09 123 456 789', true);
await go('/owner/dashboard', 2400);
const link = clean(await page().locator('[data-testid=missing-link]').innerText());
expect(link.includes('Not coming lately') && link.includes('1 paid-up member stopped coming'), 'Home: 1 paid-up member stopped coming');
await page().locator('[data-testid=missing-link]').click(); await p.waitForTimeout(2000);
const su = clean(await rows().first().innerText());
expect(await rows().count() === 1 && su.includes('Su Myat') && su.includes('Last came 11 days ago') && su.includes('Paid until'),
  'Su Myat: last came 11 days ago, paid until her end date');
await page().locator('[data-testid=missing-days] ion-chip', { hasText: '14 days' }).click(); await p.waitForTimeout(1500);
expect((await db()).gyms[0].missingDays === 14 && await rows().count() === 0 && await bodyHas(/came in the last 14 days/),
  'at 14 days nobody is on the list');
// The saved toast sits over the chips, so tap through it.
await page().locator('[data-testid=missing-days] ion-chip', { hasText: '10 days' }).dispatchEvent('click'); await p.waitForTimeout(1500);
expect(await rows().count() === 1, 'back at 10 days she is there again');

// ---- The front desk messages her by SMS
await login('09 450 888 999', false);
await go('/owner/dashboard/missing', 2200);
expect(await page().locator('[data-testid=missing-days]').count() === 0 && await bodyHas(/10 days or more/), 'the desk sees the days but cannot change them');
await pickSuMyat();
const text = await modal().locator('ion-textarea textarea').inputValue();
expect(text.includes('Su Myat') && text.includes('Power House Gym'), 'the message is ready, with her name and the gym');
expect(await modal().locator('[data-testid=missing-app]').evaluate((e) => e.disabled) && await bodyHas(/does not use the app/),
  'no app: "in the app" is off');
await modal().locator('[data-testid=missing-sms]').click(); await p.waitForTimeout(2000);
const sent = (await db()).reminders.filter((r) => r.kind === 'missing' && r.memberId === 'u_sumyat');
expect(sent.length === 1 && sent[0].channel === 'sms' && sent[0].sentBy === 'u_hnin', 'the SMS is logged, by Ma Hnin');
await newTab();
await go('/owner/dashboard/missing', 2000);
expect(clean(await rows().first().innerText()).includes('SMS sent') && clean(await rows().first().innerText()).includes('by Ma Hnin'),
  'her row says SMS sent by Ma Hnin');

// ---- She starts using the app: the desk tells her there
await p.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('gymo-db-v1'));
  d.users.find((u) => u.id === 'u_sumyat').appLinked = true;
  localStorage.setItem('gymo-db-v1', JSON.stringify(d));
});
await go('/owner/dashboard/missing', 2000);
await pickSuMyat();
await modal().locator('[data-testid=missing-app]').click(); await p.waitForTimeout(1800);
const after = await db();
expect(await bodyHas(/Told 1 in the app/) && after.notifications.some((n) => n.profileId === 'u_sumyat' && n.kind === 'missYou'),
  'told in the app: she gets the notification');
await p.screenshot({ path: 'e2e/.out/missing.png' });

// ---- The owner's numbers; once she comes she is off the list
await login('09 123 456 789', false);
await go('/owner/dashboard/missing', 2200);
expect(clean(await page().locator('[data-testid=missing-numbers]').innerText()).includes('0 / 1'), 'this month: 1 messaged, none came yet');
await go('/owner/members/u_sumyat', 2200);
await p.locator('ion-button:visible', { hasText: 'Check in now' }).click(); await p.waitForTimeout(1500);
await go('/owner/dashboard/missing', 2200);
expect(await rows().count() === 0 && clean(await page().locator('[data-testid=missing-numbers]').innerText()).includes('1 / 1'),
  'after her visit she is off the list and counts as came back');

await browser.close();
if (errors.length) console.log('page errors:', errors);
if (failures.length || errors.length) process.exit(1);
console.log('missing: all passed');
