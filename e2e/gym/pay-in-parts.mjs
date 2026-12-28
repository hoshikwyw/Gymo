// Paying in parts: Home shows who owes and how much; the front desk takes a payment toward it on the
// member's page (not more than is owed), also offline; renews a member with part paid now and the rest
// owed, and has a payment reminder ready; the member sees what they owe on Me; the owner turns it off
// in More and sees what is owed in the report.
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
p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket|Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(m.text()) && errors.push(m.text()));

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
const card = () => p.locator('.owed-card:visible');
const paidToward = async (id) => (await db()).payments.filter((x) => x.paysOff === id).reduce((s, x) => s + x.amount, 0);

// ---- Home and the Money owed page
await login('09 450 888 999', true);
await go('/owner/dashboard', 2200);
const link = p.locator('ion-item', { hasText: 'Money owed' });
expect(clean(await link.innerText()).includes('1 member owes · 15,000 Ks'), 'Home: 1 member owes 15,000 Ks');
await link.click(); await p.waitForTimeout(1800);
expect(clean(await p.locator('.owed-top:visible').innerText()).includes('15,000 Ks'), 'the page shows 15,000 Ks owed in all');
const thura = p.locator('.owed-row:visible', { hasText: 'Thura' });
expect(clean(await thura.innerText()).includes('Owes 15,000 Ks'), 'Thura owes 15,000 Ks');

// ---- a payment toward it on his page
await thura.locator('ion-label').click(); await p.waitForTimeout(1800);
expect(clean(await card().innerText()).includes('15,000 Ks'), 'his page shows what he owes');
await card().locator('ion-button', { hasText: 'Take payment' }).click(); await p.waitForTimeout(900);
const amount = modal().locator('ion-input input').first();
expect(await amount.inputValue() === '15000', 'the amount starts at what is owed');
await amount.fill('20000'); await p.waitForTimeout(300);
const take = modal().locator('.pay-owed-form > ion-button');
expect(await take.evaluate((b) => b.disabled), 'more than is owed cannot be taken');
await amount.fill('5000'); await p.waitForTimeout(300);
await take.click(); await p.waitForTimeout(1500);
expect(await bodyHas(/5,000 Ks paid · 10,000 Ks still owed/) && await paidToward('p5') === 10000 /* with 5,000 paid before */, 'the desk takes 5,000 Ks: 10,000 Ks still owed');
expect(clean(await card().innerText()).includes('10,000 Ks'), 'the card shows 10,000 Ks');
expect(await bodyHas(/Toward what was owed/), 'the payment row says what it was for');

// ---- offline: the rest, sent later
await ctx.setOffline(true); await p.waitForTimeout(800);
await card().locator('ion-button', { hasText: 'Take payment' }).click(); await p.waitForTimeout(900);
await modal().locator('.pay-owed-form > ion-button').click(); await p.waitForTimeout(1200);
const box = await p.evaluate(() => JSON.parse(localStorage.getItem('gymo-outbox')).state.items);
expect(box.length === 1 && box[0].action.kind === 'payOwed' && box[0].action.amount === 10000, 'offline, the payment is saved on the phone');
expect(await card().count() === 0, 'with it saved, nothing more shows as owed');
await ctx.setOffline(false); await p.waitForTimeout(3500);
// 20,000 Ks were owed: 5,000 paid before (demo data), 5,000 and 10,000 now.
expect(await paidToward('p5') === 20000 && await card().count() === 0, 'back online, it is sent: Thura owes nothing');

// ---- renewing Ma Thiri with part paid now
await go('/owner/members/u_thiri', 2200);
await p.locator('ion-button:visible', { hasText: 'Renew' }).first().click(); await p.waitForTimeout(1000);
const price = Number(await modal().locator('input[type=number]').first().inputValue());
await modal().locator('ion-chip', { hasText: 'Pays the rest later' }).click(); await p.waitForTimeout(400);
await modal().locator('.owe-paid-now input').fill('20000'); await p.waitForTimeout(400);
const owe = price - 20000;
expect(clean(await modal().locator('.owe-left').innerText()).includes(`Still owes ${owe.toLocaleString('en-US')} Ks`), `it says what is still owed (${owe})`);
await modal().locator('ion-toolbar ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
const paid = (await db()).payments.filter((x) => x.memberId === 'u_thiri' && x.months).sort((a, b) => b.paidAt.localeCompare(a.paidAt))[0];
expect(await bodyHas(/renewed until/) && paid.amount === 20000 && paid.owed === owe, 'she is renewed with 20,000 Ks paid and the rest owed');
expect(clean(await card().innerText()).includes(`${owe.toLocaleString('en-US')} Ks`), 'her page shows what she owes');
expect(await bodyHas(new RegExp(`${owe.toLocaleString('en-US')} Ks left to pay later`)), 'the payment row says what was left to pay later');
await p.screenshot({ path: `${process.env.E2E_OUT ?? 'e2e/.out'}/pay-in-parts-member.png` });

// ---- a payment reminder, ready to send
await card().locator('ion-button', { hasText: 'Send payment reminder' }).click(); await p.waitForTimeout(900);
const msg = await modal().locator('ion-textarea textarea').inputValue();
expect(msg.includes('Ma Thiri') && msg.includes(`${owe.toLocaleString('en-US')} ကျပ်`), 'the reminder greets her and says what she owes');
await modal().locator('ion-toolbar ion-button', { hasText: 'Cancel' }).click(); await p.waitForTimeout(800);

// ---- the member
await login('09 250 111 222', false);
await go('/member/me', 2200);
expect(clean(await p.locator('.owed-note:visible').innerText()).includes(`You still owe ${owe.toLocaleString('en-US')} Ks`), 'Ma Thiri sees what she owes on Me');

// ---- the owner
await login('09 123 456 789', false);
await go('/owner/dashboard/report', 2500);
const report = clean(await p.locator('.owed-report').innerText().catch(() => ''));
console.log('report:', report);
expect(report.includes(`${owe.toLocaleString('en-US')} Ks`) && report.includes('1 member owes'), 'the report shows what is owed now');
await go('/owner/more', 2000);
const toggle = p.locator('.owed-setting ion-toggle');
await toggle.scrollIntoViewIfNeeded();
await toggle.click(); await p.waitForTimeout(1300);
expect(await bodyHas(/Paying in parts is off/) && (await db()).gyms[0].allowOwing === false, 'the owner turns paying in parts off');
await go('/owner/members/u_htet', 2200);
await p.locator('ion-button:visible', { hasText: 'Renew' }).first().click(); await p.waitForTimeout(1000);
expect(await modal().locator('ion-chip', { hasText: 'Pays the rest later' }).count() === 0, 'with it off, the renew form has no part payment');

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
