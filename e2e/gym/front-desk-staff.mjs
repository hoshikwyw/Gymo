// Front-desk staff: the owner adds and removes them; staff see only their screens and are sent away from the rest.
import { chromium } from 'playwright-core';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
// demo: the offline demo's ids. sb: a Supabase build seeded with supabase/seed.sql (E2E_MODE=sb).
const tag = process.env.E2E_MODE ?? 'demo';
const THIRI = tag === 'demo' ? 'u_thiri' : '20000000-0000-4000-8000-000000000002';
const out = process.env.E2E_OUT ?? 'e2e/.out';
const errors = [];
const browser = await chromium.launch({ channel: 'chrome' });
async function session(phone, clear) {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket/.test(m.text()) && errors.push(m.text()));
  await p.goto(`${BASE}/welcome`); await p.waitForTimeout(1200);
  if (clear) { await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200); }
  await p.locator('form input[type=tel]').fill(phone);
  await p.locator('form input[type=password]').fill('gymo1234');
  await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(3500);
  return p;
}
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const toastText = async (p, re) => [...new Set((await p.locator('body').innerText()).match(re) ?? [])];

// ---- owner manages staff
const o = await session('09 123 456 789', tag === 'demo');
await o.goto(`${BASE}/owner/more`); await o.waitForTimeout(2500);
const staffList = o.locator('.staff-list:visible');
console.log('owner staff list:', clean(await staffList.innerText()));
await o.getByRole('button', { name: 'Add staff' }).click(); await o.waitForTimeout(900);
const modal = o.locator('ion-modal.show-modal');
await modal.locator('ion-button', { hasText: 'Save' }).click(); await o.waitForTimeout(500);
console.log('empty save:', (await o.locator('body').innerText()).includes('Please fill') ? 'warned' : clean((await o.locator('body').innerText()).slice(0, 0)) || 'no warning?');
await modal.locator('ion-input input').first().fill('Ko Aung');
await modal.locator('ion-input input[type=tel]').fill('09 250 111 222');
await modal.locator('ion-button', { hasText: 'Save' }).click(); await o.waitForTimeout(1800);
console.log('taken phone:', (await o.locator('body').innerText()).includes('already used in this gym'));
await modal.locator('ion-input input[type=tel]').fill('09 444 555 666');
await o.screenshot({ path: `${out}/p21-${tag}-addstaff.png` });
await modal.locator('ion-button', { hasText: 'Save' }).click(); await o.waitForTimeout(2500);
console.log('added:', await toastText(o, /[^\n]*added to staff/g), '|', clean(await staffList.innerText()));
await staffList.scrollIntoViewIfNeeded();
await o.screenshot({ path: `${out}/p21-${tag}-staff.png` });
await o.locator('.staff-list ion-item', { hasText: 'Ko Aung' }).locator('ion-button').last().click(); await o.waitForTimeout(700);
console.log('confirm:', clean(await o.locator('ion-alert').innerText()));
await o.locator('ion-alert button', { hasText: 'Remove' }).click(); await o.waitForTimeout(2500);
console.log('removed:', await toastText(o, /Staff member removed/g), '|', clean(await staffList.innerText()));

// ---- front desk
const s = await session('09 450 888 999', false);
console.log('staff url:', new URL(s.url()).pathname);
console.log('tabs:', clean(await s.locator('ion-tab-bar').innerText()));
console.log('stats:', clean(await s.locator('.stats').innerText()));
console.log('hero:', clean(await s.locator('.hero:visible').innerText()));
console.log('report link:', await s.locator('ion-item:visible', { hasText: 'Monthly report' }).count());
await s.screenshot({ path: `${out}/p21-${tag}-desk.png` });
await s.goto(`${BASE}/owner/members/${THIRI}`); await s.waitForTimeout(3000);
const btns = clean((await s.locator('ion-content:visible ion-button').allInnerTexts()).join(' | '));
console.log('member buttons:', btns);
await s.screenshot({ path: `${out}/p21-${tag}-member.png`, fullPage: true });
// renew 1 month
await s.locator('ion-button:visible', { hasText: 'Renew' }).first().click(); await s.waitForTimeout(900);
const rm = s.locator('ion-modal.show-modal');
await rm.locator('ion-button', { hasText: /Save|Record|Confirm/ }).last().click(); await s.waitForTimeout(2500);
console.log('renew:', await toastText(s, /Membership renewed[^\n]*/g));
await s.goto(`${BASE}/owner/more`); await s.waitForTimeout(2500);
const more = clean(await s.locator('ion-content:visible').last().innerText());
// The owner's announcement button says "Add"; its screen-reader label names it. Staff must not have it.
console.log('add announcement button:', await s.getByRole('button', { name: 'Add: New announcement' }).count());
console.log('more has:', ['Gym code', 'Check-in QR', 'Classes', 'Export', 'Edit', 'New announcement', 'Staff', 'Prices'].map((w) => `${w}=${more.includes(w)}`).join(' '));
await s.screenshot({ path: `${out}/p21-${tag}-more.png`, fullPage: true });
await s.goto(`${BASE}/owner/more/checkin-qr`); await s.waitForTimeout(2500);
console.log('qr buttons:', clean((await s.locator('ion-content:visible ion-button').allInnerTexts()).join(' | ')));
for (const path of ['/owner/dashboard/report', '/owner/workouts', '/owner/more/export', '/owner/more/timetable']) {
  await s.goto(`${BASE}${path}`); await s.waitForTimeout(2000);
  console.log(path, '->', new URL(s.url()).pathname);
}
await s.goto(`${BASE}/member/today`); await s.waitForTimeout(2000);
console.log('/member/today ->', new URL(s.url()).pathname);
console.log('ERRORS', errors);
await browser.close();
if (errors.length) process.exit(1);
