// Profile pictures: a member picks a library face and color on Me, then a photo, then goes back to the
// automatic face; the picture shows wherever the avatar does (the tab header, Community, the desk's
// list). The front desk takes a member's photo on their page; the owner changes theirs in Edit profile.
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
const user = async (id) => (await db()).users.find((u) => u.id === id);
const bodyHas = async (re) => re.test(await p.locator('body').innerText());
// A picture to upload: a 600 x 400 PNG, so the middle square is cut out.
const photo = async () => {
  const data = await p.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 600; c.height = 400;
    const g = c.getContext('2d'); g.fillStyle = '#2a6'; g.fillRect(0, 0, 600, 400); g.fillStyle = '#fff'; g.fillRect(250, 150, 100, 100);
    return c.toDataURL('image/png').split(',')[1];
  });
  return { name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') };
};

// ---- A member picks a face from the library
await login('09 250 111 222', true);
await go('/member/me', 2000);
await page().locator('[data-testid=avatar-edit]').click(); await p.waitForTimeout(1200);
expect(clean(await modal().innerText()).includes('Profile picture') && await modal().locator('[data-testid=avatar-save]').evaluate((e) => e.disabled),
  'Me: the picture opens the picker (Save waits for a change)');
await modal().locator('ion-chip', { hasText: 'Doodles' }).click(); await p.waitForTimeout(2500);
expect(await modal().locator('[data-testid=avatar-grid] .avatar-face').count() === 10, 'Doodles: 10 friendly faces');
await modal().locator('.avatar-color').nth(1).click(); await p.waitForTimeout(300);
await modal().locator('[data-face="doodles/heart-eyes"]').click(); await p.waitForTimeout(500);
expect(await modal().locator('[data-face="doodles/heart-eyes"]').getAttribute('aria-pressed') === 'true', 'the face is chosen, on the second color');
await modal().locator('[data-testid=avatar-save]').click(); await p.waitForTimeout(1600);
expect(await bodyHas(/Picture saved/) && (await user('u_thiri')).avatar === 'face:doodles/heart-eyes:#FA167F', 'saved: Doodles heart eyes on pink');

// The People style has skin tones.
await page().locator('[data-testid=avatar-edit]').click(); await p.waitForTimeout(1200);
await modal().locator('ion-chip', { hasText: 'People' }).click(); await p.waitForTimeout(2000);
const tones = await modal().locator('.avatar-color').evaluateAll((els) => els.map((e) => e.style.background));
expect(tones.length === 6, 'People: six skin tones to choose from');
await modal().locator('ion-button', { hasText: 'Cancel' }).click(); await p.waitForTimeout(800);
expect((await user('u_thiri')).avatar === 'face:doodles/heart-eyes:#FA167F', 'Cancel keeps the picture');

// ---- A photo
await page().locator('[data-testid=avatar-edit]').click(); await p.waitForTimeout(1200);
await modal().locator('ion-segment-button', { hasText: 'Photo' }).click(); await p.waitForTimeout(400);
await modal().locator('[data-testid=avatar-file]').setInputFiles(await photo()); await p.waitForTimeout(1200);
const size = await modal().locator('.avatar-preview img').evaluate((img) => [img.naturalWidth, img.naturalHeight]);
expect(size[0] === 400 && size[1] === 400, 'the preview is the middle square of the photo (400 x 400)');
await modal().locator('[data-testid=avatar-save]').click(); await p.waitForTimeout(1600);
expect((await user('u_thiri')).avatar.startsWith('photo:data:image/jpeg'), 'the photo is saved');
expect(await page().locator('.profile-head img.user-photo').count() === 1, 'Me shows the photo');
await go('/member/today', 2000);
expect(await page().locator('.page-avatar img.user-photo').count() === 1, 'the header avatar on Today shows it too');
await go('/member/community/leaderboard', 2200);
expect(await page().locator('.lb-step.me img.user-photo, .lb-line.me img.user-photo').count() === 1, 'and the leaderboard');

// ---- Back to the automatic face
await go('/member/me', 1800);
await page().locator('[data-testid=avatar-edit]').click(); await p.waitForTimeout(1200);
expect(await modal().locator('ion-segment').first().evaluate((s) => s.value) === 'photo', 'with a photo, the picker opens on Photo');
await modal().locator('ion-button', { hasText: 'Remove photo' }).click(); await p.waitForTimeout(400);
await modal().locator('[data-testid=avatar-save]').click(); await p.waitForTimeout(1600);
expect(!(await user('u_thiri')).avatar && await page().locator('.profile-head img.user-photo').count() === 0, 'the photo is removed: the automatic face is back');

// ---- The front desk takes Thura's photo at the counter
await login('09 450 888 999', false);
await go('/owner/members/u_thura', 2200);
await page().locator('[data-testid=avatar-edit]').click(); await p.waitForTimeout(1200);
await modal().locator('ion-segment-button', { hasText: 'Photo' }).click(); await p.waitForTimeout(400);
expect(await bodyHas(/helps the front desk know Thura at check-in/), 'the desk is told why (and to ask first)');
await modal().locator('[data-testid=avatar-file]').setInputFiles(await photo()); await p.waitForTimeout(1200);
await modal().locator('[data-testid=avatar-save]').click(); await p.waitForTimeout(1600);
expect((await user('u_thura')).avatar.startsWith('photo:'), 'Thura\'s photo is saved');
await go('/owner/members', 2200);
expect(await page().locator('ion-item', { hasText: 'Thura' }).locator('img.user-photo').count() === 1, 'the members list shows Thura\'s photo');
expect(await page().locator('ion-item', { hasText: 'Ko Htet' }).locator('svg').count() >= 1, 'Ko Htet\'s library face shows in the list');

// ---- The owner changes theirs in Edit profile
await login('09 123 456 789', false);
await go('/owner/more', 2000);
await page().locator('.my-profile ion-item').click(); await p.waitForTimeout(1000);
await modal().locator('[data-testid=avatar-edit]').click(); await p.waitForTimeout(1200);
await modal().locator('[data-face="blocks/sunny-grin"]').click(); await p.waitForTimeout(300);
await modal().locator('[data-testid=avatar-save]').click(); await p.waitForTimeout(1600);
expect((await user('u_owner')).avatar === 'face:blocks/sunny-grin:#FF6A00', 'the owner picks a face from Edit profile');

expect(errors.length === 0, `no page errors${errors.length ? `: ${errors.join(' | ')}` : ''}`);
await browser.close();
if (failures.length) { console.log(`\n${failures.length} failed`); process.exit(1); }
console.log('\nall passed');
