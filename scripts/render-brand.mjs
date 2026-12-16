#!/usr/bin/env node
/**
 * Renders every Gymo brand image from one definition of the logo: the weight plate that is the
 * "o" of the wordmark (brand/wordmark.jpg). Run with `npm run brand`, which also regenerates the
 * Android and iOS icon and splash sizes.
 *
 * Writes:
 *   public/favicon.svg, public/brand/plate.svg     vector logo for the web app and the in-app wordmark
 *   public/icons/*.png                            web app (PWA) icons
 *   assets/*.png                                  sources for @capacitor/assets (native icons, splash)
 *   public/brand/mascot.webp                      the chinthe, cut out of brand/mascot-sheet.jpg
 *
 * Uses the Chrome installed on this computer (through playwright-core) to draw the PNGs.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const ORANGE = '#FF5A1F';
const INK = '#1C1C28';
const DARK = '#15161C';
const WHITE = '#FFFFFF';

// ---------------------------------------------------------------------------
// The logo: a weight plate on a 64-unit grid. A solid disc, four curved grips,
// and a hub with a hole, matching the "o" in brand/wordmark.jpg.
// ---------------------------------------------------------------------------
const arc = (r, from, to) => {
  const p = (deg) => [32 + r * Math.cos((deg * Math.PI) / 180), 32 + r * Math.sin((deg * Math.PI) / 180)];
  const [x1, y1] = p(from);
  const [x2, y2] = p(to);
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
};
const plate = (disc, detail) => `
  <circle cx="32" cy="32" r="28" fill="${disc}"/>
  <path d="${[-90, 0, 90, 180].map((a) => arc(17.5, a - 26, a + 26)).join('')}" fill="none" stroke="${detail}" stroke-width="4.6" stroke-linecap="round"/>
  <circle cx="32" cy="32" r="8.6" fill="${detail}"/>
  <circle cx="32" cy="32" r="3.6" fill="${disc}"/>`;

/** The plate scaled around the centre: `scale` 1 fills the 64 grid edge to edge (disc diameter 56). */
const scaled = (scale, disc, detail) =>
  `<g transform="translate(${32 - 32 * scale} ${32 - 32 * scale}) scale(${scale})">${plate(disc, detail)}</g>`;

const svg = (inner, { size, bg, rx = 0 } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"${size ? ` width="${size}" height="${size}"` : ''}>` +
  `${bg ? `<rect width="64" height="64" rx="${rx}" fill="${bg}"/>` : ''}${inner}</svg>`;

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------
mkdirSync('public/brand', { recursive: true });
mkdirSync('public/icons', { recursive: true });
mkdirSync('assets', { recursive: true });

// Vector files used directly by the app.
writeFileSync('public/favicon.svg', svg(scaled(0.78, WHITE, ORANGE), { bg: ORANGE, rx: 14 }) + '\n');
writeFileSync('public/brand/plate.svg', svg(scaled(1.14, ORANGE, WHITE)) + '\n');

const page = (w, h, body, bg = 'transparent') => `<!doctype html><html><head>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@500;800&display=block">
<style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:${bg}}
body{display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:Inter,'Segoe UI',sans-serif}</style>
</head><body>${body}</body></html>`;

/** The wordmark: "Gym" followed by the plate as the "o", sitting on the baseline. */
const wordmark = (fontPx, text, disc, detail) => `
  <div style="display:flex;align-items:baseline;font-size:${fontPx}px;font-weight:800;letter-spacing:-0.03em;color:${text};line-height:1">
    Gym<svg viewBox="0 0 64 64" style="width:.62em;height:.62em;margin-left:.04em;overflow:visible">${scaled(1.14, disc, detail)}</svg>
  </div>`;

const splash = (bg, text, disc, detail, sub) =>
  page(2732, 2732, `
    ${wordmark(400, text, disc, detail)}
    <div style="margin-top:70px;font-size:96px;font-weight:500;color:${sub}">Train together. Grow together.</div>`, bg);

const icon = (size, scale) => page(size, size, svg(scaled(scale, WHITE, ORANGE), { size, bg: ORANGE }));

const jobs = [
  // Native sources for @capacitor/assets. Android's adaptive foreground stays inside the 66% safe circle.
  { out: 'assets/icon-only.png', w: 1024, html: icon(1024, 0.8) },
  { out: 'assets/icon-foreground.png', w: 1024, html: page(1024, 1024, svg(scaled(0.6, WHITE, ORANGE), { size: 1024 })) },
  { out: 'assets/icon-background.png', w: 1024, html: page(1024, 1024, '', ORANGE) },
  { out: 'assets/splash.png', w: 2732, html: splash(ORANGE, WHITE, WHITE, ORANGE, 'rgba(255,255,255,.88)') },
  { out: 'assets/splash-dark.png', w: 2732, html: splash(DARK, WHITE, ORANGE, DARK, 'rgba(255,255,255,.7)') },
  // Web app icons. The maskable one keeps the plate inside the 80% safe circle.
  { out: 'public/icons/icon-192.png', w: 192, html: icon(192, 0.8) },
  { out: 'public/icons/icon-512.png', w: 512, html: icon(512, 0.8) },
  { out: 'public/icons/maskable-512.png', w: 512, html: icon(512, 0.62) },
  { out: 'public/icons/apple-touch-icon.png', w: 180, html: icon(180, 0.8) },
];

const browser = await chromium.launch({ channel: 'chrome' });
for (const job of jobs) {
  const p = await browser.newPage({ viewport: { width: job.w, height: job.w } });
  await p.setContent(job.html, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: job.out, omitBackground: true });
  await p.close();
  console.log('wrote', job.out);
}

