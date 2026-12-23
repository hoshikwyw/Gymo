// First-day checklist: a new gym sees it, steps tick as data appears, hide / reopen, the seed gym does not.
import { chromium } from 'playwright-core';
const BASE = process.env.GYM_URL ?? 'http://localhost:5197';
const errors = [];
const browser = await chromium.launch({ channel: 'chrome' });
const p = await (await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 })).newPage();
p.setDefaultTimeout(8000);
p.on('pageerror', (e) => errors.push(e.message));
p.on('console', (m) => m.type() === 'error' && !/status of 4\d\d|ERR_|fonts/.test(m.text()) && errors.push(m.text()));
const clean = (s) => s.replace(/\s+/g, ' ').trim();
const page = () => p.locator('ion-router-outlet .ion-page:not(.ion-page-hidden):visible').last();
const card = () => page().locator('.setup-card');
const cardText = async () => (await card().count()) ? clean(await card().innerText()) : '(no card)';

await p.goto(`${BASE}/welcome`); await p.waitForTimeout(800);
await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(1200);
// The seed gym (already running) gets no checklist.
await p.locator('form input[type=tel]').fill('09 123 456 789'); await p.locator('form input[type=password]').fill('gymo1234');
await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(2200);
console.log('seed gym card:', await cardText());
// ...unless its owner saw it unfinished before: then the "all set" message.
const seedGym = await p.evaluate(() => JSON.parse(localStorage.getItem('gymo-session')).state.gymId);
await p.evaluate((g) => localStorage.setItem('gymo-setup', JSON.stringify({ state: { hidden: {}, started: { [g]: true } }, version: 1 })), seedGym);
await p.reload(); await p.waitForTimeout(2200);
console.log('seed gym after started:', await cardText());
await card().scrollIntoViewIfNeeded(); await p.screenshot({ path: 'audit/setup-done.png' });
await card().locator('ion-button').click(); await p.waitForTimeout(600);
console.log('after Done:', await cardText());

// A brand-new gym.
await p.evaluate(() => localStorage.removeItem('gymo-session')); await p.goto(`${BASE}/welcome`); await p.waitForTimeout(1500);
console.log('at:', new URL(p.url()).pathname, await p.locator('ion-segment-button').count());
await p.locator('.welcome-sheet ion-segment-button').nth(2).click(); await p.waitForTimeout(500);
const inputs = p.locator('form input');
await inputs.nth(0).fill('Iron Lotus Gym'); await inputs.nth(1).fill('Ko Min');
await p.locator('form input[type=tel]').fill('09 777 888 999'); await p.locator('form input[type=password]').fill('gymo1234');
await p.locator('form ion-button[type=submit]').click(); await p.waitForTimeout(2500);
console.log('new gym:', new URL(p.url()).pathname, '|', await cardText());
await p.screenshot({ path: 'audit/setup-new.png' });

// Step 1 opens the gym details; saving an address ticks it.
await card().locator('ion-item').first().click(); await p.waitForTimeout(900);
const modal = p.locator('ion-modal.show-modal');
await modal.locator('ion-input').nth(1).locator('input').fill('No. 12, Pyay Road, Yangon');
await modal.locator('ion-toolbar ion-buttons[slot=end] ion-button').click(); await p.waitForTimeout(1500);
console.log('after address:', await cardText());

// Step 3 goes to Members.
await card().locator('ion-item').nth(2).click(); await p.waitForTimeout(1200);
console.log('members step →', new URL(p.url()).pathname);
await p.locator('ion-tab-button[tab=dashboard]').click(); await p.waitForTimeout(1200);

// Hide, then reopen from More.
await card().locator('.setup-head ion-button').click(); await p.waitForTimeout(800);
console.log('toast:', clean(await p.locator('body').innerText()).match(/Checklist hidden[^.]*\./)?.[0]);
console.log('after hide:', await cardText());
await p.locator('ion-tab-button[tab=more]').click(); await p.waitForTimeout(1400);
const row = page().locator('ion-item', { hasText: 'Get your gym ready' });
console.log('More row:', clean(await row.innerText()));
await row.click(); await p.waitForTimeout(1400);
console.log('reopened:', new URL(p.url()).pathname, '|', (await cardText()).slice(0, 60));
// Remembered after a reload.
await p.reload(); await p.waitForTimeout(2200);
console.log('after reload:', (await cardText()).slice(0, 60));

// Burmese and light theme.
await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('gymo-session')); s.state.lang = 'my'; s.state.theme = 'light'; localStorage.setItem('gymo-session', JSON.stringify(s)); });
await p.goto(`${BASE}/owner/dashboard`); await p.waitForTimeout(2200);
console.log('my:', (await cardText()).slice(0, 120));
await card().scrollIntoViewIfNeeded(); await p.screenshot({ path: 'audit/setup-my-light.png' });
const over = await p.evaluate(() => [...document.querySelectorAll('.setup-card *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible').map((e) => e.tagName + '.' + e.className + ' ' + e.scrollWidth + '/' + e.clientWidth));
console.log('overflow:', over);
console.log('ERRORS', errors);
await browser.close();
if (errors.length) process.exit(1);
