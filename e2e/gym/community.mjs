// Community: filters, likes, comments, a post with a photo, share from Progress, owner moderation.
import { chromium } from 'playwright-core';

const out = process.env.E2E_OUT ?? 'e2e/.out';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => m.type() === 'error' && errors.push('console: ' + m.text()));
const shot = (name) => page.screenshot({ path: `${out}/p6-${name}.png` });
const wait = (ms = 900) => page.waitForTimeout(ms);
const vis = (sel, opts) => page.locator(`${sel}:visible`, opts);
const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('gymo-db-v1')));
const toastText = () => page.evaluate(() => [...document.querySelectorAll('.tst-viewport .tst')].map((e) => e.innerText.replace(/\s+/g, ' ')));
const posts = () => vis('article.post');
const postWith = (text) => vis('article.post', { hasText: text });
const loginAs = async (userId, role, path, lang = 'en') => {
  await page.evaluate(([userId, role, lang]) => {
    localStorage.setItem('gymo-session', JSON.stringify({ state: { userId, gymId: 'gym_powerhouse', role, lang }, version: 0 }));
  }, [userId, role, lang]);
  await page.goto(`${BASE}${path}`);
  await wait(1500);
};

await page.goto(`${BASE}/`);
await page.evaluate(() => localStorage.clear());
await loginAs('u_thiri', 'member', '/member/community');
console.log('posts:', await posts().count(), '| first:', (await posts().first().innerText()).replace(/\s+/g, ' ').slice(0, 90));
await shot('1-feed');

// Filter
await vis('ion-chip', { hasText: 'Food' }).click();
await wait(300);
console.log('food filter:', await posts().count());
await vis('ion-chip', { hasText: 'All' }).click();
await wait(300);

// Delete buttons: only on own post for a member
for (const name of ['3 kg down', 'Lunch: rice', 'Goal for this month']) {
  console.log(`trash on "${name}":`, await postWith(name).locator('header ion-button').count());
}

// Like / unlike Ko Htet's goal post
const goalPost = () => postWith('Goal for this month');
await goalPost().locator('.post-actions ion-button').first().click();
await wait(1200);
console.log('like:', await toastText(), '|', (await goalPost().locator('.post-actions').innerText()).replace(/\s+/g, ' '));
await goalPost().locator('.post-actions ion-button').first().click();
await wait(1200);
console.log('unlike:', await toastText(), '|', (await goalPost().locator('.post-actions').innerText()).replace(/\s+/g, ' '));

// Comments on own post
const myPost = () => postWith('3 kg down');
await myPost().locator('.post-actions ion-button').nth(1).click();
await wait(400);
console.log('comments open:', (await myPost().locator('.comments').innerText()).replace(/\s+/g, ' ').slice(0, 80));
await myPost().locator('.comment-input input').fill('Thanks everyone! 🙏');
await myPost().locator('.comment-input input').press('Enter');
await wait(1300);
console.log('commented:', await toastText(), (await db()).posts.find((p) => p.id === 'post1').comments.length);
await shot('2-comments');

// New post with photo
await vis('button.composer').click();
await wait(800);
await page.locator('ion-modal ion-segment-button', { hasText: 'Food' }).click();
await page.locator('ion-modal ion-textarea textarea').fill('Dinner: grilled chicken + rice. Staying on track!');
const png = await page.screenshot({ type: 'png' });
await page.locator('ion-modal input[type="file"]').setInputFiles({ name: 'dinner.png', mimeType: 'image/png', buffer: png });
await wait(1200);
await page.locator('ion-modal ion-button', { hasText: 'Post' }).click();
await wait(1500);
console.log('posted:', await toastText(), '| first now:', (await posts().first().innerText()).replace(/\s+/g, ' ').slice(0, 80), '| img:', await posts().first().locator('img').count());

// Share from Progress
await vis('ion-tab-button[tab="progress"]').click();
await wait(1000);
await vis('ion-button', { hasText: 'Share to community' }).click();
await wait(800);
console.log('prefill:', await page.locator('ion-modal ion-textarea textarea').inputValue(), '| kind:', await page.locator('ion-modal ion-segment').evaluate((s) => s.value));
await page.locator('ion-modal ion-button', { hasText: 'Post' }).click();
await wait(1500);
console.log('shared:', await toastText());
await vis('ion-tab-button[tab="community"]').click();
await wait(1000);
console.log('feed first:', (await posts().first().innerText()).replace(/\s+/g, ' ').slice(0, 90));

// Owner moderation
await loginAs('u_owner', 'owner', '/owner/community');
console.log('owner tabs:', await vis('ion-tab-button').count(), '| posts:', await posts().count());
console.log('owner trash on Ko Htet post:', await goalPost().locator('header ion-button').count());
await goalPost().locator('header ion-button').click();
await wait(500);
await page.locator('ion-alert button', { hasText: 'Delete' }).click();
await wait(1300);
console.log('owner deleted:', await toastText(), '| posts:', await posts().count());
await vis('button.composer').click();
await wait(800);
await page.locator('ion-modal ion-textarea textarea').fill('Tip: drink 3 litres of water a day in this heat ☀️');
await page.locator('ion-modal ion-button', { hasText: 'Post' }).click();
await wait(1500);
console.log('coach post:', (await posts().first().innerText()).replace(/\s+/g, ' ').slice(0, 80));
await shot('3-owner');

// Burmese member view
await loginAs('u_naylin', 'member', '/member/community', 'my');
await shot('4-feed-my');

console.log('ERRORS', JSON.stringify(errors, null, 1));
await browser.close();
if (errors.length) process.exit(1);
