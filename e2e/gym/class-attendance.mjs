// Class attendance: at a class that has started, the front desk marks who came and who missed it on
// the roster (and takes a mark back); checking a booked member in marks them as came by themselves.
// A member's page shows their class record, and the owner's monthly report shows each class's
// show-ups and the members who often book and don't come.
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

// A class that started 10 minutes ago, booked by three members, with one more waiting.
await login('09 450 888 999', true);
await p.evaluate(() => {
  const db = JSON.parse(localStorage.getItem('gymo-db-v1'));
  const now = new Date();
  const start = Math.max(0, now.getHours() * 60 + now.getMinutes() - 10);
  const startsAt = `${String(Math.floor(start / 60)).padStart(2, '0')}:${String(start % 60).padStart(2, '0')}`;
  const weekday = ((now.getDay() + 6) % 7) + 1;
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const gymId = db.gyms[0].id;
  db.classes.push({ id: 'cl_test_pump', gymId, weekday, startsAt, minutes: 90, name: 'Test Pump', coach: 'Ko Zaw', spots: 3 });
  const at = new Date(now.getTime() - 86_400_000).toISOString();
  db.classBookings = [...(db.classBookings ?? []), ...[['u_thiri', false], ['u_htet', false], ['u_sumyat', false], ['u_naylin', true]]
    .map(([memberId, waiting], i) => ({ id: `bk_pump_${i}`, gymId, classId: 'cl_test_pump', date, memberId, waiting, createdAt: at }))];
  localStorage.setItem('gymo-db-v1', JSON.stringify(db));
});

// ---- the front desk marks who came
await go('/owner/dashboard', 2500);
await p.locator('.desk-classes ion-item', { hasText: 'Test Pump' }).click(); await p.waitForTimeout(1500);
const roster = () => p.locator('ion-modal.show-modal');
const rosterText = async () => clean(await roster().locator('ion-content').innerText());
const markRow = (name) => roster().locator('ion-item.attend-row', { hasText: name });
console.log('roster:', await rosterText());
expect(await markRow('Ma Thiri').locator('.attend-mark').count() === 2, 'booked members have Came and Missed buttons');
expect(await roster().locator('ion-list').last().locator('.attend-mark').count() === 0, 'people still waiting have none');
await markRow('Ma Thiri').locator('.attend-mark.came').click(); await p.waitForTimeout(1200);
expect(await bodyHas(/Ma Thiri came/), 'toast: Ma Thiri came');
await markRow('Ko Htet').locator('.attend-mark.missed').click(); await p.waitForTimeout(1200);
expect(await bodyHas(/Ko Htet missed it/), 'toast: Ko Htet missed it');
expect((await rosterText()).includes('1 came · 1 missed · 1 not marked'), 'the roster counts came, missed and not marked');
expect(await markRow('Ma Thiri').locator('.attend-mark.came').getAttribute('aria-pressed') === 'true', 'Came stays on for Ma Thiri');
await markRow('Ma Thiri').locator('.attend-mark.came').click(); await p.waitForTimeout(1200);
expect(await bodyHas(/Mark taken back/), 'tapping Came again takes the mark back');
await markRow('Ma Thiri').locator('.attend-mark.came').click(); await p.waitForTimeout(1200);
await p.screenshot({ path: `${out}/attendance-roster.png` });
await roster().locator('ion-button', { hasText: 'Close' }).click(); await p.waitForTimeout(800);

// ---- checking Su Myat in marks the class by itself
await go('/owner/members/u_sumyat', 2200);
await p.locator('ion-button', { hasText: 'Check in now' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Checked in/), 'toast: Checked in');
const marked = await p.evaluate(() => JSON.parse(localStorage.getItem('gymo-db-v1')).classBookings
  .find((b) => b.id === 'bk_pump_2').attended);
expect(marked === true, 'the check-in marked Su Myat as came');

// ---- a member's class record
await go('/owner/members/u_htet', 2200);
const record = clean(await p.locator('.class-record').innerText());
console.log('htet record:', record);
expect(record.includes('Test Pump') && record.includes('Missed'), 'Ko Htet\'s page shows today\'s missed class');
await p.locator('.class-record').scrollIntoViewIfNeeded();
await p.screenshot({ path: `${out}/attendance-member.png` });

// ---- the owner's report
await login('09 123 456 789', false);
await go('/owner/dashboard/report', 2500);
const report = clean(await p.locator('.class-report').innerText());
console.log('class report:', report);
expect(report.includes('Test Pump') && report.includes('3 booked · 2 came · 1 missed'), 'the report counts today\'s class');
const missers = clean(await p.locator('ion-list', { hasText: 'missed' }).last().innerText());
console.log('missers:', missers);
expect(missers.includes('Ko Htet'), 'Ko Htet is on the "often book and don\'t come" list');
await p.locator('.class-report').scrollIntoViewIfNeeded();
await p.screenshot({ path: `${out}/attendance-report.png` });

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
