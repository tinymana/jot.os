// LIVE debugging aid (creates a guest citizen; delete it afterwards, see docs/TESTING.md). Runs the game as a guest, with jotos_me patched to look like a given citizen (positions, items, settings, notifications).
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const URL = 'https://epvpekylasvxoipxyvku.supabase.co', KEY = 'sb_publishable_TLoH_YF1GCoDR4ts-hPLnQ_N12xZ-YT';
const OUT = process.env.OUT ?? 'screenshots';
const patch = JSON.parse(readFileSync(process.env.PATCH, 'utf8'));
const sess = await (await fetch(`${URL}/auth/v1/signup`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ data: {} }) })).json();
console.log('USER', sess.user.id);
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4322', '--strictPort'], { stdio: 'pipe' });
await new Promise((res) => server.stdout.on('data', (d) => { if (String(d).includes('4322')) res(); }));
const proxy = process.env.https_proxy || process.env.HTTPS_PROXY;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {});
const ctx = await browser.newContext({ ...devices['iPhone 13'] });
await ctx.addInitScript(([s]) => { localStorage.setItem('jotos.auth', s); localStorage.setItem('jotos.pref.splash', '"off"'); localStorage.setItem('jotos.pref.mode', '"online"'); }, [JSON.stringify(sess)]);
let patching = false;
await ctx.route('**/rest/v1/rpc/jotos_me', async (route) => {
  const res = await route.fetch(); const j = await res.json();
  if (patching && j?.profile) {
    j.positions = patch.positions; j.inventory = patch.inventory; j.notifications = patch.notifications;
    Object.assign(j.profile, patch.profile); Object.assign(j.account, patch.account);
  }
  await route.fulfill({ response: res, json: j });
});
const p = await ctx.newPage();
p.on('pageerror', (e) => console.log('PAGEERROR', e.message, '\n', (e.stack || '').split('\n').slice(0, 5).join('\n')));
p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE', m.text().slice(0, 400)); });
const len = () => p.evaluate(() => document.getElementById('root')?.innerHTML.length);
try {
  await p.goto('http://localhost:4322/play/');
  await p.getByRole('heading', { name: 'Who are you going to be?' }).waitFor({ timeout: 30000 });
  await p.getByLabel('Display name').fill(`Online Repro ${Date.now() % 1000}`);
  await p.getByRole('button', { name: 'Issue my Citizen ID' }).click();
  await p.getByRole('button', { name: 'Enter Jottonia' }).click({ timeout: 20000 });
  if (process.env.WAITFLAG) {
    const { existsSync } = await import('node:fs');
    await p.evaluate((t) => { location.hash = `/app/robinu/stock/${t}`; }, process.env.VIEW ?? 'ZZRV');
    await p.waitForTimeout(4000);
    await p.evaluate(() => { location.hash = '/app/richlist'; }); await p.waitForTimeout(3000);
    await p.evaluate(() => { location.hash = '/'; }); await p.waitForTimeout(1000);
    console.log('READY (waiting for flag)', await len());
    while (!existsSync(process.env.WAITFLAG)) await p.waitForTimeout(1000);
    await p.waitForTimeout(2000);
    for (const h of ['/app/richlist', '/', '/app/robinu', '/app/robinu/markets', '/app/times', '/']) {
      await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(3500);
      const snag = await p.getByText(/hit a snag|Something went wrong/).count();
      console.log('AFTER-DELETE', h, await len(), snag ? 'SNAG-CARD' : '');
    }
    await p.screenshot({ path: `${OUT}/mock-after-delete.png` });
    throw new Error('done');
  }
  patching = true;
  await p.reload();
  await p.waitForTimeout(6000);
  console.log('HOME', await len()); await p.screenshot({ path: `${OUT}/mock-1-home.png` });
  await p.getByRole('button', { name: /Notification center/ }).click();
  await p.waitForTimeout(800);
  await p.getByText('You climbed to #4').click();
  await p.waitForTimeout(3000);
  console.log('AFTER-TAP', await p.evaluate(() => location.hash), await len()); await p.screenshot({ path: `${OUT}/mock-2-richlist.png` });
} catch (e) { console.log('FAIL', e.message.split('\n')[0]); await p.screenshot({ path: `${OUT}/mock-fail.png` }); }
await browser.close(); server.kill();
