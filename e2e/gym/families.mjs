// Family memberships: the front desk sees a member's family on their page, renews it together (one payment
// by the payer at the family price, everyone ends on the same day), adds a member and changes who pays,
// makes a new family (a member already in one cannot join) and the member sees it on Me; the owner changes
// the family prices in More, sees family renewals in the report and breaks a family up.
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
const card = () => p.locator('.family-card:visible');
const user = (d, id) => d.users.find((u) => u.id === id);
const fmt = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

// ---- the family on the member's page
await login('09 450 888 999', true);
await go('/owner/members/u_naylin', 2200);
await card().scrollIntoViewIfNeeded();
const text = clean(await card().innerText());
expect(text.includes("Nay Lin's family") && text.includes('Nay Lin Pays') && text.includes('Thura'), 'Nay Lin\'s page shows his family: he pays, with Thura');

// ---- renew together
let d = await db();
const latest = Math.max(Date.now(), ...['u_naylin', 'u_thura'].map((id) => new Date(user(d, id).membershipEnd ?? 0).getTime()));
const expected = new Date(latest); expected.setMonth(expected.getMonth() + 3);
await card().locator('[data-testid=family-renew]').click(); await p.waitForTimeout(1200);
expect(clean(await modal().innerText()).includes('Renew 2 people') && clean(await modal().innerText()).includes('1 month · 90,000 Ks'),
  'the window offers the family price for 2 people');
await modal().locator('ion-chip', { hasText: '3 months · 250,000 Ks' }).click(); await p.waitForTimeout(400);
expect(clean(await modal().locator('[data-testid=family-ends]').innerText()) === `Everyone ends on ${fmt(expected.toISOString())}`,
  'it says when everyone will end (3 months after the later end)');
expect(clean(await modal().locator('[data-testid=family-gain]').innerText()).includes('so Thura will get extra days'),
  'it warns that Thura gets extra days to line up');
await modal().locator('[data-testid=family-renew-save]').click(); await p.waitForTimeout(1800);
d = await db();
const pay = d.payments.find((x) => x.familyId === 'fa1');
expect(await bodyHas(/2 memberships renewed until/) && pay?.memberId === 'u_naylin' && pay.amount === 250000 && pay.months === 3 && pay.familySize === 2,
  'one payment of 250,000 Ks by Nay Lin, for 2 people, 3 months');
expect(user(d, 'u_naylin').membershipEnd === user(d, 'u_thura').membershipEnd, 'both end on the same day');
expect(d.payments.filter((x) => x.requestId && x.requestId === pay.requestId).length === 1, 'it is recorded once');
expect(await bodyHas(/Family of 2/), 'his payments show "Family of 2"');

// ---- add a member and change who pays
await card().locator('ion-button', { hasText: 'Change family' }).click(); await p.waitForTimeout(1200);
await modal().locator('[data-testid=family-search] input').fill('Ei'); await p.waitForTimeout(700);
await modal().locator('ion-item', { hasText: 'Ei Mon' }).click(); await p.waitForTimeout(500);
await modal().locator('ion-item', { hasText: 'Ei Mon' }).locator('ion-chip', { hasText: 'Pays' }).click(); await p.waitForTimeout(300);
await modal().locator('[data-testid=family-save]').click(); await p.waitForTimeout(1500);
d = await db();
expect(await bodyHas(/Family saved/) && d.users.filter((u) => u.familyId === 'fa1').length === 3 && d.families[0].payerId === 'u_eimon',
  'the desk adds Ei Mon and makes her the payer');

// ---- a new family
await go('/owner/members/u_paing', 2200);
await p.locator('[data-testid=family-make]:visible').scrollIntoViewIfNeeded();
await p.locator('[data-testid=family-make]:visible').click(); await p.waitForTimeout(1200);
expect(await modal().locator('[data-testid=family-name] input').inputValue() === "Aung Paing's family", 'the name starts as "Aung Paing\'s family"');
await modal().locator('[data-testid=family-search] input').fill('Thura'); await p.waitForTimeout(700);
expect(clean(await modal().locator('ion-item', { hasText: 'Thura' }).innerText()).includes('Already in another family'),
  'Thura is already in another family');
await modal().locator('[data-testid=family-search] input').fill('Ko Htet'); await p.waitForTimeout(700);
await modal().locator('ion-item', { hasText: 'Ko Htet' }).click(); await p.waitForTimeout(500);
await modal().locator('[data-testid=family-save]').click(); await p.waitForTimeout(1500);
d = await db();
const paing = user(d, 'u_paing').familyId;
expect(await bodyHas(/Family made/) && !!paing && user(d, 'u_htet').familyId === paing, 'the desk makes Aung Paing\'s family with Ko Htet');

// ---- the member
await login('09 420 333 444', false);
await go('/member/me', 2200);
const mine = clean(await p.locator('.my-family:visible').innerText());
expect(mine.includes("Aung Paing's family") && mine.includes('Ko Htet (you)') && mine.includes('Aung Paing Pays'), 'Ko Htet sees his family on Me');

// ---- the owner
await login('09 123 456 789', false);
await go('/owner/more', 2000);
const prices = p.locator('.family-pricing:visible ion-item');
await prices.scrollIntoViewIfNeeded();
expect(clean(await prices.innerText()).includes('2 people, 1 month 90,000 Ks'), 'More shows the family prices');
await prices.click(); await p.waitForTimeout(1200);
await modal().locator('.family-price-row').first().locator('ion-input').nth(1).locator('input').fill('95000');
await modal().locator('ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Family prices saved/) && (await db()).gyms[0].familyPricing[0].price === 95000, 'the owner changes the price for 2 people to 95,000 Ks');
await go('/owner/dashboard/report', 2500);
expect(await bodyHas(/1 family renewal/) && await bodyHas(/2 people renewed this way/), 'the report shows 1 family renewal for 2 people');
await go('/owner/members/u_paing', 2200);
await card().scrollIntoViewIfNeeded();
await card().locator('ion-button', { hasText: 'Change family' }).click(); await p.waitForTimeout(1200);
await modal().locator('ion-button', { hasText: 'Break up the family' }).click(); await p.waitForTimeout(800);
await p.locator('ion-alert button', { hasText: 'Break up' }).click(); await p.waitForTimeout(1500);
d = await db();
expect(await bodyHas(/Family broken up/) && !user(d, 'u_paing').familyId && !user(d, 'u_htet').familyId, 'the owner breaks Aung Paing\'s family up');

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
