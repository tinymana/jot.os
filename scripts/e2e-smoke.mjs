/**
 * End-to-end smoke test of the vertical-slice loop + screenshots.
 * Usage: npm run build && npm run e2e   (uses the pre-installed Playwright/Chromium; set BASE_URL to skip the built-in server)
 */
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const OUT = 'screenshots';
mkdirSync(OUT, { recursive: true });

let server;
let BASE = process.env.BASE_URL;
if (!BASE) {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4319', '--strictPort'], { stdio: 'pipe' });
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('preview server did not start')), 20000);
    server.stdout.on('data', (d) => { if (String(d).includes('4319')) { clearTimeout(t); res(); } });
  });
  BASE = 'http://localhost:4319/';
}

const errors = [];
const results = [];
let current;
const step = async (name, fn) => {
  try { await fn(); results.push(`✓ ${name}`); } catch (e) {
    results.push(`✗ ${name}: ${e.message.split('\n').slice(0, 3).join(' | ')}`);
    await current?.screenshot({ path: `${OUT}/FAILED.png` }).catch(() => {});
    if (process.env.DEBUG) console.log(current.url(), await current.getByRole('button', { name: /Gold/ }).count(), await current.locator('button', { hasText: '24-Karat' }).count(), (await current.locator('body').ariaSnapshot()).slice(0, 1200));
    if (process.env.DEBUG) console.log(await current?.evaluate(() => [...document.querySelectorAll('[inert],[aria-hidden="true"]:not(svg):not(span)')].map((e) => `${e.tagName}.${e.className} inert=${e.getAttribute('inert')} hidden=${e.getAttribute('aria-hidden')} text=${e.textContent.slice(0, 60)}`).join('\n')));
    throw e;
  }
};
/** Fail if any <img> on the page is broken (regression: splash art 404'd on GitHub Pages). */
const assertImagesLoaded = async (page) => {
  await page.waitForFunction(() => [...document.images].every((i) => i.complete), null, { timeout: 15000 });
  const broken = await page.evaluate(() => [...document.images].filter((i) => i.naturalWidth === 0).map((i) => i.currentSrc || i.src));
  if (broken.length) throw new Error(`broken images: ${broken.join(', ')}`);
};
const shot = async (page, name) => { await page.waitForTimeout(400); await page.screenshot({ path: `${OUT}/${name}.png` }); };

