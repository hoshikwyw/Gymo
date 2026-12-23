// Export to Excel: members and payments files (BOM, CRLF) and the period buttons.
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
// demo: the offline demo's ids. sb: a Supabase build seeded with supabase/seed.sql (E2E_MODE=sb).
const tag = process.env.E2E_MODE ?? 'demo';
const out = process.env.E2E_OUT ?? 'e2e/.out';
const errors = [];
const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, acceptDownloads: true });
const p = await ctx.newPage();
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|WebSocket/.test(m.text()) && errors.push(m.text()));
await p.goto(`${BASE}/welcome`); await p.waitForTimeout(1200);
if (tag === 'demo') { await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200); }
await p.locator('form input[type=tel]').fill('09 123 456 789');
await p.locator('form input[type=password]').fill('gymo1234');
await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(3500);
await p.goto(`${BASE}/owner/more`); await p.waitForTimeout(2500);
await p.locator('ion-item:visible', { hasText: 'Export to Excel' }).click(); await p.waitForTimeout(2500);
console.log('url:', p.url());
await p.screenshot({ path: `${out}/p18-${tag}-page.png` });
const grab = async (label) => {
  const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('ion-button:visible', { hasText: label }).click()]);
  const path = `${out}/${dl.suggestedFilename()}`; await dl.saveAs(path);
  await p.waitForTimeout(800);
  const buf = readFileSync(path);
  const text = buf.toString('utf8');
  console.log(`\n${dl.suggestedFilename()} | BOM: ${buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf} | CRLF: ${text.includes('\r\n')}`);
  console.log(text.replace(/^\uFEFF/, '').trim().split('\r\n').map((l) => '  ' + l).join('\n'));
  console.log('toast:', [...new Set((await p.locator('body').innerText()).match(/File downloaded|Not sent/g) ?? [])]);
};
await grab('members');
for (const label of ['Last month', 'This year', 'All', 'This month']) {
  await p.locator('.export-periods ion-button', { hasText: new RegExp('^' + label + '$') }).click(); await p.waitForTimeout(400);
  console.log(label, '->', await p.locator('.export-summary').innerText());
}
await grab('Download payments');
console.log('ERRORS', errors);
await browser.close();
if (errors.length) process.exit(1);
