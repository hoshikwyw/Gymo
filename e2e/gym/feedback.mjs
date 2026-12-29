// Member feedback: a member opens Feedback from Me, sees the owner's answer to earlier praise, and sends a
// complaint with stars and without their name. The owner sees the average and what is not answered on
// Home and the Feedback page (the complaint with no name) and replies; the member is told and sees the
// answer. The front desk has no Feedback row.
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
const bodyHas = async (re) => re.test(await p.locator('body').innerText());
const COMPLAINT = 'The music is far too loud in the evening.';

// ---- A member sends feedback from Me
await login('09 250 111 222', true);
await go('/member/me', 2000);
await page().locator('[data-testid=feedback-link]').click(); await p.waitForTimeout(1800);
expect(p.url().endsWith('/member/me/feedback'), 'Me opens Feedback');
const before = clean(await page().innerText());
expect(before.includes('The new mats are great') && before.includes('Thank you, Ma Thiri!'), 'earlier praise shows with the owner\'s answer');
expect(await page().locator('[data-testid=feedback-send]').evaluate((e) => e.disabled), 'Send waits for stars or words');
await page().locator('ion-chip', { hasText: 'Complaint' }).click();
await page().locator('[data-testid=star-3]').click();
expect(await page().locator('[data-testid=star-3]').getAttribute('aria-checked') === 'true', '3 stars chosen');
await page().locator('[data-testid=feedback-text] textarea').fill(COMPLAINT);
await page().locator('[data-testid=feedback-anonymous]').click(); await p.waitForTimeout(300);
await page().locator('[data-testid=feedback-send]').click(); await p.waitForTimeout(1800);
const sent = (await db()).feedback.find((f) => f.text === COMPLAINT);
expect(await bodyHas(/The owner will read it/) && sent?.kind === 'complaint' && sent.rating === 3 && sent.anonymous && sent.memberId === 'u_thiri',
  'sent: a 3-star complaint without the name');
const card = clean(await page().locator('[data-testid=feedback-card]', { hasText: COMPLAINT }).innerText());
expect(card.includes('Sent without your name') && card.includes('Not answered yet'), 'it shows under What you sent, not answered yet');

// ---- The owner reads and replies
await login('09 123 456 789', false);
await go('/owner/dashboard', 2400);
expect(clean(await page().locator('ion-item', { hasText: 'Feedback' }).innerText()).includes('★ 3.5 · 3 not answered'), 'Home: ★ 3.5, 3 not answered');
await go('/owner/dashboard/feedback', 2200);
expect(clean(await page().locator('[data-testid=feedback-summary]').innerText()).includes('3.5') && await bodyHas(/Not answered \(3\)/),
  'the page: average 3.5 and 3 not answered');
const mine = page().locator('[data-testid=feedback-card]', { hasText: COMPLAINT });
expect(clean(await mine.innerText()).includes('A member (no name)') && !clean(await mine.innerText()).includes('Thiri'), 'the complaint comes without a name');
expect((await db()).notifications.some((n) => n.profileId === 'u_owner' && n.kind === 'feedbackNew' && n.data.name === ''), 'the owner was told, without the name');
await mine.locator('[data-testid=feedback-reply]').click(); await p.waitForTimeout(800);
await p.locator('ion-alert textarea').fill('Sorry! We will turn it down after 6 pm.');
await p.locator('ion-alert button', { hasText: 'Save' }).click(); await p.waitForTimeout(1800);
expect(await bodyHas(/Reply sent/) && (await db()).feedback.find((f) => f.text === COMPLAINT).reply === 'Sorry! We will turn it down after 6 pm.', 'the owner replies');
expect(await bodyHas(/Not answered \(2\)/), '2 left to answer');

// ---- The member is told and sees the answer
await login('09 250 111 222', false);
expect((await db()).notifications.some((n) => n.profileId === 'u_thiri' && n.kind === 'feedbackReply'), 'the member is told');
await go('/member/me/feedback', 2000);
expect(clean(await page().locator('[data-testid=feedback-card]', { hasText: COMPLAINT }).innerText()).includes('We will turn it down after 6 pm'), 'and reads the answer');

// ---- The front desk has no Feedback row
await login('09 450 888 999', false);
await go('/owner/dashboard', 2400);
expect(await page().locator('ion-item', { hasText: 'Feedback' }).count() === 0, 'the front desk does not see feedback');

expect(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
await browser.close();
if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
console.log('\nall passed');
