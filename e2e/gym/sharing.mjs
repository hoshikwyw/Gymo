// Stop QR sharing. The owner sees on Home that Nay Lin's account checked in from another phone today,
// with an "Another phone" mark on today's check-ins; on Shared accounts? he has 2 phones, and "It's fine"
// remembers them. The check-in QR page shows the changing QR with its countdown; the owner turns the
// printed QR off. Ko Htet's printed-QR check-in is then refused; the changing code works and his pass
// shows a ticking clock. When his account checks in from a friend's phone, it is marked and the owner told.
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
const p = await browser.newPage({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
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
const setDb = (fn) => p.evaluate((src) => {
  const d = JSON.parse(localStorage.getItem('gymo-db-v1'));
  new Function('d', src)(d);
  localStorage.setItem('gymo-db-v1', JSON.stringify(d));
}, fn);
const page = () => p.locator('.ion-page:not(.ion-page-hidden)').last();
const modal = () => p.locator('ion-modal.show-modal').last();
const bodyHas = async (re) => re.test(await p.locator('body').innerText());
const toasts = () => p.evaluate(() => [...document.querySelectorAll('.tst-viewport .tst')].map((e) => e.innerText.replace(/\s+/g, ' ')).join(' | '));

// The demo's changing code, made the same way as liveCodeOf() in src/data/mockApi.ts.
const liveCode = (printed) => {
  const seed = `${printed}:${Math.floor(Date.now() / 1000 / 30)}`;
  let h = 0x811c9dc5;
  let out = '';
  for (let i = 0; i < 8; i++) {
    for (const ch of `${seed}:${i}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0;
    out += 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[h % 32];
  }
  return out;
};
const typeCode = async (code) => {
  await page().locator('ion-button', { hasText: /^Check in$/ }).click(); await p.waitForTimeout(800);
  const box = modal().locator('ion-input input');
  if (!(await box.waitFor({ timeout: 4000 }).then(() => true, () => false))) await modal().locator('ion-button', { hasText: 'Type the code instead' }).click();
  await modal().locator('ion-input input').fill(code);
  await modal().locator('ion-button[type=submit]').click(); await p.waitForTimeout(1500);
};

// ---- The owner: Nay Lin's account checked in from another phone today
await login('09 123 456 789', true);
await go('/owner/dashboard', 2400);
const link = clean(await page().locator('[data-testid=sharing-link]').innerText());
expect(link.includes('Shared accounts?') && link.includes('1 account checked in from another phone'), 'Home: 1 account checked in from another phone');
const marked = page().locator('ion-item', { has: p.locator('[data-testid=new-phone]') });
expect(await marked.count() === 1 && clean(await marked.innerText()).includes('Nay Lin'), 'today\'s check-ins mark Nay Lin: Another phone');

await page().locator('[data-testid=sharing-link]').click(); await p.waitForTimeout(2000);
const row = page().locator('[data-testid=sharing-row]');
expect(await row.count() === 1 && clean(await row.innerText()).includes('Nay Lin') && clean(await row.innerText()).includes('2 phones in 30 days'),
  'Shared accounts: Nay Lin, 2 phones in 30 days');
await row.locator('[data-testid=sharing-fine]').click(); await p.waitForTimeout(600);
await p.locator('ion-alert button', { hasText: 'Remember' }).click(); await p.waitForTimeout(1500);
expect((await db()).knownPhones?.length === 2 && await page().locator('[data-testid=sharing-row]').count() === 0
  && await bodyHas(/No account checked in from another phone/), '"It\'s fine" remembers both phones and he is off the list');

// ---- The check-in QR: the changing one, and the printed one turned off
await go('/owner/more/checkin-qr', 2200);
const printed = Object.values((await db()).checkInCodes)[0];
expect(clean(await page().locator('[data-testid=printed-qr] [data-testid=checkin-code]').innerText()).replace(' ', '') === printed,
  'the printed QR shows its code');
await page().locator('[data-testid=toggle-live]').click(); await p.waitForTimeout(1500);
const liveText = clean(await page().locator('[data-testid=live-qr]').innerText());
const shownCode = clean(await page().locator('[data-testid=live-qr] [data-testid=checkin-code]').innerText()).replace(' ', '');
expect(shownCode !== printed && /^[A-HJ-NP-Z2-9]{8}$/.test(shownCode) && /Changes in \d+ s/.test(liveText), 'the changing QR shows its own code and a countdown');
await page().locator('[data-testid=live-only]').click(); await p.waitForTimeout(1500);
const branchId = Object.keys((await db()).checkInCodes)[0];
expect((await db()).checkInLiveOnly?.[branchId] === true && await bodyHas(/The printed QR is off/)
  && await page().locator('[data-testid=toggle-live]').count() === 0, 'the owner turns the printed QR off');
await p.screenshot({ path: 'e2e/.out/sharing-live-qr.png' });

// ---- Ko Htet, on his own phone
await p.evaluate(() => localStorage.setItem('gymo-device', 'e2e-phone-htet'));
await login('09 420 333 444', false);
await go('/member/today', 2000);
await typeCode(printed);
expect((await toasts()).includes('This QR has changed') && !(await db()).checkIns.some((c) => c.memberId === 'u_htet' && Date.now() - Date.parse(c.at) < 60_000),
  'the printed code is refused: this QR has changed');
await modal().locator('ion-input input').fill(liveCode(printed));
await modal().locator('ion-button[type=submit]').click(); await p.waitForTimeout(1500);
const mine = (await db()).checkIns.find((c) => c.memberId === 'u_htet' && Date.now() - Date.parse(c.at) < 60_000);
expect(mine?.deviceId === 'e2e-phone-htet' && mine.newPhone === false, 'the changing code checks him in, from his phone, not marked');
await p.screenshot({ path: 'e2e/.out/sharing-today.png' });
await page().locator('[data-testid=show-pass]').click(); await p.waitForTimeout(1200);
const pass = modal().locator('[data-testid=checkin-pass]');
const clock1 = await pass.locator('.checkin-pass-clock').innerText();
await p.waitForTimeout(1300);
const clock2 = await pass.locator('.checkin-pass-clock').innerText();
expect(clean(await pass.innerText()).includes('Ko Htet') && clean(await pass.innerText()).includes('Checked in at') && clock1 !== clock2,
  'his pass shows his name, when he came, and a ticking clock');
await p.screenshot({ path: 'e2e/.out/sharing-pass.png' });

// ---- Tomorrow his account checks in from a friend's phone (today's visit moved back a day here)
await setDb(`d.checkIns.forEach((c) => { if (c.memberId === 'u_htet' && Date.now() - Date.parse(c.at) < 3600000) c.at = new Date(Date.now() - 86400000).toISOString(); });`);
await p.evaluate(() => localStorage.setItem('gymo-device', 'e2e-phone-friend'));
await go('/member/today', 2000);
await typeCode(liveCode(printed));
const friend = (await db()).checkIns.find((c) => c.memberId === 'u_htet' && c.deviceId === 'e2e-phone-friend');
expect(friend?.newPhone === true && (await db()).notifications.some((n) => n.profileId === 'u_owner' && n.kind === 'sharedPhone' && n.data.name === 'Ko Htet'),
  'from another phone it is marked and the owner is told');

await login('09 123 456 789', false);
await go('/owner/dashboard', 2400);
expect(clean(await page().locator('[data-testid=sharing-link]').innerText()).includes('1 account checked in from another phone'),
  'Home: his account is on Shared accounts?');
await p.screenshot({ path: 'e2e/.out/sharing.png' });

await browser.close();
if (errors.length) console.log('page errors:', errors);
if (failures.length || errors.length) process.exit(1);
console.log('sharing: all passed');
