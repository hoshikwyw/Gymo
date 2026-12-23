// Class booking: a member books the last spot, the next member joins the waiting list and gets the
// spot when the first cancels. The front desk sees today's classes on Home, who is coming, and books
// and cancels for a member. The owner sets spots in the timetable editor.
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
const spin = () => p.locator('.at-gym .class-row', { hasText: 'Test Spin' });
const spinText = async () => clean(await spin().innerText());

// A class late today with one spot, so the test does not depend on the day it runs.
await login('09 123 456 789', true);
await p.evaluate(() => {
  const db = JSON.parse(localStorage.getItem('gymo-db-v1'));
  const weekday = ((new Date().getDay() + 6) % 7) + 1;
  db.classes.push({ id: 'cl_test_spin', gymId: db.gyms[0].id, weekday, startsAt: '23:30', minutes: 30, name: 'Test Spin', coach: 'Ko Zaw', spots: 1 });
  localStorage.setItem('gymo-db-v1', JSON.stringify(db));
});

// ---- the owner's timetable editor shows spots
await go('/owner/more/timetable');
const editor = clean(await p.locator('ion-content:visible').last().innerText());
expect(editor.includes('1 spot') && editor.includes('Walk-in') && editor.includes('12 spots'), 'the editor shows spots and walk-in classes');

// ---- Ma Thiri books the only spot
await login('09 250 111 222', false);
await go('/member/today', 2500);
console.log('thiri sees:', await spinText());
expect((await spinText()).includes('1 spot left'), 'a member sees the spots left');
await spin().locator('ion-button', { hasText: 'Book' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Spot booked/), 'toast: Spot booked');
expect((await spinText()).includes('Booked'), 'the button now says Booked');
await p.screenshot({ path: `${out}/booking-member.png` });

// ---- Ko Htet finds it full and joins the waiting list
await login('09 420 333 444', false);
await go('/member/today', 2500);
console.log('htet sees:', await spinText());
expect((await spinText()).includes('Full'), 'the next member sees it is full');
await spin().locator('ion-button', { hasText: 'Join waiting list' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/on the waiting list/), 'toast: on the waiting list');
expect((await spinText()).includes('Waiting list #1'), 'they see their place: #1');

// ---- Ma Thiri cancels; Ko Htet moves in
await login('09 250 111 222', false);
await go('/member/today', 2500);
await spin().locator('ion-button', { hasText: 'Booked' }).click(); await p.waitForTimeout(800);
console.log('cancel alert:', clean(await p.locator('ion-alert').innerText()));
await p.locator('ion-alert button', { hasText: 'Cancel spot' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Booking cancelled/), 'toast: Booking cancelled');
expect((await spinText()).includes('Full') && (await spinText()).includes('Join waiting list'),
  'the spot went to Ko Htet, so it is full again for Ma Thiri');

// ---- the front desk: Today's classes and who is coming
await login('09 450 888 999', false);
await go('/owner/dashboard', 2500);
const desk = clean(await p.locator('.desk-classes').innerText());
console.log('desk classes:', desk);
expect(desk.includes('Test Spin') && desk.includes('1 of 1 booked'), 'Home shows today\'s class: 1 of 1 booked');
await p.locator('.desk-classes ion-item', { hasText: 'Test Spin' }).click(); await p.waitForTimeout(1500);
const roster = () => p.locator('ion-modal.show-modal');
const rosterText = async () => clean(await roster().locator('ion-content').innerText());
console.log('roster:', await rosterText());
expect((await rosterText()).includes('Ko Htet'), 'the waiting list moved Ko Htet into the spot');
await roster().locator('ion-button', { hasText: 'Book a member' }).click(); await p.waitForTimeout(600);
await roster().locator('ion-searchbar input').fill('Nay'); await p.waitForTimeout(800);
await roster().locator('ion-item', { hasText: 'Nay Lin' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Nay Lin is on the waiting list/), 'the desk books a member without the app onto the waiting list');
expect((await rosterText()).includes('Waiting list') && (await rosterText()).includes('1. Nay Lin'), 'the roster shows the waiting list');
await p.screenshot({ path: `${out}/booking-roster.png` });
await roster().locator('ion-item', { hasText: 'Nay Lin' }).locator('ion-button').click(); await p.waitForTimeout(700);
await p.locator('ion-alert button', { hasText: 'Cancel spot' }).click(); await p.waitForTimeout(1500);
expect(!(await rosterText()).includes('Nay Lin'), 'the desk cancels a booking');

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
