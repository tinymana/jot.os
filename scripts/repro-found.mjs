/**
 * LIVE regression check: a guest citizen founds a company, sees the "listing" screen, goes Back to Robin U, and the
 * company appears after the next tick. Prints any page errors. Creates real rows on the live server, so clean up after:
 * see docs/TESTING.md ("Founding a company").
 * Usage: npm run build && TICK=ZZRQ CONAME="Zzyx Check Co" node scripts/repro-found.mjs
 */
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const URL = 'https://epvpekylasvxoipxyvku.supabase.co', KEY = 'sb_publishable_TLoH_YF1GCoDR4ts-hPLnQ_N12xZ-YT';
const OUT = process.env.OUT ?? 'screenshots';
const sess = await (await fetch(`${URL}/auth/v1/signup`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ data: {} }) })).json();
console.log('USER', sess.user.id);
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4321', '--strictPort'], { stdio: 'pipe' });
await new Promise((res) => server.stdout.on('data', (d) => { if (String(d).includes('4321')) res(); }));
const proxy = process.env.https_proxy || process.env.HTTPS_PROXY;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {});
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
await ctx.addInitScript(([s]) => { localStorage.setItem('jotos.auth', s); localStorage.setItem('jotos.pref.splash', '"off"'); localStorage.setItem('jotos.pref.mode', '"online"'); }, [JSON.stringify(sess)]);
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', e.message, '\n', (e.stack || '').split('\n').slice(0, 6).join('\n')));
p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 300)); });
try {
  await p.goto('http://localhost:4321/play/');
  await p.getByRole('heading', { name: 'Who are you going to be?' }).waitFor({ timeout: 30000 });
  await p.getByLabel('Display name').fill(`Online Repro ${Date.now() % 1000}`);
  await p.getByRole('button', { name: 'Issue my Citizen ID' }).click();
  await p.getByRole('button', { name: 'Enter Jottonia' }).click({ timeout: 20000 });
  await p.getByRole('button', { name: /^Robin U/ }).first().click();
  const rh = p.locator('[data-app="robinu"]');
  await rh.getByRole('button', { name: /Start a company/ }).click();
  await p.getByLabel('Company name').fill(process.env.CONAME ?? 'Zzyx Repro Works');
  await p.getByLabel('Ticker').fill(process.env.TICK ?? 'ZZRX');
  await rh.getByRole('button', { name: /^(Found|Incorporate|List|Start)/ }).last().click();
  await p.waitForFunction(() => /stock\//.test(location.hash), null, { timeout: 20000 });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: `${OUT}/repro-1-stock.png` });
  console.log('HASH', await p.evaluate(() => location.hash), 'ROOTLEN', await p.evaluate(() => document.getElementById('root')?.innerHTML.length));
  await p.locator('.navbar').getByRole('button', { name: 'Back' }).click();
  await p.waitForTimeout(2000);
  await p.screenshot({ path: `${OUT}/repro-2-back.png` });
  console.log('HASH', await p.evaluate(() => location.hash), 'ROOTLEN', await p.evaluate(() => document.getElementById('root')?.innerHTML.length));
  await p.waitForTimeout(65000); // across a tick
  await p.screenshot({ path: `${OUT}/repro-3-later.png` });
  console.log('HASH', await p.evaluate(() => location.hash), 'ROOTLEN', await p.evaluate(() => document.getElementById('root')?.innerHTML.length));
} catch (e) { console.log('FAIL', e.message.split('\n')[0]); await p.screenshot({ path: `${OUT}/repro-fail.png` }); }
await browser.close(); server.kill();
