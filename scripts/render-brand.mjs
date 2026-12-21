#!/usr/bin/env node
/**
 * Renders every Gymo brand image from one definition of the logo: a "G" made of two hexagon rings
 * with an arrow rising out of it. Run with `npm run brand`, which also regenerates the Android and
 * iOS icon and splash sizes.
 *
 * Writes:
 *   public/favicon.svg, public/brand/logo.svg      vector logo for the browser tab and the app
 *   public/icons/*.png                            web app (PWA) icons
 *   assets/*.png                                  sources for @capacitor/assets (native icons, splash)
 *   public/brand/mascot.webp                      the chinthe, cut out of brand/mascot-sheet.jpg
 *
 * Uses the Chrome installed on this computer (through playwright-core) to draw the PNGs.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const ORANGE = '#FF5A1F';
const WHITE = '#FFFFFF';
// The charcoal canvas of the app (--canvas in src/theme/variables.css).
const CANVAS_TOP = '#1F262D';
const CANVAS_BOTTOM = '#14181D';

// ---------------------------------------------------------------------------
// The logo, on a grid of about 1000 units. Every edge follows the 30/60 degree
// lines of the hexagon; the two rings share one centre and one thickness.
// ---------------------------------------------------------------------------
const CX = 473.5;
const CY = 525;
const SIN30 = 0.5;
const COS30 = Math.sqrt(3) / 2;
const TAN30 = SIN30 / COS30;

/** The corners of a hexagon standing on a point, given its half width. */
const hexagon = (half) => {
  const r = half / COS30;
  return {
    half,
    top: [CX, CY - r],
    lowerRight: [CX + half, CY + r / 2],
    bottom: [CX, CY + r],
    lowerLeft: [CX - half, CY + r / 2],
    upperLeft: [CX - half, CY - r / 2],
    /** The point at `x` on the upper right edge, where the rings are cut open. */
    cut: (x) => [x, CY - r + (x - CX) * TAN30],
  };
};

/** A closed shape from [x, y, corner radius] points. */
const shape = (points) => {
  const n = points.length;
  const toward = ([x, y], [tx, ty], d) => {
    const length = Math.hypot(tx - x, ty - y);
    return [x + ((tx - x) * d) / length, y + ((ty - y) * d) / length];
  };
  const f = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  return points.map((point, i) => {
    const before = points[(i + n - 1) % n];
    const after = points[(i + 1) % n];
    const r = point[2] ?? 0;
    const move = i === 0 ? 'M' : 'L';
    if (!r) return move + f(point);
    // How far the curve starts from the corner, for a circle of radius r touching both edges.
    const a = Math.atan2(before[1] - point[1], before[0] - point[0]);
    const b = Math.atan2(after[1] - point[1], after[0] - point[0]);
    let angle = Math.abs(a - b);
    if (angle > Math.PI) angle = 2 * Math.PI - angle;
    const d = r / Math.tan(angle / 2);
    const cross = (point[0] - before[0]) * (after[1] - point[1]) - (point[1] - before[1]) * (after[0] - point[0]);
    return `${move}${f(toward(point, before, d))}A${r} ${r} 0 0 ${cross > 0 ? 1 : 0} ${f(toward(point, after, d))}`;
  }).join('') + 'Z';
};

const round = (point, r) => [...point, r];
const ring = (outer, inner, outerRadius, innerRadius, start, end) => shape([
  ...start,
  round(inner.top, innerRadius), round(inner.upperLeft, innerRadius), round(inner.lowerLeft, innerRadius),
  round(inner.bottom, innerRadius), round(inner.lowerRight, innerRadius),
  ...end,
  round(outer.lowerRight, outerRadius), round(outer.bottom, outerRadius), round(outer.lowerLeft, outerRadius),
  round(outer.upperLeft, outerRadius), round(outer.top, outerRadius),
]);

const big = hexagon(378.5);
const bigInside = hexagon(302);
const small = hexagon(224.5);
const smallInside = hexagon(148);

/** A point on the arrow: `d` back from the tip along the arrow, `side` to its left or right. */
const arrow = (d, side, r = 0) => [915 - d * COS30 - side * SIN30, 270 + d * SIN30 - side * COS30, r];

