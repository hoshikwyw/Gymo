// Free guest visits: the member sees their free guest visits on Today with the friend they invited, cannot
// invite a member, invites another friend (then none are left) and takes the pass back. The front desk
// sees who is expected on Home, lets the friend in (the member is told, the friend becomes an enquiry
// "Guest of Ma Thiri") and has no setting. The owner turns guest visits off and the card goes away.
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
const card = () => page().locator('[data-testid=guest-card]');
const invite = async (name, phone) => {
  await card().locator('[data-testid=guest-invite]').click(); await p.waitForTimeout(1000);
  await modal().locator('[data-testid=guest-name] input').fill(name);
  await modal().locator('[data-testid=guest-phone] input').fill(phone);
  await modal().locator('[data-testid=guest-save]').click(); await p.waitForTimeout(1500);
};

// ---- The member: free visits left, the friend she invited
await login('09 250 111 222', true);
await go('/member/today', 2400);
const start = clean(await card().innerText());
expect(start.includes('Free guest visit') && start.includes('1 free guest visit left this month'), 'Today: Free guest visit, 1 left this month');
expect(await card().locator('[data-testid=guest-pass]', { hasText: 'Ko Myo' }).count() === 1 && /Good until/.test(start), 'her pass for Ko Myo, good until a day');

await invite('Su Myat', '09 960 777 888');
expect(await bodyHas(/already a member/) && (await db()).guestPasses.length === 2, 'a member cannot be invited');
await modal().locator('ion-button', { hasText: 'Cancel' }).click(); await p.waitForTimeout(800);
await invite('Ko Aung', '09 777 900 300');
expect(await bodyHas(/Pass made/) && (await db()).guestPasses.some((x) => x.name === 'Ko Aung' && x.memberId === 'u_thiri'), 'she invites Ko Aung');
expect(clean(await card().innerText()).includes('No free guest visits left') && await card().locator('[data-testid=guest-invite]').count() === 0,
  'none left: no invite button');
await card().locator('[data-testid=guest-pass]', { hasText: 'Ko Aung' }).locator('[data-testid=guest-cancel]').click(); await p.waitForTimeout(700);
await p.locator('ion-alert button', { hasText: 'Take back' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Pass taken back/) && clean(await card().innerText()).includes('1 free guest visit left'), 'taking it back frees the visit');

// ---- The front desk lets Ko Myo in
await login('09 450 888 999', false);
await go('/owner/dashboard', 2200);
expect(clean(await page().locator('ion-item', { hasText: 'Guests' }).innerText()).includes('1 expected'), 'Home: Guests, 1 expected');
await go('/owner/dashboard/guests', 2000);
const list = clean(await page().innerText());
expect(list.includes('Expected') && list.includes('Ko Myo') && list.includes('Guest of Ma Thiri'),
  'Ko Myo is expected, with whose guest he is');
expect(await page().locator('[data-testid=guest-setting]').count() === 0, 'the desk has no setting');
await page().locator('[data-testid=guest-row]', { hasText: 'Ko Myo' }).locator('[data-testid=guest-let-in]').click(); await p.waitForTimeout(700);
expect(await bodyHas(/Guest of Ma Thiri\. Phone 09 777 900 100/), 'the alert shows whose guest and the phone');
await p.locator('ion-alert button', { hasText: 'Let in' }).click(); await p.waitForTimeout(1500);
const after = await db();
const pass = after.guestPasses.find((x) => x.id === 'gp_myo');
const lead = after.leads.find((l) => l.id === pass?.leadId);
expect(await bodyHas(/Ko Myo is in/) && !!pass.usedAt && pass.usedBy === 'u_hnin', 'let in: the pass is used');
expect(lead?.name === 'Ko Myo' && lead.source === 'friend' && lead.status === 'new' && lead.guestOf === 'u_thiri' && !!lead.followUp,
  'Ko Myo is an enquiry from a friend, to call');
expect(after.notifications.some((n) => n.profileId === 'u_thiri' && n.kind === 'guestCame' && n.data.name === 'Ko Myo'), 'Ma Thiri is told');
await go('/owner/dashboard/leads', 2000);
expect(clean(await page().locator('[data-testid=lead-row]', { hasText: 'Ko Myo' }).innerText()).includes('Guest of Ma Thiri'), 'the enquiry says whose guest');

// ---- The owner turns guest visits off
await login('09 123 456 789', false);
await go('/owner/dashboard/guests', 2000);
await page().locator('[data-testid=guest-setting] ion-chip', { hasText: 'Off' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Guest visits updated/) && (await db()).gyms[0].guestPasses === 0, 'the owner turns them off');
await login('09 250 111 222', false);
await go('/member/today', 2400);
expect(await card().count() === 0, 'members no longer see the guest card');

expect(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
await browser.close();
if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
console.log('\nall passed');