const proxy = process.env.https_proxy || process.env.HTTPS_PROXY;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {});
try {
  // ---------------- phone
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  const page = await ctx.newPage();
  current = page;
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)/.test(m.text())) errors.push(`console: ${m.text()}`); });

  await step('start screen renders (art loads) and opens with a swipe up / Enter', async () => {
    await page.goto(`${BASE}play/`);
    const start = page.getByRole('button', { name: /lock screen|tap to begin/ });
    await start.waitFor();
    await assertImagesLoaded(page);
    await shot(page, '01-start-screen');
    const box = await start.boundingBox();
    const x = box.x + box.width / 2;
    await page.mouse.move(x, box.y + box.height * 0.85);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(x, box.y + box.height * (0.85 - i * 0.06));
    await page.mouse.up();
    if (await start.isVisible().catch(() => false)) await page.keyboard.press('Enter');
    await start.waitFor({ state: 'detached', timeout: 3000 });
  });
  await step('title screen', async () => {
    await page.getByRole('button', { name: 'Become a Citizen' }).waitFor();
    await shot(page, '02-title');
    await page.getByRole('button', { name: /offline demo/ }).click();
  });
  await step('onboarding issues a citizen with Ꞩ1,000,000', async () => {
    await page.getByLabel('Display name').fill('Baron Bullion');
    await page.getByRole('button', { name: 'Issue my Citizen ID' }).click();
    await page.getByRole('heading', { name: 'Welcome, Citizen.' }).waitFor();
    await shot(page, '03-citizen-id');
    await page.getByRole('button', { name: 'Enter Jottonia' }).click();
  });
  await step('home screen with widgets', async () => {
    await page.getByRole('button', { name: /Net worth Ꞩ1,000,000\.00/ }).waitFor();
    await shot(page, '04-home');
  });
  let ticker;
  await step('read a news story', async () => {
    await page.getByRole('button', { name: /^Jottonia Times/ }).click();
    await page.getByRole('heading', { name: 'The Jottonia Times' }).waitFor();
    await shot(page, '05-times');
    const withTicker = page.locator('[data-app="times"] .row').filter({ hasText: /(ago|now) · [A-Z]{4}/ }).first();
    await withTicker.click();
    await page.getByRole('heading', { name: 'Securities in this story' }).waitFor();
    await shot(page, '06-article');
    const tradeBtn = page.locator('[data-app="times"] .row').filter({ hasText: 'Trade ›' }).first();
    ticker = (await tradeBtn.locator('strong').textContent()).trim();
    await tradeBtn.click();
  });
  await step('trade on Robin U via deep link from the story', async () => {
    await page.waitForURL(new RegExp(`/app/robinu/stock/${ticker}`));
    await page.locator('[data-app="robinu"]').getByRole('button', { name: 'Buy', exact: true }).click();
    await page.getByRole('dialog').getByLabel('Shares').fill('100');
    await shot(page, '07-order-preview');
    await page.getByRole('button', { name: 'Review order' }).click();
    await shot(page, '07b-order-review');
    await page.getByRole('button', { name: /Submit order/ }).press('Enter'); // keyboard path of swipe-up-to-submit
    await page.getByRole('heading', { name: 'Order filled' }).waitFor();
    await shot(page, '08-order-filled');
    await page.getByRole('button', { name: 'Done' }).click();
    await page.locator('[data-app="robinu"] .app-scroll').evaluate((el) => { el.scrollTop = 0; });
    await page.waitForTimeout(3500); // let the fill banner clear
    await shot(page, '09-stock-detail');
    await page.evaluate(() => { location.hash = '#/app/robinu'; });
    await page.getByRole('heading', { name: 'Investing' }).waitFor();
    await page.getByRole('heading', { name: 'Stocks' }).waitFor();
    await shot(page, '09b-robinu-home');
    await page.evaluate((t) => { location.hash = `#/app/robinu/stock/${t}`; }, ticker);
    await page.locator('[data-app="robinu"]').getByRole('button', { name: 'Trade', exact: true }).waitFor();
    // limit order: place, see it listed, cancel it
    await page.locator('[data-app="robinu"]').getByRole('button', { name: 'Trade', exact: true }).click();
    await page.getByRole('button', { name: 'Buy', exact: true }).click();
    await page.getByLabel('Order type').selectOption('limit');
    await page.getByLabel('Shares').fill('5');
    await page.getByLabel('Limit price').fill('1.00');
    await page.getByRole('button', { name: 'Review order' }).click();
    await page.getByRole('button', { name: /Submit order/ }).press('Enter');
    await page.getByRole('heading', { name: 'Order placed' }).waitFor();
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('heading', { name: 'Your orders' }).waitFor();
    await page.getByRole('button', { name: /^Cancel Limit buy 5/ }).click();
    await page.getByRole('heading', { name: 'Your orders' }).waitFor({ state: 'detached' });
  });
  await step('buy a gold chain on Jotazon', async () => {
    await page.getByRole('button', { name: 'Home' }).click();
    await page.getByRole('button', { name: /^Jotazon/ }).click();
    await page.getByRole('button', { name: /^24-Karat Gold Chain,/ }).click();
    await page.getByRole('button', { name: /Buy for Ꞩ12,500/ }).click();
    await page.getByText(/Delivered! \+50 fame/).waitFor();
    await shot(page, '10-gold-chain');
    await page.keyboard.press('Escape');
  });
  await step('fame and net worth changed; rich list shows the citizen', async () => {
    await page.getByRole('button', { name: 'Home' }).click();
    const widget = page.getByRole('button', { name: /^Net worth/ });
    const label = await widget.getAttribute('aria-label');
    if (/Ꞩ1,000,000\.00/.test(label)) throw new Error(`net worth did not change: ${label}`);
    await page.locator('.phone').getByText('Fame 50').first().waitFor();
    await page.getByRole('button', { name: /^Rich List/ }).click();
    await page.getByText('Baron Bullion (you)').waitFor();
    await page.getByText('DEMO RIVAL').first().waitFor();
    await page.locator('.div-card .div-badge').getByText('Bronze').waitFor(); // division card
    await shot(page, '11-rich-list');
    await page.locator('[data-app="richlist"] .board-row').filter({ hasText: 'DEMO RIVAL' }).first().click();
    await page.getByRole('heading', { name: 'This round' }).waitFor(); // a rival's Citizen ID
    await page.getByRole('heading', { name: 'Biggest holdings' }).waitFor();
    await shot(page, '11b-citizen-profile');
  });
  await step('bank statement audits the ledger', async () => {
    await page.getByRole('button', { name: 'Home' }).click();
    await page.getByRole('button', { name: /^Bank of Jottonia/ }).click();
    await page.getByText('Ledger audited & balanced').waitFor();
    await shot(page, '12-bank');
  });
  await step('notification center + app switcher', async () => {
    await page.getByRole('button', { name: /Notification center/ }).click();
    await page.getByText(/Order filled/).first().waitFor();
    await shot(page, '13-notifications');
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('button', { name: 'Open apps' }).click();
    await page.getByRole('button', { name: 'Switch to Robin U' }).waitFor();
    await shot(page, '14-switcher');
    await page.getByRole('button', { name: 'Switch to Robin U' }).click();
    await page.locator('[data-app="robinu"]').getByRole('button', { name: 'Trade', exact: true }).waitFor(); // state preserved: still on stock page
  });
  await step('Back from a resumed inner screen stays in the app', async () => {
    const rh = page.locator('[data-app="robinu"]');
    await page.getByRole('button', { name: 'Home', exact: true }).click();
    await page.getByRole('button', { name: /^Robin U/ }).first().click();
    await rh.getByRole('button', { name: 'Trade', exact: true }).waitFor(); // resumed on the stock page
    await page.locator('.navbar').getByRole('button', { name: 'Back' }).click();
    await rh.getByText('Buying power').waitFor(); // Robin U home, not the phone home screen
    if (!(await page.evaluate(() => location.hash)).match(/^#\/app\/robinu$/)) throw new Error('expected Robin U home, got ' + await page.evaluate(() => location.hash));
    // Same again with the phone's own back gesture (browser history): must also land on Robin U home first.
    await rh.getByRole('button', { name: 'Browse all listings' }).click();
    await page.waitForFunction(() => location.hash === '#/app/robinu/markets');
    await page.getByRole('button', { name: 'Home', exact: true }).click();
    await page.getByRole('button', { name: /^Robin U/ }).first().click();
    await page.waitForFunction(() => location.hash === '#/app/robinu/markets');
    await page.goBack();
    await page.waitForFunction(() => location.hash === '#/app/robinu');
    await page.goBack();
    await page.waitForFunction(() => location.hash === '#/');
  });
  await step('progress persists across reload', async () => {
    await page.reload();
    await page.getByRole('button', { name: /lock screen|tap to begin/ }).waitFor();
    await page.keyboard.press('Enter');
    await page.locator('.phone').getByText('Fame 50').first().waitFor({ timeout: 5000 }).catch(async () => {
      await page.getByRole('button', { name: 'Home' }).click();
      await page.locator('.phone').getByText('Fame 50').first().waitFor();
    });
  });
  await step('custom photo wallpaper (device-local)', async () => {
    await page.goto(`${BASE}play/#/app/settings`);
    await page.locator('input[data-wallpaper-input]').setInputFiles('public/art/jottonia-panorama.webp');
    await page.getByText('Your photo is now your wallpaper.').waitFor();
    await page.getByRole('button', { name: 'Home' }).click();
    const bg = await page.locator('.screen-inner').evaluate((el) => getComputedStyle(el).backgroundImage);
    if (!bg.startsWith('url("data:image/jpeg')) throw new Error(`wallpaper not applied: ${bg.slice(0, 60)}`);
    await shot(page, '16-custom-wallpaper');
  });
  await step('credits honour the original creator', async () => {
    await page.goto(`${BASE}play/#/app/settings`);
    const c = page.getByText('Jahn Otto Andersen');
    await c.scrollIntoViewIfNeeded();
    await c.waitFor();
    await shot(page, '16b-credits');
    await page.getByRole('button', { name: /The Man Who Drew the Map/ }).click();
    await page.getByRole('heading', { name: 'The Man Who Drew the Map' }).waitFor();
    await shot(page, '16c-andersen-feature');
  });
  await step('settings & demo season rollover archives results', async () => {
    await page.goto(`${BASE}play/#/app/settings`); // same document: hash navigation, no splash
    await page.getByRole('button', { name: /End this round now/ }).click();
    await page.getByRole('button', { name: 'End round' }).click();
    const recap = page.getByRole('dialog', { name: /Round Champion|#\d+ of \d+/ });
    await recap.waitFor({ timeout: 10000 });
    await recap.getByText('Biggest splurge').waitFor();
    await recap.getByText("THE REPUBLIC'S HONOURS").waitFor();
    await shot(page, '17-season-recap');
    await recap.getByRole('button', { name: 'See the Hall of Fame' }).click();
    await page.getByText('Round honours').waitFor();
    await page.getByText('Hall of Fame · your rounds').waitFor();
    await page.getByText(/Collection: 24-Karat Gold Chain/).waitFor();
    await shot(page, '15-archive');
    await page.goto(`${BASE}play/#/app/richlist/alltime`);
    await page.getByRole('heading', { name: 'Top 100 All-Time BallerJottonians' }).waitFor();
    await shot(page, '18-all-time');
  });
  await ctx.close();

  // ---------------- desktop
  const desk = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const dp = await desk.newPage();
  current = dp;
  dp.on('pageerror', (e) => errors.push(`desktop pageerror: ${e.message}`));
  await step('desktop layout with companion panels', async () => {
    await dp.goto(`${BASE}play/`);
    await dp.getByRole('button', { name: /lock screen|tap to begin/ }).waitFor();
    await dp.keyboard.press('Enter');
    await dp.getByRole('button', { name: /offline demo/ }).click();
    await dp.getByLabel('Display name').fill('Desk Tycoon');
    await dp.getByRole('button', { name: 'Issue my Citizen ID' }).click();
    await dp.getByRole('button', { name: 'Enter Jottonia' }).click();
    await dp.getByRole('complementary', { name: 'Market tape' }).waitFor();
    await dp.goto(`${BASE}play/#/app/robinu/stock/PXVT`);
    await dp.getByRole('heading', { name: 'Pixelvault Systems' }).waitFor();
    await dp.getByText('IT Services').waitFor();
    await dp.getByRole('heading', { name: 'Fundamentals' }).waitFor();
    await dp.getByRole('heading', { name: 'Key statistics' }).waitFor();
    await dp.screenshot({ path: `${OUT}/20-desktop-stock.png` });
    await dp.goto(`${BASE}play/#/app/robinu/markets/utilities`);
    await dp.getByText(/\d+ compan(y|ies)/).first().waitFor();
    await dp.locator('.phone').getByLabel('Sort by').selectOption('gainers');
    await dp.screenshot({ path: `${OUT}/21-desktop-markets.png` });
  });
  await step('website renders with dev notes and play link', async () => {
    await dp.goto(BASE);
    await dp.getByRole('heading', { name: /Become somebody/ }).waitFor();
    await dp.evaluate(() => document.querySelectorAll('img[loading=lazy]').forEach((i) => { i.loading = 'eager'; }));
    await assertImagesLoaded(dp);
    await dp.screenshot({ path: `${OUT}/30-site-desktop.png` });
    await dp.getByRole('link', { name: /Phase 0 & the first playable slice/ }).click();
    await dp.getByRole('heading', { name: 'What shipped' }).waitFor();
    await dp.screenshot({ path: `${OUT}/31-site-devnote.png` });
  });
  await desk.close();
  const mob = await browser.newContext({ ...devices['iPhone 13'] });
  const mp = await mob.newPage();
  await step('website on mobile', async () => {
    await mp.goto(BASE);
    await mp.getByRole('link', { name: 'Play the demo' }).waitFor();
    await mp.screenshot({ path: `${OUT}/32-site-mobile.png`, fullPage: true });
  });
} catch {
  // reported below
} finally {
  await browser.close();
  server?.kill();
}

console.log(results.join('\n'));
if (errors.length) console.log(`\nBrowser errors:\n${errors.join('\n')}`);
const failed = results.some((r) => r.startsWith('✗')) || errors.length > 0;
console.log(failed ? '\nE2E: FAILED' : `\nE2E: PASSED (${results.length} steps)`);
process.exit(failed ? 1 : 0);
