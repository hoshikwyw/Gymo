// Member Progress: weight chart, log weight, set a goal, food log with a photo, Burmese.
import { chromium } from 'playwright-core';

const out = process.env.E2E_OUT ?? 'e2e/.out';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
const shot = (name) => page.screenshot({ path: `${out}/p5-${name}.png` });
const wait = (ms = 900) => page.waitForTimeout(ms);
const vis = (sel, opts) => page.locator(`${sel}:visible`, opts);
const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('gymo-db-v1')));
const toastText = () => page.evaluate(() => [...document.querySelectorAll('.tst-viewport .tst')].map((e) => e.innerText.replace(/\s+/g, ' ')));
const content = async () => (await page.locator('.ion-page:not(.ion-page-hidden) ion-content:visible').last().innerText()).replace(/\s+/g, ' ');
const loginAs = async (userId, lang = 'en') => {
  await page.evaluate(([userId, lang]) => {
    localStorage.setItem('gymo-session', JSON.stringify({ state: { userId, gymId: 'gym_powerhouse', role: 'member', lang }, version: 0 }));
  }, [userId, lang]);
  await page.goto(`${BASE}/member/progress`);
  await wait(1500);
};

await page.goto(`${BASE}/`);
await page.evaluate(() => localStorage.clear());
await loginAs('u_thiri');
console.log('body:', (await content()).slice(0, 400));
await shot('1-body');

// Tap the chart near the second point -> tooltip
const svg = vis('ion-content svg[role="img"]');
const box = await svg.boundingBox();
await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.5);
await wait(300);
console.log('tooltip text:', (await svg.innerHTML()).match(/<text[^>]*font-weight="700"[^>]*>([^<]+)</g)?.map((s) => s.replace(/<[^>]+>/g, '')));
await page.screenshot({ path: `${out}/p5-2-tooltip.png`, clip: { x: box.x - 10, y: box.y - 10, width: box.width + 20, height: box.height + 20 } });

// Log weight: invalid then valid
await vis('ion-button', { hasText: 'Log weight' }).click();
await wait(800);
console.log('prefilled weight:', await page.locator('ion-modal ion-input input').nth(0).inputValue());
await page.locator('ion-modal ion-input input').nth(0).fill('');
await page.locator('ion-modal ion-button', { hasText: 'Save' }).click();
await wait(500);
console.log('empty weight:', await toastText());
await page.locator('ion-modal ion-input input').nth(0).fill('58.13');
await page.locator('ion-modal ion-input input').nth(1).fill('75');
await page.locator('ion-modal ion-button', { hasText: 'Save' }).click();
await wait(1500);
const thiriLogs = (await db()).bodyLogs.filter((b) => b.memberId === 'u_thiri');
console.log('logged:', await toastText(), 'count', thiriLogs.length, 'last', JSON.stringify(thiriLogs.at(-1)));
console.log('stats now:', (await vis('.stats').innerText()).replace(/\s+/g, ' '));

// Set goal
await vis('ion-button', { hasText: 'Set goal' }).click();
await wait(800);
await page.locator('ion-modal ion-input input').nth(1).fill('54');
await page.locator('ion-modal ion-button', { hasText: 'Save' }).click();
await wait(1500);
console.log('goal:', await toastText(), (await db()).users.find((u) => u.id === 'u_thiri').goalWeightKg);

// Food tab
await vis('ion-segment-button', { hasText: 'Food' }).click();
await wait(800);
console.log('food:', (await content()).slice(0, 200));
await vis('ion-button', { hasText: 'Add food' }).click();
await wait(800);
console.log('default meal selected:', await page.locator('ion-modal ion-segment').evaluate((s) => s.value));
await page.locator('ion-modal ion-segment-button', { hasText: 'Lunch' }).click();
await page.locator('ion-modal ion-chip', { hasText: 'Shan noodles' }).click();
await wait(300);
console.log('quick pick filled:', await page.locator('ion-modal ion-input input').nth(0).inputValue(), await page.locator('ion-modal ion-input input').nth(1).inputValue());
// photo: use a screenshot as the image file
const png = await page.screenshot({ type: 'png' });
await page.locator('ion-modal input[type="file"]').setInputFiles({ name: 'lunch.png', mimeType: 'image/png', buffer: png });
await wait(1200);
console.log('photo:', await toastText(), 'preview:', await page.locator('ion-modal .photo-preview img').count());
await page.locator('ion-modal ion-button', { hasText: 'Save' }).click();
await wait(1500);
const foods = (await db()).foodLogs.filter((f) => f.memberId === 'u_thiri');
console.log('food saved:', await toastText(), foods.map((f) => `${f.meal}:${f.name}:${f.kcal}:${f.photo ? Math.round(f.photo.length / 1024) + 'KB' : '-'}`));
console.log('food tab:', (await content()).slice(0, 300));
await shot('3-food');

// Delete the mohinga entry
await vis('ion-item', { hasText: 'Mohinga' }).locator('ion-button').click();
await wait(1300);
console.log('deleted:', await toastText(), (await db()).foodLogs.filter((f) => f.memberId === 'u_thiri').length);

// Previous day
await vis('.card ion-button').first().click();
await wait(800);
console.log('prev day:', (await content()).slice(0, 120));

// Ko Htet: no weigh-ins, Burmese
await loginAs('u_htet', 'my');
console.log('htet body:', (await content()).slice(0, 250));
await shot('4-empty-my');

console.log('ERRORS', JSON.stringify(errors, null, 1));
await browser.close();
if (errors.length) process.exit(1);
