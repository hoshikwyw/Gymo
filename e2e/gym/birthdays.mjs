// Birthdays and milestones: Home shows who to celebrate today; the front desk greets a birthday by SMS
// with the owner's gift of free days and a visit milestone in the app only, sees who greeted whom, and
// sets a member's birthday on their page; the member sees a birthday card on Today and their milestones
// on Me; the owner changes the birthday gift in More.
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
// A new tab. After an sms: link, headless Chrome stops passing taps to that tab (on a phone the SMS app opens instead).
async function newTab() {
  await p?.close();
  p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket|Failed to load resource|sms:|viber:|scheme/.test(m.text()) && errors.push(m.text()));
}
await newTab();

async function login(phone, clear) {
  await p.goto(`${BASE}/welcome`); await p.waitForTimeout(1000);
  await p.evaluate((clear) => (clear ? localStorage.clear() : localStorage.removeItem('gymo-session')), clear);
  // On a busy machine the first load after signing out can miss the form: load the welcome page again.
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
const modal = () => p.locator('ion-modal.show-modal');
const row = (name) => p.locator('.celebrate-row:visible', { hasText: name });
const DAY = 86_400_000;

// ---- Home and the list
await login('09 450 888 999', true);
await go('/owner/dashboard', 2200);
const link = p.locator('ion-item', { hasText: 'Birthdays and milestones' });
expect(clean(await link.innerText()).includes('2 to celebrate today'), 'Home: 2 to celebrate today');
await link.click(); await p.waitForTimeout(1800);
expect(clean(await row('Su Myat').innerText()).includes('Birthday · Today'), 'Su Myat: birthday today');
expect(clean(await row('Ko Htet').innerText()).includes('50 visits · 2 days ago'), 'Ko Htet: 50 visits, 2 days ago');
expect(clean(await row('Thura').innerText()).includes('Birthday · In 2 days'), 'Thura: birthday in 2 days');

// ---- a birthday, by SMS, with the gift
const endBefore = (await db()).users.find((u) => u.id === 'u_sumyat').membershipEnd;
await row('Su Myat').locator('ion-button', { hasText: 'Greet' }).click(); await p.waitForTimeout(900);
expect(await modal().locator('ion-checkbox', { hasText: 'Add 7 free days as a gift' }).evaluate((c) => c.checked), 'the gift of 7 free days is ticked');
await modal().locator('ion-segment-button', { hasText: 'English' }).click(); await p.waitForTimeout(500);
const msg = await modal().locator('ion-textarea textarea').inputValue();
expect(msg.includes('Hello Su Myat') && msg.includes('happy birthday from all of us at') && msg.includes('7 free days'), 'the greeting says happy birthday and the gift');
await modal().locator('ion-button', { hasText: 'Send SMS' }).click(); await p.waitForTimeout(2000);
let d = await db();
const greeting = (d.celebrations ?? []).find((c) => c.memberId === 'u_sumyat');
const endAfter = d.users.find((u) => u.id === 'u_sumyat').membershipEnd;
expect(greeting?.channel === 'sms' && greeting.giftDays === 7 && greeting.sentBy === 'u_hnin', 'the greeting is noted: SMS, 7 days, by Ma Hnin');
expect(Math.round((new Date(endAfter) - new Date(endBefore)) / DAY) === 7, 'her membership runs 7 days longer');

// ---- a milestone, in the app only
await newTab();
await go('/owner/dashboard/celebrate', 1800);
expect(clean(await row('Su Myat').innerText()).includes('Greeted by Ma Hnin') && clean(await row('Su Myat').innerText()).includes('+7 free days'),
  'Su Myat is under Greeted, by Ma Hnin, +7 free days');
await row('Ko Htet').locator('ion-button', { hasText: 'Greet' }).click(); await p.waitForTimeout(900);
expect(await modal().locator('ion-checkbox').count() === 0, 'no gift for a milestone');
expect((await modal().locator('ion-textarea textarea').inputValue()).includes('50'), 'the message says 50 visits');
await modal().locator('ion-button', { hasText: 'Greet in the app only' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Ko Htet was greeted in the app/) && (await db()).celebrations.some((c) => c.memberId === 'u_htet' && c.channel === 'app'),
  'Ko Htet is greeted in the app');

// ---- a member's birthday on their page
await go('/owner/members/u_thiri', 2200);
const bday = p.locator('.birthday-row:visible ion-item');
await bday.scrollIntoViewIfNeeded();
expect(clean(await bday.innerText()).includes('Not set'), 'Ma Thiri has no birthday yet');
await bday.click(); await p.waitForTimeout(900);
const today = new Date();
const monthName = today.toLocaleDateString('en-GB', { month: 'long' });
await modal().locator('ion-select').nth(0).click(); await p.waitForTimeout(700);
await p.locator('ion-action-sheet button', { hasText: monthName }).click(); await p.waitForTimeout(700);
await modal().locator('ion-select').nth(1).click(); await p.waitForTimeout(700);
await p.locator('ion-action-sheet button').filter({ hasText: new RegExp(`^\\s*${today.getDate()}\\s*$`) }).click(); await p.waitForTimeout(700);
await modal().locator('ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1300);
const thiri = (await db()).users.find((u) => u.id === 'u_thiri');
expect(await bodyHas(/Birthday saved/) && thiri.birthMonth === today.getMonth() + 1 && thiri.birthDay === today.getDate(), 'the desk sets her birthday: today');
expect(clean(await bday.innerText()).includes(`${today.getDate()} ${monthName}`), 'her page shows the birthday');

// ---- the member
await login('09 250 111 222', false);
await go('/member/today', 2200);
expect(clean(await p.locator('.birthday-card:visible').innerText()).includes('Happy birthday, Thiri!'), 'Ma Thiri sees a birthday card on Today');
await go('/member/me', 2200);
const milestones = clean(await p.locator('.milestones-card:visible').innerText());
console.log('milestones:', milestones);
expect(/\d+ more visits to 50 visits/.test(milestones), 'Me shows how far the next milestone is');

// ---- the owner
await login('09 123 456 789', false);
await go('/owner/more', 2000);
const giftCard = p.locator('.birthday-gift:visible');
await giftCard.scrollIntoViewIfNeeded();
await giftCard.locator('ion-chip', { hasText: 'No gift' }).click(); await p.waitForTimeout(1300);
expect(await bodyHas(/Birthday gift saved/) && (await db()).gyms[0].birthdayGiftDays === 0, 'the owner turns the birthday gift off');

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
