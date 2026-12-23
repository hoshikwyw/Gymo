#!/usr/bin/env node
/**
 * Draws the Google Play listing graphics, in English and Burmese, from the offline demo:
 *
 *   images/icon.png                  512 × 512, from assets/icon-only.png
 *   images/featureGraphic.jpg        1024 × 500
 *   images/phoneScreenshots/*.jpg    1080 × 1920, the app in a phone with a caption above
 *
 * into play-store/metadata/android/<en-US|my-MM>/, next to the listing text.
 *
 *   npm run play:assets
 *
 * It builds the demo as the phone apps build it (VITE_STORE_RULES=true) into play-store/.build and
 * serves it on port 5196 while it takes the pictures. Uses the Chrome installed on this computer
 * (playwright-core). Demo data only: no real people.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import content from '../website/content.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const VITE = join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
const BUILD = join(ROOT, 'play-store', '.build');
const PORT = 5196;
const BASE = `http://localhost:${PORT}`;
const LOCALES = { en: 'en-US', my: 'my-MM' };

function run(args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [VITE, ...args], { cwd: ROOT, env: { ...process.env, ...env }, stdio: 'inherit' });
    child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`vite ${args[0]} failed`))));
  });
}

console.log('Building the demo as the phone apps build it…');
await run(['build', '--mode', 'demo', '--outDir', BUILD, '--emptyOutDir'], { VITE_STORE_RULES: 'true' });
const server = spawn(process.execPath,
  [VITE, 'preview', '--mode', 'demo', '--outDir', BUILD, '--port', String(PORT), '--strictPort', '--bypass-lock'],
  { cwd: ROOT, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; ; i++) {
  try {
    if ((await fetch(BASE)).ok) break;
  } catch {
    if (i > 60) throw new Error(`The demo did not start on port ${PORT}.`);
    await new Promise((r) => setTimeout(r, 500));
  }
}

const dataUrl = (path, type) => `data:${type};base64,${readFileSync(join(ROOT, path)).toString('base64')}`;
const logo = dataUrl('public/brand/logo.webp', 'image/webp');
const bear = dataUrl('public/brand/bear/lift.webp', 'image/webp');
const icon = dataUrl('assets/icon-only.png', 'image/png');
const FONTS = '<link href="https://fonts.googleapis.com/css2?family=Inter:wght@600;700;800&family=Noto+Sans+Myanmar:wght@600;700&display=swap" rel="stylesheet">';
const BG = 'radial-gradient(circle at 85% 12%, rgba(255,90,31,.45), rgba(255,90,31,0) 50%), linear-gradient(180deg, #1F262D, #161b20)';

/** The pictures in the listing, in order: who logs in, which page, and its caption. */
const SHOTS = [
  { name: '1_home', phone: '09 123 456 789', path: '/owner/dashboard', caption: (c) => c.screens.home },
  { name: '2_members', phone: '09 123 456 789', path: '/owner/members', caption: (c) => c.screens.members },
  { name: '3_report', phone: '09 123 456 789', path: '/owner/dashboard/report', caption: (c) => c.screens.report },
  { name: '4_checkin', phone: '09 123 456 789', path: '/owner/more/checkin-qr', caption: (c) => c.owners.find((o) => o.icon === 'qr').h },
  { name: '5_today', phone: '09 250 111 222', path: '/member/today', caption: (c) => c.screens.today },
  { name: '6_community', phone: '09 250 111 222', path: '/member/community', caption: (c) => c.screens.community },
];

const browser = await chromium.launch({ channel: 'chrome' });
const app = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
const art = await (await browser.newContext({ viewport: { width: 1080, height: 1920 } })).newPage();

