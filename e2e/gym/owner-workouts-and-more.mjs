// Owner workouts (exercises, plans) and More (join code, gym details and prices, announcements).
import { chromium } from 'playwright-core';

const out = process.env.E2E_OUT ?? 'e2e/.out';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
const shot = (name) => page.screenshot({ path: `${out}/p3-${name}.png` });
const wait = (ms = 900) => page.waitForTimeout(ms);
// A screen's name is the large heading at the top of the shown page (the bar title stays empty until you scroll).
const title = () => page.evaluate(() => {
  const shown = [...document.querySelectorAll('.ion-page:not(.ion-page-hidden)')].pop();
  // Forms such as the plan editor have no large heading, only the bar title.
  return (shown?.querySelector('h1')?.innerText || shown?.querySelector('ion-title')?.innerText || '').trim();
});
const toastText = () => page.evaluate(() => [...new Set(document.body.innerText.match(/(Exercise saved|Exercise deleted|Plan saved|Plan deleted|Announcement posted|Announcement deleted|Code copied|Gym info saved|Please fill in all fields\.|This exercise is used in a plan[^\n]*)/g) ?? [])]);
const vis = (sel, opts) => page.locator(`${sel}:visible`, opts);
const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('gymo-db-v1')));

await page.goto(`${BASE}/`);
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem('gymo-session', JSON.stringify({ state: { userId: 'u_owner', gymId: 'gym_powerhouse', role: 'owner', lang: 'en' }, version: 0 }));
});
await page.goto(`${BASE}/owner/workouts`);
await wait(1500);
console.log('workouts:', page.url(), await title(), 'exercise rows:', await vis('ion-list ion-item').count());
await shot('1-exercises');

// Filter by muscle chip and search
await vis('ion-chip', { hasText: 'Legs' }).click();
await wait(300);
console.log('legs rows:', await vis('ion-list ion-item').count());
await vis('ion-chip', { hasText: 'All' }).click();
await vis('ion-searchbar input').fill('ချိတ်');
await wait(400);
console.log('burmese search rows:', await vis('ion-list ion-item').count());
await vis('ion-searchbar input').fill('');
await wait(300);

// Add exercise
await vis('ion-fab-button').click();
await wait(700);
await page.locator('ion-modal ion-input input').nth(0).fill('Leg Press');
await page.locator('ion-modal ion-input input').nth(1).fill('ခြေထောက် တွန်းစက်');
await page.locator('ion-modal ion-input input').nth(2).fill('https://youtube.com/watch?v=test');
await page.locator('ion-modal ion-select').click();
await wait(600);
await page.locator('ion-action-sheet button', { hasText: 'Legs' }).click();
await wait(600);
await page.locator('ion-modal ion-button', { hasText: 'Save' }).click();
await wait(1300);
console.log('after add exercise:', await toastText(), 'rows:', await vis('ion-list ion-item').count());
const lp = (await db()).exercises.find((e) => e.name === 'Leg Press');
console.log('saved exercise:', JSON.stringify(lp));

// Try deleting an exercise used in a plan -> error toast
await vis('ion-item', { hasText: 'Bench Press' }).click();
await wait(700);
await page.locator('ion-modal ion-button', { hasText: 'Delete exercise' }).click();
await wait(500);
await page.locator('ion-alert button', { hasText: 'Delete' }).click();
await wait(1200);
console.log('delete in-use exercise:', await toastText());
await page.locator('ion-modal ion-button', { hasText: 'Cancel' }).click();
await wait(700);

