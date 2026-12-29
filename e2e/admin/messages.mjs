// Admin app, Messages: the Gymo team writes to gym teams, members or everyone, in all gyms or one; it asks
// first, says how many it reached, saves it in each person's notifications and lists what was sent.
import { chromium } from 'playwright-core';
const BASE = process.env.ADMIN_URL ?? 'http://localhost:5198';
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
p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket|ERR_/.test(m.text()) && errors.push(m.text()));
const page = () => p.locator('.ion-page:not(.ion-page-hidden)').last();
const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('gymo-db-v1')));
const bodyHas = async (re) => re.test(await p.locator('body').innerText());

await p.goto(`${BASE}/`); await p.waitForTimeout(1200);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1500);
await page().locator('form input[type=tel]').fill('09 123 456 789');
await page().locator('form input[type=password]').fill('gymo1234');
await page().locator('form ion-button[type=submit]').click(); await p.waitForTimeout(2500);

await page().locator('ion-segment.admin-tabs ion-segment-button', { hasText: 'Messages' }).click(); await p.waitForTimeout(1200);
const sent = () => page().locator('[data-testid=msg-sent] ion-item');
expect(await sent().count() === 1 && clean(await sent().first().innerText()).includes('New in Gymo: the leaderboard')
  && clean(await sent().first().innerText()).includes('Everyone · All gyms · 5 people'), 'the message sent before is listed: everyone, all gyms, 5 people');

// Nothing to send without a title.
await page().locator('[data-testid=msg-send]').click(); await p.waitForTimeout(700);
expect(await bodyHas(/Please fill/) && await p.locator('ion-alert').count() === 0, 'a title is needed');

// Members of Power House Gym.
await page().locator('[data-testid=msg-audience] ion-segment-button', { hasText: 'Members' }).click(); await p.waitForTimeout(300);
expect(await bodyHas(/Members who use the app/), 'it says who "Members" are');
await page().locator('[data-testid=msg-gym]').click(); await p.waitForTimeout(800);
await p.locator('ion-action-sheet button', { hasText: 'Power House Gym' }).click(); await p.waitForTimeout(800);
await page().locator('[data-testid=msg-title] input').fill('Thingyan hours');
await page().locator('[data-testid=msg-body] textarea').fill('Gyms may close during Thingyan. Check your gym\'s announcements.');
await page().locator('[data-testid=msg-send]').click(); await p.waitForTimeout(800);
const ask = clean(await p.locator('ion-alert').innerText());
expect(ask.includes('Send "Thingyan hours" to Members in Power House Gym?'), 'it asks first, naming who and where');
await p.locator('ion-alert button', { hasText: 'Send' }).click(); await p.waitForTimeout(1800);
expect(await bodyHas(/Sent to 3 people/), 'sent to the 3 members who use the app');
let d = await db();
const to = d.notifications.filter((n) => n.kind === 'gymoMessage' && n.data.title === 'Thingyan hours');
expect(to.map((n) => n.profileId).sort().join(',') === 'u_htet,u_paing,u_thiri' && to.every((n) => n.sender === 'gymo' && n.data.path === '/member/notifications'),
  'each member has it in Notifications, from Gymo');
expect(await sent().count() === 2 && clean(await sent().first().innerText()).includes('Members · Power House Gym · 3 people'), 'it is first in the sent list');
expect(await page().locator('[data-testid=msg-title] input').inputValue() === '', 'the form is cleared');

// Gym teams everywhere.
await page().locator('[data-testid=msg-audience] ion-segment-button', { hasText: 'Gym teams' }).click(); await p.waitForTimeout(300);
await page().locator('[data-testid=msg-gym]').click(); await p.waitForTimeout(800);
await p.locator('ion-action-sheet button', { hasText: 'All gyms' }).click(); await p.waitForTimeout(800);
await page().locator('[data-testid=msg-title] input').fill('New: equipment and repairs');
await page().locator('[data-testid=msg-send]').click(); await p.waitForTimeout(800);
await p.locator('ion-alert button', { hasText: 'Send' }).click(); await p.waitForTimeout(1800);
d = await db();
const teams = d.users.filter((u) => u.role !== 'member').map((u) => u.id).sort().join(',');
expect(d.notifications.filter((n) => n.data.title === 'New: equipment and repairs').map((n) => n.profileId).sort().join(',') === teams
  && d.notifications.filter((n) => n.data.title === 'New: equipment and repairs').every((n) => n.data.path === '/owner/notifications'),
  'gym teams: every owner and front desk person, opening their notifications');

expect(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
await browser.close();
if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
console.log('\nall passed');
