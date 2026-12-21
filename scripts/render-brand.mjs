#!/usr/bin/env node
/**
 * Renders every Gymo brand image from the master pictures in brand/. Run with `npm run brand`,
 * which also regenerates the Android and iOS icon and splash sizes.
 *
 * Reads:
 *   brand/logo.webp                               the logo: a dark glass hexagon "G" with orange edges
 *   brand/bear/*.webp                             Bear Bro, the mascot, one file per pose
 * Writes:
 *   public/favicon.svg                            the "G" as flat shapes: the glass logo is too fine for a tab
 *   public/brand/logo.webp                        the logo for the app
 *   public/brand/bear/*.webp                      the poses, trimmed and scaled for the app
 *   public/icons/*.png                            web app (PWA) icons
 *   assets/*.png                                  sources for @capacitor/assets (native icons, splash)
 *
 * Uses the Chrome installed on this computer (through playwright-core) to draw the pictures.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const ORANGE = '#FF5A1F';
const WHITE = '#FFFFFF';
// The charcoal canvas of the app (--canvas in src/theme/variables.css).
const CANVAS_TOP = '#1F262D';
const CANVAS_BOTTOM = '#14181D';

// ---------------------------------------------------------------------------
// The flat "G" for the browser tab, on a grid of about 1000 units. Every edge follows the 30/60 degree
// lines of the hexagon; the two rings share one centre and one thickness.
// ---------------------------------------------------------------------------
const CX = 473.5;
const CY = 525;
const COS30 = Math.sqrt(3) / 2;
const TAN30 = 0.5 / COS30;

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
const small = hexagon(241);
const smallInside = hexagon(163);

const MARK = [
  // Outer ring, open at the upper right.
  ring(big, bigInside, 66, 28,
    [round(big.cut(CX + 362), 6), round(bigInside.cut(CX + 292), 6)],
    [[CX + bigInside.half, 497, 6], [CX + big.half, 453, 6]]),
  // Inner ring: its right end turns in to form the bar of the G.
  ring(small, smallInside, 42, 16,
    [round(small.cut(CX + 230), 6), round(smallInside.cut(CX + 156), 6)],
    [[CX + smallInside.half, 573, 10], [477, 573, 5], [524, 489, 8], [CX + small.half, 489, 34]]),
].join('');

/** The height of the mark, and its centre. */
const MARK_HEIGHT = 860;
const CENTER = { x: CX, y: CY };

const mark = (color) => `<path fill="${color}" d="${MARK}"/>`;

/** The mark in the middle of a 64-unit square, `height` units tall. */
const placed = (height, color) => {
  const s = height / MARK_HEIGHT;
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

writeFileSync('public/favicon.svg', svg(`<rect width="64" height="64" rx="15" fill="${CANVAS_TOP}"/>${placed(50, ORANGE)}`) + '\n');

const dataUrl = (file) => `data:image/webp;base64,${readFileSync(file).toString('base64')}`;
const LOGO = dataUrl('brand/logo.webp');
/** The glass logo in the middle of a 64-unit square, `height` units tall. In its picture it fills 80%. */
const badge = (height) => {
  const size = height / 0.8;
  return `<image href="${LOGO}" x="${32 - size / 2}" y="${32 - size / 2}" width="${size}" height="${size}"/>`;
};

const page = (w, h, body, bg = 'transparent') => `<!doctype html><html><head>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@500;800&display=block">
<style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:${bg}}
body{display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:Inter,'Segoe UI',sans-serif}</style>
</head><body>${body}</body></html>`;

/** Splash: the stacked logo on the app's own canvas. The app opens dark, so both versions are dark. */
const splash = page(2732, 2732, `
  <img src="${LOGO}" style="height:760px;margin:-60px 0 -20px">
  <div style="font-size:230px;font-weight:800;letter-spacing:-.03em;line-height:1;color:${WHITE}">Gymo</div>
  <div style="margin-top:52px;font-size:64px;font-weight:500;color:#B4BCC6">Train together. Grow together.</div>`,
  `linear-gradient(${CANVAS_TOP},${CANVAS_BOTTOM})`);

const icon = (size, height) => page(size, size, svg(ground() + badge(height), size));

const jobs = [
  // Native sources for @capacitor/assets. Android masks its icon to a circle or a rounded square,
  // so the mark is a little smaller there.
  { out: 'assets/icon-only.png', w: 1024, html: icon(1024, 50) },
  { out: 'assets/icon-foreground.png', w: 1024, html: page(1024, 1024, svg(badge(44), 1024)) },
  { out: 'assets/icon-background.png', w: 1024, html: page(1024, 1024, svg(ground(), 1024)) },
  { out: 'assets/splash.png', w: 2732, html: splash },
  { out: 'assets/splash-dark.png', w: 2732, html: splash },
  // Web app icons. The maskable one keeps the mark inside the 80% safe circle.
  { out: 'public/icons/icon-192.png', w: 192, html: icon(192, 50) },
  { out: 'public/icons/icon-512.png', w: 512, html: icon(512, 50) },
  { out: 'public/icons/maskable-512.png', w: 512, html: icon(512, 43) },
  { out: 'public/icons/apple-touch-icon.png', w: 180, html: icon(180, 50) },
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
// Pictures shown in the app: trimmed to what is visible, then scaled to three times
// the largest size they are shown at.
// ---------------------------------------------------------------------------
mkdirSync('public/brand/bear', { recursive: true });
const p = await browser.newPage();
const shrink = async (from, to, height) => {
  const out = await p.evaluate(async ([src, height]) => {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = (w, h) => {
      const ctx = new OffscreenCanvas(w, h).getContext('2d');
      ctx.imageSmoothingQuality = 'high';
      return ctx;
    };
    const full = canvas(img.width, img.height);
    full.drawImage(img, 0, 0);
    const { data } = full.getImageData(0, 0, img.width, img.height);
    let x0 = img.width, y0 = img.height, x1 = 0, y1 = 0;
    for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
      if (data[(y * img.width + x) * 4 + 3] > 12) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    }
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    const small = canvas(Math.round((w * height) / h), height);
    small.drawImage(img, x0, y0, w, h, 0, 0, small.canvas.width, height);
    const blob = await small.canvas.convertToBlob({ type: 'image/webp', quality: 0.86 });
    return { bytes: [...new Uint8Array(await blob.arrayBuffer())], width: small.canvas.width };
  }, [dataUrl(from), height]);
  writeFileSync(to, Buffer.from(out.bytes));
  console.log(`wrote ${to} (${out.width}x${height}, ${(out.bytes.length / 1024).toFixed(0)} KB)`);
};
await shrink('brand/logo.webp', 'public/brand/logo.webp', 360);
for (const file of readdirSync('brand/bear')) await shrink(`brand/bear/${file}`, `public/brand/bear/${file}`, 480);

await browser.close();
