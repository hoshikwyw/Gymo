// Privacy, terms and delete-account pages; staff password reset; a member deletes their account; the owner deletes the gym.
import { chromium } from 'playwright-core';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
const out = process.env.E2E_OUT ?? 'e2e/.out';
const errors = [];
const browser = await chromium.launch({ channel: 'chrome' });
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
p.setDefaultTimeout(8000);
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket|ERR_/.test(m.text()) && errors.push(m.text()));
const page = () => p.locator('ion-router-outlet .ion-page:not(.ion-page-hidden):visible').last();
const body = async () => clean(await p.locator('body').innerText());
async function login(phone) {
  // Log out by forgetting the session; the demo data stays.
  await p.evaluate(() => localStorage.removeItem('gymo-session'));
  await p.goto(`${BASE}/welcome`); await p.waitForTimeout(900);
  await p.locator('form input[type=tel]').fill(phone); await p.locator('form input[type=password]').fill('gymo1234');
  await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(2000);
  // A login given a one-time code must choose a new password first.
  if (await p.locator('ion-modal.password-gate.show-modal').count()) {
    await p.locator('ion-modal.password-gate input[type=password]').fill('newpass123');
    await p.locator('ion-modal.password-gate ion-button[type=submit]').click(); await p.waitForTimeout(1500);
    console.log('  (chose a new password after a reset)');
  }
}

await p.goto(`${BASE}/welcome`); await p.waitForTimeout(800);
await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(1000);
console.log('welcome links:', clean(await p.locator('.legal-links').innerText()));
await p.locator('.legal-links a', { hasText: 'Privacy' }).click(); await p.waitForTimeout(1200);
console.log('privacy:', new URL(p.url()).pathname, '|', clean(await page().locator('.legal-meta').innerText()), '| sections', await page().locator('.legal section').count());
for (const path of ['terms', 'delete-account']) {
  await p.goto(`${BASE}/${path}`); await p.waitForTimeout(1200);
  console.log(path, 'logged out:', new URL(p.url()).pathname, '|', clean(await page().locator('.legal h1').innerText()), '| sections', await page().locator('.legal section').count());
}

// Owner: settings rows, staff code, admin support phone and owner code.
await login('09 123 456 789');
await p.goto(`${BASE}/owner/more`); await p.waitForTimeout(1400);
console.log('settings rows:', await page().locator('.settings-list ion-item').allInnerTexts().then((a) => a.map(clean).join(' | ')));
await p.locator('.staff-list ion-button:visible').first().click(); await p.waitForTimeout(600);
console.log('staff reset ask:', clean(await p.locator('ion-alert .alert-message').innerText()).slice(0, 60));
await p.locator('ion-alert button', { hasText: 'Reset password' }).click(); await p.waitForTimeout(1500);
console.log('staff code:', clean(await p.locator('ion-alert.code-alert .alert-sub-title').innerText()));
await p.locator('ion-alert.code-alert button').click(); await p.waitForTimeout(500);
await page().locator('.settings-list ion-item', { hasText: 'Privacy policy' }).click(); await p.waitForTimeout(1200);
console.log('settings -> privacy:', new URL(p.url()).pathname);

await p.goto(`${BASE}/owner/more/subscription`); await p.waitForTimeout(1500);
console.log('subscription contact buttons:', await page().locator('.card', { hasText: 'not listed' }).locator('ion-button').count());
await p.goto(`${BASE}/privacy`); await p.waitForTimeout(1200);
console.log('privacy contact:', clean(await page().locator('.legal-contact').innerText()));

// Member deletes their account.
await login('09 250 111 222');
await p.goto(`${BASE}/member/me`); await p.waitForTimeout(1500);
await page().locator('ion-item.delete-account').click(); await p.waitForTimeout(900);
const sheet = p.locator('ion-modal.show-modal');
console.log('member sheet:', clean(await sheet.locator('.delete-sheet').innerText()));
await p.screenshot({ path: `${out}/p3-member-delete.png` });
await sheet.locator('ion-button', { hasText: 'Delete forever' }).click(); await p.waitForTimeout(2000);
console.log('member after:', new URL(p.url()).pathname, '|', (await body()).match(/Your account was deleted/)?.[0]);
await p.locator('form input[type=tel]').fill('09 250 111 222'); await p.locator('form input[type=password]').fill('gymo1234');
await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(1500);
console.log('member login again:', new URL(p.url()).pathname, '|', (await body()).match(/Wrong phone number or password\./)?.[0]);
const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('gymo-db-v1')));
const d1 = await db();
const htet = d1.users.find((u) => u.phone === '09 250 111 222');
console.log('member record kept:', !!htet, '| body logs left:', d1.bodyLogs.filter((b) => b.memberId === htet?.id).length,
  '| payments kept:', d1.payments.filter((x) => x.memberId === htet?.id).length);

// Staff deletes their account.
await login('09 450 888 999');
await p.goto(`${BASE}/owner/more`); await p.waitForTimeout(1500);
await page().locator('ion-item.delete-account').click(); await p.waitForTimeout(900);
console.log('staff sheet:', clean(await p.locator('ion-modal.show-modal .delete-warning').innerText()).slice(0, 70));
await p.locator('ion-modal.show-modal ion-button', { hasText: 'Delete forever' }).click(); await p.waitForTimeout(2000);
console.log('staff after:', new URL(p.url()).pathname, '| staff left:', (await db()).users.filter((u) => u.role === 'staff').length);

// Owner deletes the gym.
await login('09 123 456 789');
await p.goto(`${BASE}/owner/more`); await p.waitForTimeout(1500);
await page().locator('ion-item.delete-account').click(); await p.waitForTimeout(900);
const os = p.locator('ion-modal.show-modal');
const del = os.locator('ion-button', { hasText: 'Delete forever' });
console.log('owner sheet:', clean(await os.locator('.delete-sheet').innerText()).slice(0, 120));
console.log('disabled empty:', await del.getAttribute('disabled') !== null);
await os.locator('ion-input input').fill('Power House'); await p.waitForTimeout(300);
console.log('disabled wrong:', await del.getAttribute('disabled') !== null);
await os.locator('ion-input input').fill('Power House Gym'); await p.waitForTimeout(300);
console.log('disabled right:', await del.getAttribute('disabled') !== null);
await p.screenshot({ path: `${out}/p3-owner-delete.png` });
await del.click(); await p.waitForTimeout(2200);
const d2 = await db();
console.log('owner after:', new URL(p.url()).pathname, '| gyms', d2.gyms.length, '| users', d2.users.length, '| posts', d2.posts.length,
  '| gymo payments kept', (d2.subscriptionPayments ?? []).length);

// Burmese at 360px.
await p.setViewportSize({ width: 360, height: 780 });
await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('gymo-session') ?? '{"state":{},"version":1}'); s.state.lang = 'my'; s.state.theme = 'light'; s.version = 1; localStorage.setItem('gymo-session', JSON.stringify(s)); });
await p.goto(`${BASE}/privacy`); await p.waitForTimeout(1500);
await p.screenshot({ path: `${out}/p3-my-privacy.png` });
await p.goto(`${BASE}/welcome`); await p.waitForTimeout(1500);
await page().locator('ion-content').evaluate((c) => c.scrollToBottom());
await p.waitForTimeout(500);
await p.screenshot({ path: `${out}/p3-my-welcome.png` });
console.log('errors:', errors);
await browser.close();
if (errors.length) process.exit(1);
