// Import members from a spreadsheet: Excel, CSV in other encodings and date orders, a pasted list, a column
// changed by hand, the app's own example file and 1,500 rows. Front-desk staff cannot open the import page.
import { chromium } from 'playwright-core';
import { fileURLToPath } from 'node:url';

const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
const out = process.env.E2E_OUT ?? 'e2e/.out';
const fixture = (name) => fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url));

const browser = await chromium.launch({ channel: 'chrome' });
const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, acceptDownloads: true });
ctx.setDefaultTimeout(20000);
const p = await ctx.newPage();
const errors = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

const shot = (name) => p.screenshot({ path: `${out}/import-${name}.png` });
const db = () => p.evaluate(() => JSON.parse(localStorage['gymo-db-v1']));
const toastText = async () => (await p.locator('.tst').allInnerTexts()).at(-1)?.replace(/\n/g, ' ');

async function login(phone) {
  await p.goto(`${BASE}/welcome`);
  await p.locator('form input[type=tel]:visible').fill(phone);
  await p.locator('form input[type=password]:visible').fill('gymo1234');
  await p.locator('form ion-button[type=submit]:visible').click();
  await p.waitForURL(/today|dashboard/);
}

const fileInput = () => p.locator('input[data-testid=import-file]');
async function openImport() {
  await p.goto(`${BASE}/owner/more/import`);
  await fileInput().waitFor({ state: 'attached' });
  await p.waitForTimeout(500);
}
async function choose(path) {
  await openImport();
  await fileInput().setInputFiles(path);
  await p.waitForTimeout(1300);
}

/** Prints what the import page shows: counts, how each column is read, the preview rows and the problems. */
async function state(label) {
  const texts = (sel) => p.locator(sel).allInnerTexts();
  console.log('\n#', label, '|', await toastText());
  console.log(' counts', (await texts('.import-counts:visible')).join().replace(/\n/g, ' '));
  const columns = await p.locator('ion-select:visible').evaluateAll((selects) =>
    selects.map((s) => `${s.label}=${s.shadowRoot.querySelector('.select-text')?.textContent}`));
  console.log(' cols', columns.join(' | '));
  console.log(' rows', (await texts('.import-preview ion-item')).map((x) => x.replace(/\n+/g, ' ')).join(' ; '));
  console.log(' problems', (await texts('ion-list:not(.import-preview) ion-item:visible h3')).join(' ; '));
}
const addAll = () => p.locator('ion-button:visible', { hasText: /^Add / }).click();

await login('09 123 456 789');
await p.goto(`${BASE}/owner/more`);
await p.waitForTimeout(700);
console.log('menu', (await p.locator('.nav-list ion-item:visible').allInnerTexts()).join(' | '));

// An Excel list with a title row, a total row, bad phones and dates, a duplicate and an existing member.
await choose(fixture('list.xlsx'));
await state('xlsx');
await shot('1-xlsx');
await p.locator('.import-preview').scrollIntoViewIfNeeded();
await p.waitForTimeout(300);
await shot('2-preview');
const paymentsBefore = (await db()).payments.length;
await addAll();
await p.waitForTimeout(1300);
console.log('\nimported |', await toastText());
await shot('3-imported');
const d = await db();
console.log('new', d.users.slice(-4).map((u) => [u.name, u.phone, u.membershipEnd?.slice(0, 10), u.createdAt.slice(0, 10)].join(',')),
  'payments unchanged', d.payments.length === paymentsBefore, '| Thiri', d.users.find((u) => u.id === 'u_thiri').name);

await choose(fixture('list.xlsx'));
await state('same file again');

await choose(fixture('noheader.csv'));
await state('no header, day first');
await p.locator('ion-segment-button:visible', { hasText: 'Month first' }).click();
await p.waitForTimeout(400);
await state('month first');

await choose(fixture('semi.csv'));
await state('utf-16 ; mdy burmese digits');

await choose(fixture('old.xls'));
console.log('\nold xls |', await toastText());

// A list pasted from a chat, in Burmese.
await openImport();
await p.locator('ion-textarea textarea:visible').fill(
  'အမည်\tဖုန်းနံပါတ်\tသက်တမ်းကုန်ရက်\nကိုကျော်\t၀၉ ၄၄၄ ၉၉၉ ၁၁၁\t၁၆ ဒီဇင်ဘာ ၂၀၂၇\nမမြ\t09444999222\t16 Dec 2027\n');
await p.locator('ion-button:visible', { hasText: 'Check list' }).click();
await p.waitForTimeout(1200);
await state('paste burmese');

// Change a column by hand.
await p.locator('ion-select:visible').nth(2).click();
await p.locator('ion-action-sheet button', { hasText: 'Not in my list' }).click();
await p.waitForTimeout(600);
await state('end column removed');

// The example file the page offers must import cleanly.
await openImport();
const download = p.waitForEvent('download');
await p.locator('ion-button:visible', { hasText: 'example' }).click();
const example = `${out}/import-example.csv`;
await (await download).saveAs(example);
await choose(example);
await state('our example');

await choose(fixture('big.xlsx'));
await state('1500 rows');
const started = Date.now();
await addAll();
await p.waitForTimeout(900);
console.log('big |', await toastText(), Date.now() - started, 'ms');

// Last day: a membership that ends today, bought at an earlier hour, still lets the member in.
await p.evaluate(() => {
  const k = 'gymo-db-v1';
  const data = JSON.parse(localStorage[k]);
  const today = new Date();
  today.setHours(0, 1, 0, 0);
  data.users.find((u) => u.id === 'u_paing').membershipEnd = today.toISOString();
  localStorage[k] = JSON.stringify(data);
});
await p.goto(`${BASE}/owner/members/u_paing`);
await p.waitForTimeout(900);
await p.locator('ion-button:visible', { hasText: 'Check in now' }).click();
await p.waitForTimeout(900);
console.log('\nlast day check-in |', await toastText());

// Burmese, light, 360px wide: nothing may stick out of the screen.
await p.evaluate(() => {
  const s = JSON.parse(localStorage['gymo-session']);
  s.state.theme = 'light';
  s.state.lang = 'my';
  localStorage['gymo-session'] = JSON.stringify(s);
});
await openImport();
await shot('4-my-empty');
await fileInput().setInputFiles(fixture('semi.csv'));
await p.waitForTimeout(3800);
await shot('5-my-file');
const overflow = await p.evaluate(() => [...document.querySelectorAll('.ion-page:not(.ion-page-hidden) *')]
  .filter((e) => e.getBoundingClientRect().right > 361 && !e.closest('ion-segment'))
  .slice(0, 3).map((e) => e.tagName + e.className));
console.log('overflow', overflow);

// A gym with no members yet.
await p.evaluate(() => {
  const k = 'gymo-db-v1';
  const data = JSON.parse(localStorage[k]);
  data.users = data.users.filter((u) => u.role !== 'member');
  localStorage[k] = JSON.stringify(data);
});
await p.goto(`${BASE}/owner/members`);
await p.waitForTimeout(1000);
await shot('6-no-members');

// Front-desk staff are sent away from the import page.
await p.evaluate(() => localStorage.clear());
await login('09 450 888 999');
await p.goto(`${BASE}/owner/more/import`);
await p.waitForTimeout(900);
console.log('staff ->', p.url());

console.log('ERRORS', errors);
await browser.close();
if (errors.length || overflow.length || !p.url().endsWith('/owner/dashboard')) process.exit(1);
