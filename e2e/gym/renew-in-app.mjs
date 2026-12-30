// Renewing in the app: the owner sets the gym's wallet accounts; a member whose membership ended pays
// by wallet and sends the screenshot and number; the front desk checks and confirms it, and the
// membership runs again. Another request is turned down with a reason, and one is taken back.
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
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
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
const modal = () => p.locator('ion-modal.show-modal');

/** Opens the renewal form and sends months, wallet, a screenshot and a number. */
async function sendRenewal(months, wallet, number) {
  await p.locator('.renew-app:visible ion-button', { hasText: /Renew in the app|Send again/ }).first().click(); await p.waitForTimeout(1000);
  await modal().locator('ion-chip', { hasText: months }).click();
  await modal().locator('ion-item', { hasText: wallet }).locator('ion-radio').click();
  const png = await p.screenshot({ type: 'png' });
  await modal().locator('input[type=file]').setInputFiles({ name: 'receipt.png', mimeType: 'image/png', buffer: png }); await p.waitForTimeout(2500);
  await modal().locator('ion-input:not([data-testid=renew-code]) input').fill(number);
  await modal().locator('ion-button', { hasText: 'Send' }).click(); await p.waitForTimeout(1800);
}

// ---- the owner's wallet accounts
await login('09 123 456 789', true);
await go('/owner/more', 2000);
const card = () => p.locator('.gym-pay-to');
expect(clean(await card().innerText()).includes('KBZPay'), 'More shows where members pay');
await card().locator('ion-button').click(); await p.waitForTimeout(900);
const aya = modal().locator('fieldset', { hasText: 'AYA Pay' });
await aya.locator('ion-input input').nth(0).fill('Power House Gym');
await modal().locator('ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1000);
expect(await bodyHas(/Fill in both the name and the number/), 'a half-filled wallet is refused');
await aya.locator('ion-input input').nth(1).fill('09 765 432 100');
await modal().locator('ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Wallet accounts saved/), 'toast: Wallet accounts saved');
expect(clean(await card().innerText()).includes('09 765 432 100'), 'the AYA Pay account is listed');

// ---- a member whose membership ended renews in the app
await login('09 790 555 666', false);
await go('/member/today', 2500);
expect((await p.locator('.renew-app:visible').count()) === 1, 'Today offers renewing in the app when the membership ended');
await p.locator('.renew-app:visible ion-button', { hasText: 'Renew in the app' }).click(); await p.waitForTimeout(1000);
const form = clean(await modal().locator('ion-content').innerText());
console.log('form:', form);
expect(form.includes('AYA Pay') && form.includes('09 765 432 100'), 'the form lists the gym\'s wallets');
await modal().locator('ion-button', { hasText: 'Cancel' }).first().click(); await p.waitForTimeout(800);
await sendRenewal('3 months', 'WavePay', 'WP 1234 5678 90');
expect(await bodyHas(/Sent\. The front desk will confirm it/), 'toast: Sent');
const waiting = clean(await p.locator('.renew-app:visible').innerText());
console.log('waiting:', waiting);
expect(waiting.includes('Waiting for the front desk') && waiting.includes('3 months') && waiting.includes('WavePay'), 'the member sees it waiting');
await p.screenshot({ path: `${out}/renew-member-waiting.png` });

// ---- the front desk confirms
await login('09 450 888 999', false);
await go('/owner/dashboard', 2500);
const list = clean(await p.locator('.renewal-list').innerText());
console.log('desk list:', list);
expect(list.includes('Aung Paing') && list.includes('3 months') && list.includes('WavePay'), 'Home lists the renewal to confirm');
await p.locator('.renewal-list ion-item', { hasText: 'Aung Paing' }).click(); await p.waitForTimeout(1500);
const review = clean(await modal().locator('ion-content').innerText());
console.log('review:', review);
expect(review.includes('WP1234567890') && review.includes('Find this payment in your WavePay app'), 'the review shows the number and what to check');
expect((await modal().locator('.proof-view img').count()) === 1, 'and the screenshot');
await p.screenshot({ path: `${out}/renew-desk-review.png` });
await modal().locator('ion-button', { hasText: 'Confirm and renew' }).click(); await p.waitForTimeout(1800);
expect(await bodyHas(/Aung Paing renewed until/), 'toast: renewed until …');
expect((await p.locator('.renewal-list').count()) === 0, 'nothing is left to confirm');

await login('09 790 555 666', false);
await go('/member/me', 2500);
const me = clean(await p.locator('ion-content:visible').last().innerText());
expect(/days left|months left|left/i.test(me) && !me.includes('Waiting for the front desk'), 'the membership runs again');
expect(me.includes('WavePay'), 'the payment is in the member\'s payments');

// ---- turned down, then taken back
await login('09 420 333 444', false);
await go('/member/me', 2500);
await sendRenewal('1 month', 'KBZPay', '8888 7777 66');
await login('09 450 888 999', false);
await go('/owner/dashboard', 2500);
await p.locator('.renewal-list ion-item', { hasText: 'Ko Htet' }).click(); await p.waitForTimeout(1200);
await modal().locator('ion-button', { hasText: 'Turn down' }).click(); await p.waitForTimeout(800);
await p.locator('ion-alert textarea').fill('No such payment in KBZPay');
await p.locator('ion-alert button', { hasText: 'Turn down' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Renewal turned down/), 'toast: Renewal turned down');

await login('09 420 333 444', false);
await go('/member/me', 2500);
const told = clean(await p.locator('.renew-app:visible').innerText());
console.log('rejected:', told);
expect(told.includes('No such payment in KBZPay') && told.includes('Send again'), 'the member sees why, and can send again');
await sendRenewal('1 month', 'KBZPay', '8888 7777 55');
await p.locator('.renew-app:visible ion-button', { hasText: 'Take it back' }).click(); await p.waitForTimeout(700);
await p.locator('ion-alert button', { hasText: 'Take it back' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Renewal taken back/), 'toast: Renewal taken back');
expect((await p.locator('.renew-app:visible ion-button', { hasText: 'Renew in the app' }).count()) === 1, 'the button is back');

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