async function loginAs(phone, lang) {
  await app.goto(`${BASE}/welcome`);
  await app.evaluate(() => localStorage.clear());
  await app.goto(`${BASE}/welcome`);
  await app.locator('form input[type=tel]').fill(phone);
  await app.locator('form input[type=password]').fill('gymo1234');
  await app.locator('form ion-button[type=submit]').click();
  await app.waitForURL(/\/(owner|member)\//);
  await app.evaluate((l) => {
    const s = JSON.parse(localStorage.getItem('gymo-session'));
    s.state.lang = l;
    s.state.theme = 'dark';
    s.state.sound = false;
    localStorage.setItem('gymo-session', JSON.stringify(s));
  }, lang);
}

for (const [lang, locale] of Object.entries(LOCALES)) {
  const c = content[lang];
  const dir = join(ROOT, 'play-store', 'metadata', 'android', locale, 'images');
  mkdirSync(join(dir, 'phoneScreenshots'), { recursive: true });

  // Icon: a 512 × 512 32-bit PNG (with an alpha channel), as Play asks. A canvas keeps the alpha channel,
  // where a screenshot of an opaque picture would drop it.
  const iconPng = await art.evaluate(async (src) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 512 });
    const g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, 512, 512);
    return canvas.toDataURL('image/png').split(',')[1];
  }, icon);
  writeFileSync(join(dir, 'icon.png'), Buffer.from(iconPng, 'base64'));

  // Feature graphic: 1024 × 500, shown above the listing. Play may crop the edges, so the words stay central.
  await art.setViewportSize({ width: 1024, height: 500 });
  await art.setContent(`<!doctype html><html><head>${FONTS}<style>
    body { margin: 0; width: 1024px; height: 500px; display: flex; align-items: center; gap: 24px; padding: 0 96px; box-sizing: border-box;
      font-family: Inter, 'Noto Sans Myanmar', sans-serif; color: #fff; background: ${BG}; }
    .text { flex: 1; } .brand { display: flex; align-items: center; gap: 16px; font-size: 56px; font-weight: 800; }
    .brand img { width: 64px; } h1 { font-size: ${lang === 'my' ? 40 : 46}px; line-height: 1.4; margin: 22px 0 10px; }
    p { font-size: 28px; color: #ff8c61; font-weight: 700; margin: 0; } .bear { width: 300px; }
    </style></head><body>
    <div class="text"><div class="brand"><img src="${logo}">Gymo</div><h1>${c.hero.title}</h1><p>${c.hero.kicker}</p></div>
    <img class="bear" src="${bear}"></body></html>`);
  await art.waitForTimeout(1500);
  await art.screenshot({ path: join(dir, 'featureGraphic.jpg'), type: 'jpeg', quality: 90 });

  // Screenshots: 1080 × 1920 (9:16), a caption over the app in a phone outline.
  await art.setViewportSize({ width: 1080, height: 1920 });
  let who;
  for (const shot of SHOTS) {
    if (who !== shot.phone) {
      await loginAs(shot.phone, lang);
      who = shot.phone;
    }
    await app.goto(`${BASE}${shot.path}`);
    await app.waitForTimeout(2500);
    await app.addStyleTag({ content: '[data-sonner-toaster], .ding-toaster, [class*="toaster"] { display: none !important; } ::-webkit-scrollbar { display: none; }' });
    await app.waitForTimeout(300);
    const screen = `data:image/png;base64,${(await app.screenshot()).toString('base64')}`;
    await art.setContent(`<!doctype html><html><head>${FONTS}<style>
      body { margin: 0; width: 1080px; height: 1920px; overflow: hidden; display: flex; flex-direction: column; align-items: center;
        font-family: Inter, 'Noto Sans Myanmar', sans-serif; color: #fff; background: ${BG}; }
      h1 { font-size: ${lang === 'my' ? 60 : 72}px; line-height: 1.35; font-weight: 800; text-align: center; margin: 110px 80px 64px; }
      .phone { width: 760px; border-radius: 96px; padding: 22px; background: #0b0e11; box-shadow: 0 0 0 4px #39424b, 0 40px 120px rgba(0,0,0,.5); }
      .phone img { display: block; width: 100%; border-radius: 76px; }
      </style></head><body><h1>${shot.caption(c)}</h1><div class="phone"><img src="${screen}"></div></body></html>`);
    await art.waitForTimeout(1200);
    await art.screenshot({ path: join(dir, 'phoneScreenshots', `${shot.name}.jpg`), type: 'jpeg', quality: 88 });
    console.log(`✓ ${locale} ${shot.name}`);
  }
  console.log(`✓ ${locale} icon and feature graphic`);
}

await browser.close();
server.kill();
process.exit(0);
