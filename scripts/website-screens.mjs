#!/usr/bin/env node
/**
 * Takes the website's app screenshots from the offline demo, in English and Burmese, and draws the
 * link-preview images (og-en.jpg, og-my.jpg) shown when the site is shared on Facebook or Viber.
 *
 *   npm run build:demo && npx vite preview --outDir dist --port 5197     (in another terminal)
 *   npm run website:screens            then npm run website
 *
 * Uses the Chrome installed on this computer (playwright-core). Demo data only: no real people.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const BASE = process.argv[2] ?? 'http://localhost:5197';
const OUT = 'website/assets/screens';
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const p = await ctx.newPage();
p.setDefaultTimeout(10000);

async function loginAs(phone, lang) {
  await p.goto(`${BASE}/welcome`);
  await p.evaluate(() => { localStorage.clear(); });
  await p.goto(`${BASE}/welcome`);
  await p.locator('form input[type=tel]').fill(phone);
  await p.locator('form input[type=password]').fill('gymo1234');
  await p.locator('form ion-button[type=submit]').click();
  await p.waitForURL(/\/(owner|member)\//);
  // Language and dark look, as most people use it.
  await p.evaluate((l) => {
    const s = JSON.parse(localStorage.getItem('gymo-session'));
    s.state.lang = l;
    s.state.theme = 'dark';
    s.state.sound = false;
    localStorage.setItem('gymo-session', JSON.stringify(s));
  }, lang);
}

async function shoot(path, name, lang) {
  await p.goto(`${BASE}${path}`);
  await p.waitForTimeout(2500);
  // No toasts or scrollbars in the pictures.
  await p.addStyleTag({ content: '[data-sonner-toaster], .ding-toaster, [class*="toaster"] { display: none !important; } ::-webkit-scrollbar { display: none; }' });
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/${lang}-${name}.jpg`, type: 'jpeg', quality: 80 });
  console.log(`✓ ${lang}-${name}.jpg`);
}

for (const lang of ['en', 'my']) {
  await loginAs('09 123 456 789', lang);
  await shoot('/owner/dashboard', 'home', lang);
  await shoot('/owner/members', 'members', lang);
  await shoot('/owner/dashboard/report', 'report', lang);
  await loginAs('09 250 111 222', lang);
  await shoot('/member/today', 'today', lang);
  await shoot('/member/community', 'community', lang);
}

// Link previews, 1200 × 630.
const logo = `data:image/webp;base64,${readFileSync('public/brand/logo.webp').toString('base64')}`;
const bear = `data:image/webp;base64,${readFileSync('public/brand/bear/lift.webp').toString('base64')}`;
const og = { en: ['The gym app for Myanmar', 'Train together. Grow together.'], my: ['မြန်မာ ဂျင်များအတွက် app', 'အတူကျင့်၊ အတူတိုးတက်'] };
const card = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const lang of ['en', 'my']) {
  await card.setContent(`<!doctype html><html><head>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@700;800&family=Noto+Sans+Myanmar:wght@700&display=swap" rel="stylesheet">
    <style>
      body { margin: 0; width: 1200px; height: 630px; display: flex; align-items: center; gap: 40px; padding: 0 80px; box-sizing: border-box;
        font-family: Inter, 'Noto Sans Myanmar', sans-serif; color: #fff;
        background: radial-gradient(circle at 85% 15%, rgba(255,90,31,.45), rgba(255,90,31,0) 50%), linear-gradient(180deg, #1F262D, #161b20); }
      .text { flex: 1; } .brand { display: flex; align-items: center; gap: 18px; font-size: 64px; font-weight: 800; }
      .brand img { width: 72px; } h1 { font-size: 54px; line-height: 1.35; margin: 28px 0 12px; }
      p { font-size: 32px; color: #ff8c61; font-weight: 700; margin: 0; } .bear { width: 380px; }
    </style></head><body>
    <div class="text"><div class="brand"><img src="${logo}">Gymo</div><h1>${og[lang][0]}</h1><p>${og[lang][1]}</p></div>
    <img class="bear" src="${bear}"></body></html>`);
  await card.waitForTimeout(1500);
  await card.screenshot({ path: `website/assets/og-${lang}.jpg`, type: 'jpeg', quality: 85 });
  console.log(`✓ og-${lang}.jpg`);
}
await browser.close();
