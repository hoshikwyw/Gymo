// Branches: one branch until the gym is on the Multi-branch plan, then a second one. The branch chips
// on Home, Members and Reports, a home branch per member and staff member, a check-in QR per branch,
// staff opening on their own branch, and removing a branch without losing anyone.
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
p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket/.test(m.text()) && errors.push(m.text()));

async function login(phone, clear) {
  await p.goto(`${BASE}/welcome`); await p.waitForTimeout(1000);
  await p.evaluate((clear) => (clear ? localStorage.clear() : localStorage.removeItem('gymo-session')), clear);
  await p.reload(); await p.waitForTimeout(1000);
  await p.locator('form input[type=tel]').fill(phone); await p.locator('form input[type=password]').fill('gymo1234');
  await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(2500);
}
const go = async (path, wait = 1800) => { await p.goto(`${BASE}${path}`); await p.waitForTimeout(wait); };
const content = () => p.locator('ion-content:visible').last();
const chips = () => p.locator('.branch-picker:visible ion-chip');
const chip = (name) => p.locator('.branch-picker:visible ion-chip', { hasText: name });
const pressed = async () => clean(await p.locator('.branch-picker:visible ion-chip[aria-pressed=true]').innerText());
const statValue = async (label) => clean(await p.locator('.stats .stat', { hasText: label }).locator('.stat-value, strong').first().innerText());
const bodyHas = async (re) => re.test(await p.locator('body').innerText());

async function addBranch(name, address) {
  await p.locator('ion-content:visible ion-button', { hasText: 'Add branch' }).click(); await p.waitForTimeout(900);
  const m = p.locator('ion-modal.show-modal');
  await m.locator('ion-input').nth(0).locator('input').fill(name);
  await m.locator('ion-input').nth(1).locator('input').fill(address);
  await m.locator('ion-button', { hasText: 'Save' }).click(); await p.waitForTimeout(1800);
}

// ---- one branch: nothing about branches shows, and a second one needs the plan
await login('09 123 456 789', true);
await go('/owner/dashboard');
expect((await chips().count()) === 0, 'one branch: no branch chips on Home');
await go('/owner/more');
expect((await p.locator('ion-item', { hasText: 'Branches' }).count()) === 1, 'More has a Branches row');
await go('/owner/more/branches');
const one = clean(await content().innerText());
console.log('one branch:', one);
expect(one.includes('Power House Gym'), 'the gym starts with one branch, named after it');
expect(one.includes('Multi-branch plan'), 'a second branch asks for the Multi-branch plan');
expect((await p.locator('ion-content:visible ion-button', { hasText: 'Add branch' }).count()) === 0, 'no Add branch button on the Starter plan');

// ---- on the Multi-branch plan: add two branches
await p.evaluate(() => {
  const db = JSON.parse(localStorage.getItem('gymo-db-v1'));
  db.gyms[0].plan = 'multi';
  localStorage.setItem('gymo-db-v1', JSON.stringify(db));
});
await go('/owner/more/branches');
await addBranch('Sanchaung', 'No. 5, Baho Road');
expect(await bodyHas(/Branch added/), 'toast: Branch added');
await addBranch('Hlaing', 'Hlaing Township');
const three = clean(await p.locator('.branch-list').innerText());
console.log('branches:', three);
expect(three.includes('Sanchaung') && three.includes('Hlaing') && three.includes('Baho Road'), 'the new branches are listed with their address');
await p.screenshot({ path: `${out}/branches-list.png` });

// ---- remove Hlaing, moving everything to Sanchaung
await p.locator('.branch-list ion-item', { hasText: 'Hlaing' }).click(); await p.waitForTimeout(900);
await p.locator('ion-modal.show-modal ion-button', { hasText: 'Remove branch' }).click(); await p.waitForTimeout(800);
const alert = clean(await p.locator('ion-alert').innerText());
console.log('remove alert:', alert);
expect(alert.includes('Nothing is lost') && alert.includes('Sanchaung'), 'removing asks where everything moves to');
await p.locator('ion-alert .alert-radio-button', { hasText: 'Sanchaung' }).click();
await p.locator('ion-alert button', { hasText: 'Remove branch' }).click(); await p.waitForTimeout(1800);
expect(await bodyHas(/Branch removed\. Moved to Sanchaung/), 'toast: Branch removed. Moved to Sanchaung');
expect(!clean(await p.locator('.branch-list').innerText()).includes('Hlaing'), 'Hlaing is gone');