// Plans tab -> new plan
await vis('ion-segment-button', { hasText: 'Plans' }).click();
await wait(500);
console.log('plans rows:', await vis('ion-list ion-item').count(), (await vis('ion-list').first().innerText()).replace(/\s+/g, ' '));
await vis('ion-fab-button').click();
await wait(1000);
console.log('new plan:', page.url(), await title());
// save empty -> warning
await vis('ion-button', { hasText: 'Save' }).click();
await wait(500);
console.log('empty save:', await toastText());
await vis('ion-input input').first().fill('Fat Loss Starter');
await vis('ion-segment-button', { hasText: 'Advanced' }).click();
await vis('ion-button', { hasText: 'Add exercise' }).first().click();
await wait(700);
await page.locator('ion-modal ion-searchbar input').fill('leg');
await wait(400);
await page.locator('ion-modal ion-item', { hasText: 'Leg Press' }).click();
await wait(700);
await vis('ion-button', { hasText: 'Add exercise' }).first().click();
await wait(700);
await page.locator('ion-modal ion-item', { hasText: 'Treadmill Run' }).click();
await wait(700);
// change sets of first item to 4
const setsInput = vis('.plan-num input').first();
await setsInput.fill('4');
await vis('ion-button', { hasText: 'Add day' }).click();
await wait(400);
await shot('2-plan-editor');
await vis('ion-button', { hasText: 'Save' }).click();
await wait(1500);
console.log('after save plan:', page.url(), await title(), await toastText());
const plan = (await db()).plans.find((p) => p.name === 'Fat Loss Starter');
console.log('saved plan:', JSON.stringify(plan));

// Edit then delete the plan
await vis('ion-item', { hasText: 'Fat Loss Starter' }).click();
await wait(1200);
console.log('edit plan:', page.url(), await title(), 'name field:', await vis('ion-input input').first().inputValue());
await vis('ion-button', { hasText: 'Delete plan' }).click();
await wait(500);
await page.locator('ion-alert button', { hasText: 'Delete' }).click();
await wait(1500);
console.log('after delete plan:', page.url(), await title(), await toastText(), 'plans:', (await db()).plans.length);

// More tab
await vis('ion-tab-button[tab="more"]').click();
await wait(1000);
await shot('3-more');
await vis('ion-button', { hasText: 'Copy code' }).click();
await wait(800);
console.log('clipboard:', await page.evaluate(() => navigator.clipboard.readText()), await toastText());

// Edit gym prices (the first Edit on More: the wallet accounts card below has its own)
await vis('ion-button', { hasText: /^\s*Edit\s*$/ }).first().click();
await wait(800);
await page.locator('ion-modal ion-input input').nth(0).fill('Power House Gym 2');
await page.locator('ion-modal ion-button', { hasText: 'Add price option' }).click();
await wait(300);
const n = await page.locator('ion-modal ion-input input').count();
await page.locator('ion-modal ion-input input').nth(n - 2).fill('2');
await page.locator('ion-modal ion-input input').nth(n - 1).fill('95000');
await page.locator('ion-modal ion-button', { hasText: 'Save' }).click();
await wait(1300);
const gym = (await db()).gyms[0];
console.log('gym saved:', gym.name, JSON.stringify(gym.pricing), await toastText());

// Announcement
// The button says "Add"; its label for screen readers (which Ionic puts on the inner button) names what it adds.
await page.getByRole('button', { name: 'Add: New announcement' }).click();
await wait(800);
await page.locator('ion-modal ion-input input').fill('Closed for Thingyan');
await page.locator('ion-modal ion-textarea textarea').fill('The gym is closed 13–17 April. Happy Thingyan!');
await page.locator('ion-modal ion-button', { hasText: 'Post' }).click();
await wait(1300);
console.log('announcements:', (await db()).announcements.map((a) => a.title), await toastText());
await shot('4-more-after');
await vis('ion-item', { hasText: 'Closed for Thingyan' }).locator('ion-button').click();
await wait(500);
await page.locator('ion-alert button', { hasText: 'Delete' }).click();
await wait(1300);
console.log('announcements after delete:', (await db()).announcements.map((a) => a.title), await toastText());

console.log('ERRORS', JSON.stringify(errors, null, 1));
await browser.close();
if (errors.length) process.exit(1);
