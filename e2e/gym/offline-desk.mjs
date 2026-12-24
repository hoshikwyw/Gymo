// Offline front desk: with no internet the front desk checks Su Myat in, renews her and ticks off
// Ma Thiri's training session. They are saved on the phone with a banner counting them, and sent by
// themselves when the internet is back, with the time they happened. A saved action the server then
// refuses (the pack was used up meanwhile) is shown with the reason and can be removed.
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
// Offline, the browser logs failed requests (fonts, live updates): those are expected here.
p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text()) && errors.push(m.text()));

async function login(phone) {
  await p.goto(`${BASE}/welcome`); await p.waitForTimeout(1000);
  await p.evaluate(() => localStorage.clear());
  await p.reload(); await p.waitForTimeout(1000);
  await p.locator('form input[type=tel]').fill(phone); await p.locator('form input[type=password]').fill('gymo1234');
  await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(2500);
}
const bodyHas = async (re) => re.test(await p.locator('body').innerText());
const db = () => p.evaluate(() => JSON.parse(localStorage.getItem('gymo-db-v1')));
const outbox = () => p.evaluate(() => JSON.parse(localStorage.getItem('gymo-outbox') ?? '{"state":{"items":[]}}').state.items);
// Offline the page can't be loaded again: move inside the app instead.
const open = async (path) => {
  await p.evaluate((path) => { history.pushState({}, '', path); dispatchEvent(new PopStateEvent('popstate')); }, path);
  await p.waitForTimeout(1500);
};
const banner = () => p.locator('.desk-sync:visible');
const bannerText = async () => ((await banner().count()) ? clean(await banner().first().innerText()) : '');
const today = new Date().toDateString();

// ---- the front desk opens Su Myat, then the internet goes
await login('09 450 888 999');
// Ma Thiri's page was looked at earlier today: the phone keeps a copy of it, even after a reload.
await p.goto(`${BASE}/owner/members/u_thiri`); await p.waitForTimeout(2500);
await p.goto(`${BASE}/owner/members/u_sumyat`); await p.waitForTimeout(2200);
const before = await db();
await ctx.setOffline(true); await p.waitForTimeout(800);
console.log('banner:', await bannerText());
expect((await bannerText()).includes('No internet'), 'a banner says there is no internet');

// ---- check-in, saved on the phone
await p.locator('ion-button:visible', { hasText: 'Check in now' }).click(); await p.waitForTimeout(1200);
expect(await bodyHas(/Saved on this phone/), 'toast: saved on this phone');
expect(await bodyHas(/Check-in saved, waiting to send/), 'the check-in button becomes a waiting note');
expect((await bannerText()).includes('1 action waiting to send'), 'the banner counts 1 waiting');

// ---- a cash renewal, saved too
await p.locator('ion-button:visible', { hasText: 'Renew' }).first().click(); await p.waitForTimeout(1000);
await p.locator('ion-modal.show-modal ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
expect((await bannerText()).includes('2 actions waiting to send'), 'the renewal is saved: 2 waiting');
const here = clean(await p.locator('.desk-waiting:visible').innerText());
console.log('waiting here:', here);
expect(here.includes('Check-in') && here.includes('Renewal · 1 month'), 'her page lists what is waiting for her');
await p.screenshot({ path: `${out}/offline-member.png` });

// ---- Ma Thiri's training session
await open('/owner/members/u_thiri');
const packs = () => p.locator('.pt-packs:visible');
const tick = async () => {
  await packs().locator('ion-button', { hasText: 'Session done' }).click(); await p.waitForTimeout(800);
  await p.locator('ion-alert button', { hasText: 'Session done' }).click(); await p.waitForTimeout(1500);
};
await tick();
console.log('packs:', clean(await packs().innerText()));
expect(clean(await packs().innerText()).includes('6 of 10 left') && clean(await packs().innerText()).includes('1 session waiting to send'),
  'the pack counts the waiting session: 6 of 10 left');
expect((await bannerText()).includes('3 actions waiting to send'), 'the banner counts 3 waiting');
const saved = await outbox();
expect(saved.length === 3 && saved.map((i) => i.action.kind).join() === 'checkIn,renew,ptSession', 'the phone keeps the 3 actions in order');
const still = await db();
expect(still.checkIns.length === before.checkIns.length && still.payments.length === before.payments.length, 'nothing is recorded yet');

// ---- the list of saved actions
await banner().locator('ion-button', { hasText: 'See' }).click(); await p.waitForTimeout(900);
const list = clean(await p.locator('ion-modal.show-modal .outbox-list').innerText());
console.log('list:', list);
expect(list.includes('Su Myat · Check-in') && list.includes('Ma Thiri · Training session'), 'the list says who and what');
await p.screenshot({ path: `${out}/offline-list.png` });
await p.locator('ion-modal.show-modal ion-toolbar ion-button', { hasText: 'Close' }).click(); await p.waitForTimeout(800);

// ---- back online: they send by themselves
await ctx.setOffline(false); await p.waitForTimeout(3500);
expect(await bodyHas(/3 saved actions sent/), 'toast: 3 saved actions sent');
expect((await outbox()).length === 0 && (await bannerText()) === '', 'the banner goes away');
const after = await db();
const visit = after.checkIns.find((c) => c.memberId === 'u_sumyat' && new Date(c.at).toDateString() === today);
expect(!!visit?.requestId, 'Su Myat\'s check-in is recorded, once, with its request id');
const renewed = after.users.find((u) => u.id === 'u_sumyat');
expect(after.payments.length === before.payments.length + 1 && renewed.membershipEnd > before.users.find((u) => u.id === 'u_sumyat').membershipEnd,
  'her renewal is recorded and the end date moves');
expect(after.ptPacks.find((k) => k.id === 'pt_thiri').used === 4, 'Ma Thiri\'s pack has 4 used');

// ---- a saved session the server refuses: the pack was used up meanwhile
await ctx.setOffline(true); await p.waitForTimeout(600);
await tick();
await p.evaluate(() => {
  const d = JSON.parse(localStorage.getItem('gymo-db-v1'));
  const k = d.ptPacks.find((x) => x.id === 'pt_thiri'); k.used = k.sessions;
  localStorage.setItem('gymo-db-v1', JSON.stringify(d));
});
await ctx.setOffline(false); await p.waitForTimeout(3500);
expect(await bodyHas(/1 could not be recorded/), 'toast: 1 could not be recorded');
console.log('banner:', await bannerText());
expect((await bannerText()).includes('1 not recorded'), 'the banner says 1 not recorded');
await banner().locator('ion-button', { hasText: 'See' }).click(); await p.waitForTimeout(900);
const reason = clean(await p.locator('ion-modal.show-modal .outbox-reason').innerText());
console.log('reason:', reason);
expect(reason.length > 0 && !/errors\./.test(reason), 'the list gives the reason in words');
await p.screenshot({ path: `${out}/offline-failed.png` });
await p.locator('ion-modal.show-modal .outbox-list ion-button').first().click(); await p.waitForTimeout(700);
await p.locator('ion-alert button', { hasText: 'Remove' }).click(); await p.waitForTimeout(1000);
expect(await bodyHas(/Everything is sent/) && (await outbox()).length === 0, 'the front desk removes it');

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