// ---- Home: All branches, then one branch
await go('/owner/dashboard');
const names = clean((await chips().allInnerTexts()).join(' | '));
console.log('home chips:', names);
expect(names === 'All branches | Power House Gym | Sanchaung', 'Home shows All branches and each branch');
expect(await pressed() === 'All branches', 'the owner starts on All branches');
const allActive = Number(await statValue('Active members'));
await chip('Sanchaung').click(); await p.waitForTimeout(800);
const sanActive = Number(await statValue('Active members'));
console.log('active all/sanchaung:', allActive, sanActive);
expect(allActive > 0 && sanActive === 0, 'Sanchaung has no members yet, all branches do');
await p.screenshot({ path: `${out}/branches-home.png` });

// ---- Members: the branch in view, but search finds everyone
await go('/owner/members');
expect(await pressed() === 'Sanchaung', 'the choice carries over to Members');
expect(await bodyHas(/No members/i), 'no members at Sanchaung yet');
await p.locator('ion-searchbar input').fill('Thiri'); await p.waitForTimeout(800);
expect((await p.locator('ion-content:visible ion-item', { hasText: 'Ma Thiri' }).count()) === 1, 'search finds a member of another branch');
await p.locator('ion-searchbar input').fill(''); await p.waitForTimeout(500);

// ---- a member's home branch
await go('/owner/members/u_thiri', 2500);
await p.locator('ion-select', { hasText: 'Home branch' }).click(); await p.waitForTimeout(900);
await p.locator('ion-action-sheet button', { hasText: 'Sanchaung' }).click(); await p.waitForTimeout(1500);
expect(await bodyHas(/Saved/), 'toast: Saved after moving Ma Thiri');
await go('/owner/members');
const sanList = clean(await content().innerText());
expect(sanList.includes('Ma Thiri'), 'Ma Thiri is now in Sanchaung');
await chip('All branches').click(); await p.waitForTimeout(600);
expect(clean(await content().innerText()).includes('Sanchaung'), 'All branches shows each member\'s branch');

// ---- the check-in QR: one per branch
await go('/owner/more/checkin-qr', 2500);
expect((await p.locator('.branch-picker:visible ion-chip', { hasText: 'All branches' }).count()) === 0, 'the QR has no All branches chip');
const codeOf = async (name) => {
  await chip(name).click(); await p.waitForTimeout(1500);
  return clean(await p.locator('.join-code:visible').innerText());
};
const first = await codeOf('Power House Gym');
const second = await codeOf('Sanchaung');
console.log('codes:', first, second);
expect(first && second && first !== second, 'each branch has its own check-in code');
expect(clean(await p.locator('.checkin-poster-branch').innerText()) === 'Sanchaung', 'the poster names the branch');
await p.screenshot({ path: `${out}/branches-qr.png` });

// ---- staff: their branch, set by the owner
await go('/owner/more', 2000);
await p.locator('.staff-list ion-item', { hasText: 'Ma Hnin' }).locator('.link-button').click(); await p.waitForTimeout(900);
await p.locator('ion-action-sheet button', { hasText: 'Sanchaung' }).click(); await p.waitForTimeout(1500);
expect(clean(await p.locator('.staff-list ion-item', { hasText: 'Ma Hnin' }).innerText()).includes('Home branch: Sanchaung'), 'Ma Hnin works at Sanchaung');

// ---- Reports per branch
await go('/owner/dashboard/report', 2500);
expect((await chips().count()) === 3, 'Reports has the branch chips');

await login('09 450 888 999', false);
await go('/owner/dashboard');
expect(await pressed() === 'Sanchaung', 'staff open on their own branch');
expect(Number(await statValue('Active members')) >= 1, 'staff see Sanchaung\'s members (Ma Thiri)');
await p.screenshot({ path: `${out}/branches-staff.png` });

console.log('errors:', errors);
await browser.close();
if (errors.length || failures.length) process.exit(1);
