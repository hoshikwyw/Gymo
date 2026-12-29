// Leads and enquiries: the front desk sees who to call today on Home and the Enquiries page with this
// month's numbers, adds someone who asked (a name is needed; a member's phone is refused), marks one
// called with the next day, adds one as a member (the form is filled in and the lead becomes joined),
// opens a "not interested" one again, marks one not interested and deletes one written by mistake.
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
const lead = async (name) => (await db()).leads.find((l) => l.name === name);
const bodyHas = async (re) => re.test(await p.locator('body').innerText());
const day = (n) => p.evaluate((n) => {
  const d = new Date(Date.now() + n * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}, n);
const openLead = async (name) => { await page().locator('[data-testid=lead-row]', { hasText: name }).click(); await p.waitForTimeout(1200); };
const addLead = async (name, phone, source) => {
  await page().locator('[data-testid=lead-add]').click(); await p.waitForTimeout(1000);
  await modal().locator('[data-testid=lead-name] input').fill(name);
  await modal().locator('[data-testid=lead-phone] input').fill(phone);
  if (source) await modal().locator('ion-chip', { hasText: source }).click();
};

// ---- The front desk sees who to call today
await login('09 450 888 999', true);
await go('/owner/dashboard', 2200);
expect(clean(await page().locator('ion-item', { hasText: 'Enquiries' }).innerText()).includes('2 to call today'), 'Home: Enquiries, 2 to call today');
await go('/owner/dashboard/leads', 2000);
expect(clean(await page().locator('[data-testid=lead-month]').innerText()).includes('5 asked · 1 joined (20%)'), 'this month: 5 asked, 1 joined (20%)');
const text = clean(await page().innerText());
expect(text.indexOf('Call today') < text.indexOf('Ma Ei Phyu') && text.indexOf('Ko Min Khant') < text.indexOf('Waiting')
  && text.indexOf('Waiting') < text.indexOf('Zaw Lin') && text.indexOf('Joined or not interested') < text.indexOf('Hla Hla'),
  'Call today, Waiting, then Joined or not interested');
expect(text.includes('Call since') && text.includes('Call today'), 'a late follow-up says since when');

// ---- Adding someone who asked
await addLead('', '09 777 900 111');
await modal().locator('[data-testid=lead-save]').click(); await p.waitForTimeout(800);
expect(await modal().locator('[data-testid=lead-name]').count() === 1 && (await db()).leads.length === 5, 'no name: it is not saved');
await modal().locator('[data-testid=lead-name] input').fill('Ko Aung');
await modal().locator('ion-chip', { hasText: 'Facebook' }).click();
await modal().locator('ion-chip', { hasText: 'In 3 days' }).click();
await modal().locator('ion-input', { hasText: 'Note' }).locator('input').fill('Saw the New Year post');
await modal().locator('[data-testid=lead-save]').click(); await p.waitForTimeout(1600);
const aung = await lead('Ko Aung');
expect(await bodyHas(/Enquiry saved/) && aung?.source === 'facebook' && aung.followUp === await day(3) && aung.status === 'new' && aung.branchId,
  'saved: from Facebook, call in 3 days, at the desk\'s branch');
expect(clean(await page().locator('[data-testid=lead-month]').innerText()).includes('6 asked'), 'this month: 6 asked');

await addLead('Thiri again', '09250111222');
await modal().locator('[data-testid=lead-save]').click(); await p.waitForTimeout(1600);
expect(await bodyHas(/already a member/) && !(await lead('Thiri again')), 'a member\'s phone is refused');
await modal().locator('ion-button', { hasText: 'Cancel' }).click(); await p.waitForTimeout(800);

// ---- Ko Min is called: next call in a week
await openLead('Ko Min Khant');
await modal().locator('[data-testid=lead-called]').click(); await p.waitForTimeout(400);
await modal().locator('ion-chip', { hasText: 'In a week' }).click(); await p.waitForTimeout(1600);
const min = await lead('Ko Min Khant');
expect(await bodyHas(/Marked called/) && min.status === 'contacted' && min.followUp === await day(7) && min.contactedAt, 'Ko Min: called, next call in a week');
await modal().locator('ion-button', { hasText: 'Close' }).click(); await p.waitForTimeout(800);

// ---- Ma Ei Phyu joins: the member form is filled in
await openLead('Ma Ei Phyu');
await modal().locator('[data-testid=lead-add-member]').click(); await p.waitForTimeout(1500);
const filled = await modal().locator('ion-input input').evaluateAll((els) => els.map((e) => e.value));
expect(filled.includes('Ma Ei Phyu') && filled.includes('09 777 300 400'), 'Add as member: name and phone are filled in');
await modal().locator('ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(2500);
const ei = await lead('Ma Ei Phyu');
const member = (await db()).users.find((u) => u.name === 'Ma Ei Phyu');
expect(member && ei.status === 'joined' && ei.memberId === member.id && !ei.followUp, 'she is a member and the enquiry is joined');
expect(p.url().includes(`/owner/members/${member?.id}`), 'and her member page opens to take the first payment');

// ---- Hla Hla again, Zaw Lin not interested, Ko Aung deleted
await go('/owner/dashboard/leads', 2000);
expect(clean(await page().locator('[data-testid=lead-month]').innerText()).includes('2 joined'), 'this month: 2 joined');
await openLead('Hla Hla');
await modal().locator('ion-button', { hasText: 'Open again' }).click(); await p.waitForTimeout(1600);
expect((await lead('Hla Hla')).status === 'new' && (await lead('Hla Hla')).followUp === await day(1), 'Hla Hla is open again, call tomorrow');
await modal().locator('ion-button', { hasText: 'Close' }).click(); await p.waitForTimeout(800);
await openLead('Zaw Lin');
await modal().locator('[data-testid=lead-lost]').click(); await p.waitForTimeout(1600);
expect((await lead('Zaw Lin')).status === 'lost' && !(await lead('Zaw Lin')).followUp, 'Zaw Lin: not interested, no more calls');
await modal().locator('ion-button', { hasText: 'Close' }).click(); await p.waitForTimeout(800);
await openLead('Ko Aung');
await modal().locator('[data-testid=lead-remove]').click(); await p.waitForTimeout(800);
await p.locator('ion-alert button', { hasText: 'Delete' }).click(); await p.waitForTimeout(1600);
expect(await bodyHas(/Enquiry deleted/) && !(await lead('Ko Aung')), 'Ko Aung is deleted');

await go('/owner/dashboard', 2200);
expect(clean(await page().locator('ion-item', { hasText: 'Enquiries' }).innerText()).includes('People who asked about the gym'),
  'Home: nobody left to call today');

// ---- The owner sees the same enquiries
await login('09 123 456 789', false);
await go('/owner/dashboard/leads', 2000);
expect(await page().locator('[data-testid=lead-row]').count() === 5, 'the owner sees the 5 enquiries');

expect(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
await browser.close();
if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
console.log('\nall passed');