const MARK = [
  // Outer ring, open at the upper right for the arrow.
  ring(big, bigInside, 66, 28,
    [round(big.cut(732), 5), round(bigInside.cut(673), 5)],
    [[CX + bigInside.half, 476, 4], [CX + big.half, 503, 10]]),
  // Inner ring: its right end turns in to form the bar of the G.
  ring(small, smallInside, 40, 14,
    [round(small.cut(615), 5), round(smallInside.cut(546), 5)],
    [[CX + smallInside.half, 571], [533, 571, 2], [CX + small.half, 488, 5]]),
  // Arrow: a shaft that starts as a point, and its head.
  shape([arrow(578, 0), arrow(171, 40), arrow(160, 93, 4), arrow(0, 0, 4), arrow(160, -93, 4), arrow(171, -40)]),
].join('');

/** The box around the mark, and the centre used to place it in an icon. */
const BOX = { x: 95, y: 95, w: 820, h: 860 };
const CENTER = { x: 492, y: 525 };

const mark = (color) => `<path fill="${color}" d="${MARK}"/>`;

/** The mark in the middle of a 64-unit square, `height` units tall. */
const placed = (height, color) => {
  const s = height / BOX.h;
  return `<g transform="translate(${(32 - CENTER.x * s).toFixed(3)} ${(32 - CENTER.y * s).toFixed(3)}) scale(${s.toFixed(5)})">${mark(color)}</g>`;
};

/** The "dark glass" icon ground: charcoal, lit from the top, with an orange glow behind the mark. */
const GLASS = `<defs>
  <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#343D46"/><stop offset="1" stop-color="${CANVAS_BOTTOM}"/></linearGradient>
  <radialGradient id="glow"><stop offset="0" stop-color="${ORANGE}" stop-opacity=".34"/><stop offset="1" stop-color="${ORANGE}" stop-opacity="0"/></radialGradient>
</defs>`;
const ground = () =>
  `${GLASS}<rect width="64" height="64" fill="url(#ground)"/><circle cx="32" cy="32" r="31" fill="url(#glow)"/>`;

const svg = (inner, size) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"${size ? ` width="${size}" height="${size}"` : ''}>${inner}</svg>`;

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------
mkdirSync('public/brand', { recursive: true });
mkdirSync('public/icons', { recursive: true });
mkdirSync('assets', { recursive: true });

// Vector files used directly by the app. The browser tab icon is tiny, so its ground is flat.
writeFileSync('public/favicon.svg', svg(`<rect width="64" height="64" rx="15" fill="${CANVAS_TOP}"/>${placed(50, ORANGE)}`) + '\n');
writeFileSync('public/brand/logo.svg',
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}">${mark(ORANGE)}</svg>\n`);

const page = (w, h, body, bg = 'transparent') => `<!doctype html><html><head>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@500;800&display=block">
<style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:${bg}}
body{display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:Inter,'Segoe UI',sans-serif}</style>
</head><body>${body}</body></html>`;

/** Splash: the stacked logo on the app's own canvas. The app opens dark, so both versions are dark. */
const splash = page(2732, 2732, `
  <svg viewBox="${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}" style="height:460px">${mark(ORANGE)}</svg>
  <div style="margin-top:72px;font-size:230px;font-weight:800;letter-spacing:-.03em;line-height:1;color:${WHITE}">Gymo</div>
  <div style="margin-top:52px;font-size:64px;font-weight:500;color:#B4BCC6">Train together. Grow together.</div>`,
  `linear-gradient(${CANVAS_TOP},${CANVAS_BOTTOM})`);

const icon = (size, height) => page(size, size, svg(ground() + placed(height, ORANGE), size));

const jobs = [
  // Native sources for @capacitor/assets. Android masks its icon to a circle or a rounded square,
  // so the mark is a little smaller there.
  { out: 'assets/icon-only.png', w: 1024, html: icon(1024, 42) },
  { out: 'assets/icon-foreground.png', w: 1024, html: page(1024, 1024, svg(placed(37, ORANGE), 1024)) },
  { out: 'assets/icon-background.png', w: 1024, html: page(1024, 1024, svg(ground(), 1024)) },
  { out: 'assets/splash.png', w: 2732, html: splash },
  { out: 'assets/splash-dark.png', w: 2732, html: splash },
  // Web app icons. The maskable one keeps the mark inside the 80% safe circle.
  { out: 'public/icons/icon-192.png', w: 192, html: icon(192, 42) },
  { out: 'public/icons/icon-512.png', w: 512, html: icon(512, 42) },
  { out: 'public/icons/maskable-512.png', w: 512, html: icon(512, 36) },
  { out: 'public/icons/apple-touch-icon.png', w: 180, html: icon(180, 42) },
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
