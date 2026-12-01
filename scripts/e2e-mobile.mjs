import { createRequire } from 'node:module'; const { chromium, devices } = createRequire(import.meta.url)('playwright');
import { spawn } from 'node:child_process';
/**
 * Mobile device sweep (Chromium device emulation: iPhone SE/14/14 Pro Max, Pixel 7, Galaxy S9+, iPad Mini).
 * Checks: no horizontal scrolling, key buttons fully on screen, swipe-to-unlock, passcode keypad, buying with a
 * real swipe-up, every MVP app. Run after `npm run build`: `npm run e2e:mobile` → screenshots/mobile/.
 * Note: this emulates screen size, touch and user agent; it does not run Safari's WebKit engine.
 */
import { mkdirSync } from 'node:fs';
const OUT = process.argv[2] ?? 'screenshots/mobile';
mkdirSync(OUT, { recursive: true });
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4332', '--strictPort'], { stdio: 'pipe' });
await new Promise((r) => server.stdout.on('data', (d) => String(d).includes('4332') && r()));
const proxy = process.env.https_proxy || process.env.HTTPS_PROXY;
const b = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {});
const B = 'http://localhost:4332/';
const problems = [];
const overflow = async (p, where, name) => {
  const o = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth }));
  if (o.sw > o.w + 1) problems.push(`${name}: horizontal scroll on ${where} (${o.sw} > ${o.w})`);
};
const inView = async (p, loc, what, name) => {
  const bb = await loc.boundingBox(); const vp = p.viewportSize();
  if (!bb || bb.y < 0 || bb.y + bb.height > vp.height + 1 || bb.x < 0 || bb.x + bb.width > vp.width + 1) problems.push(`${name}: "${what}" not fully visible (${JSON.stringify(bb)})`);
};
for (const name of ['iPhone SE', 'iPhone 14', 'iPhone 14 Pro Max', 'Pixel 7', 'Galaxy S9+', 'iPad Mini']) {
  const ctx = await b.newContext({ ...devices[name] });
  const p = await ctx.newPage();
  const slug = name.replace(/\W+/g, '-').toLowerCase();
  try {
    await p.goto(B); await p.waitForTimeout(800); await overflow(p, 'website', name);
    await p.goto(B + 'play/'); await p.waitForTimeout(1200); await overflow(p, 'lock screen', name);
    // swipe up on the lock screen with touch-like pointer drag
    const vp = p.viewportSize();
    await p.mouse.move(vp.width / 2, vp.height * 0.85); await p.mouse.down(); await p.mouse.move(vp.width / 2, vp.height * 0.3, { steps: 8 }); await p.mouse.up();
    await p.getByRole('button', { name: 'Become a Citizen' }).waitFor({ timeout: 8000 });
    await overflow(p, 'title', name);
    await inView(p, p.getByRole('button', { name: 'Become a Citizen' }), 'Become a Citizen', name);
    await p.screenshot({ path: `${OUT}/m-${slug}-title.png` });
    // passcode keypad (online sign-in UI only; nothing is submitted)
    await p.getByRole('button', { name: 'Sign In' }).click();
    await p.getByLabel('Email').waitFor({ timeout: 10000 });
    await p.getByLabel('Email').fill('test@example.com');
    await p.getByRole('button', { name: 'Continue' }).click();
    await p.getByRole('heading', { name: 'Enter Passcode' }).waitFor();
    for (const k of ['1', '0', 'Delete']) await inView(p, p.getByRole('button', { name: k, exact: true }), `keypad ${k}`, name);
    await p.screenshot({ path: `${OUT}/m-${slug}-passcode.png` });
    // offline demo: onboarding → Robin U → order ticket
    await ctx.clearCookies();
    await p.evaluate(() => localStorage.clear());
    await p.goto(B + 'play/'); await p.waitForTimeout(1000); await p.keyboard.press('Enter');
    await p.getByRole('button', { name: /offline demo/ }).click();
    await p.getByLabel('Display name').fill('Mobile Mogul');
    await p.getByRole('button', { name: 'Issue my Citizen ID' }).click();
    await p.getByRole('button', { name: 'Enter Jottonia' }).click();
    await p.waitForTimeout(600);
    await overflow(p, 'home', name);
    await p.screenshot({ path: `${OUT}/m-${slug}-home.png` });
    await p.evaluate(() => { location.hash = '#/app/robinu/stock/PXVT'; });
    await p.getByRole('heading', { name: 'Pixelvault Systems' }).waitFor();
    await overflow(p, 'stock page', name);
    await inView(p, p.locator('.rh-bottom .rh-cta'), 'Buy button', name);
    await p.locator('.rh-bottom .rh-cta').click();
    await p.getByLabel('Shares').fill('3');
    await p.waitForTimeout(450); // ticket slide-in animation
    await inView(p, p.getByRole('button', { name: 'Review order' }), 'Review order', name);
    await p.getByRole('button', { name: 'Review order' }).click();
    await p.waitForTimeout(300);
    await inView(p, p.getByRole('button', { name: /Submit order/ }), 'swipe knob', name);
    // real swipe-up on the knob
    const kb = await p.getByRole('button', { name: /Submit order/ }).boundingBox();
    await p.mouse.move(kb.x + kb.width / 2, kb.y + kb.height / 2); await p.mouse.down();
    await p.mouse.move(kb.x + kb.width / 2, kb.y - 90, { steps: 6 }); await p.mouse.up();
    await p.getByRole('heading', { name: 'Order filled' }).waitFor({ timeout: 8000 });
    await p.screenshot({ path: `${OUT}/m-${slug}-filled.png` });
    for (const app of ['times', 'jotazon', 'richlist', 'bank', 'settings']) {
      await p.evaluate((a) => { location.hash = `#/app/${a}`; }, app); await p.waitForTimeout(700); await overflow(p, app, name);
    }
    console.log(`✓ ${name}`);
  } catch (e) { problems.push(`${name}: ${e.message.split('\n')[0]}`); console.log(`✗ ${name}`); await p.screenshot({ path: `${OUT}/m-${slug}-error.png` }); }
  await ctx.close();
}
await b.close(); server.kill();
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'ALL DEVICES OK');
process.exit(problems.length ? 1 : 0);