// ---------------------------------------------------------------------------
// Mascot: cut the front view out of the character sheet. The white background is removed by
// flood-filling from the edges, so white inside the character (eyes, teeth) stays.
// ---------------------------------------------------------------------------
const sheet = `data:image/jpeg;base64,${readFileSync('brand/mascot-sheet.jpg').toString('base64')}`;
const p = await browser.newPage();
const webp = await p.evaluate(async (src) => {
  const img = new Image();
  img.src = src;
  await img.decode();
  // The sheet shows front, side and back views; the front view is the left third.
  const w = Math.floor(img.width / 3);
  const h = img.height;
  const c = new OffscreenCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;
  const isBg = (i) => {
    const r = px[i], g = px[i + 1], b = px[i + 2];
    return r > 222 && g > 222 && b > 222 && Math.max(r, g, b) - Math.min(r, g, b) < 28;
  };
  const seen = new Uint8Array(w * h);
  const stack = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const k = stack.pop();
    if (seen[k] || !isBg(k * 4)) continue;
    seen[k] = 1;
    px[k * 4 + 3] = 0;
    const x = k % w;
    if (x > 0) stack.push(k - 1);
    if (x < w - 1) stack.push(k + 1);
    if (k >= w) stack.push(k - w);
    if (k < w * (h - 1)) stack.push(k + w);
  }
  // Soften the light fringe JPEG leaves next to the removed background.
  for (let k = 0; k < w * h; k++) {
    if (seen[k]) continue;
    const x = k % w;
    const touches = (x > 0 && seen[k - 1]) || (x < w - 1 && seen[k + 1]) || (k >= w && seen[k - w]) || (k < w * (h - 1) && seen[k + w]);
    if (!touches) continue;
    const i = k * 4;
    const light = (px[i] + px[i + 1] + px[i + 2]) / 3;
    if (light > 170) px[i + 3] = Math.max(0, Math.min(255, (255 - light) * 3));
  }
  ctx.putImageData(data, 0, 0);
  // Trim to the character with a small margin.
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (px[(y * w + x) * 4 + 3] > 16) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  }
  const pad = 6;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const out = new OffscreenCanvas(x1 - x0 + 1, y1 - y0 + 1);
  out.getContext('2d').drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  const blob = await out.convertToBlob({ type: 'image/webp', quality: 0.9 });
  const bytes = new Uint8Array(await blob.arrayBuffer());
  return { bytes: Array.from(bytes), width: out.width, height: out.height };
}, sheet);
writeFileSync('public/brand/mascot.webp', Buffer.from(webp.bytes));
console.log(`wrote public/brand/mascot.webp (${webp.width}x${webp.height}, ${(webp.bytes.length / 1024).toFixed(0)} KB)`);

await browser.close();
