// Welcome links: ?mode= and ?code= open the right tab and fill in the gym code.
import { chromium } from 'playwright-core';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
const browser = await chromium.launch({ channel: 'chrome' });
const p = await (await browser.newContext({ viewport: { width: 375, height: 812 } })).newPage();
const errors = []; p.on('pageerror', (e) => errors.push(e.message));
const active = async () => p.evaluate(() => [...document.querySelectorAll('.welcome-sheet ion-segment-button')].findIndex((b) => b.classList.contains('segment-button-checked')));
for (const q of ['', '?mode=create', '?mode=join&code=power1', '?code=POWER1', '?mode=bogus']) {
  await p.goto(`${BASE}/welcome${q}`); await p.waitForTimeout(1200);
  const code = await p.locator('form input').first().inputValue().catch(() => '');
  console.log(q || '(none)', '→ tab', await active(), '| first field', JSON.stringify(code));
}
console.log('ERRORS', errors);
await browser.close();
if (errors.length) process.exit(1);
