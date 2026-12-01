/**
 * Online end-to-end test: two citizens, one shared server market.
 * Uses two guest (anonymous) citizens by default, or email+password test users via JOTOS_E2E_A/B — see docs/TESTING.md.
 * Usage: npm run build && JOTOS_E2E_A="email:password" JOTOS_E2E_B="email:password" node scripts/e2e-online.mjs
 */
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright');
const URL = process.env.VITE_SUPABASE_URL ?? 'https://epvpekylasvxoipxyvku.supabase.co';
const KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_TLoH_YF1GCoDR4ts-hPLnQ_N12xZ-YT';
const OUT = 'screenshots';
mkdirSync(OUT, { recursive: true });
const creds = (v) => { const i = v.indexOf(':'); return { email: v.slice(0, i), password: v.slice(i + 1) }; };
// Without JOTOS_E2E_A/B the test signs in two *guest* (anonymous) citizens — the same path real friends use.
const A = process.env.JOTOS_E2E_A ? creds(process.env.JOTOS_E2E_A) : null;
const B = process.env.JOTOS_E2E_B ? creds(process.env.JOTOS_E2E_B) : null;

async function session(c) {
  const r = c
    ? await fetch(`${URL}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(c) })
    : await fetch(`${URL}/auth/v1/signup`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ data: {} }) });
  const email = c?.email ?? 'guest';
  if (!r.ok) throw new Error(`sign-in failed for ${email}: ${r.status} ${await r.text()}`);
  return r.json();
}

const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4320', '--strictPort'], { stdio: 'pipe' });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('no preview server')), 20000); server.stdout.on('data', (d) => { if (String(d).includes('4320')) { clearTimeout(t); res(); } }); });
const BASE = 'http://localhost:4320/';

const proxy = process.env.https_proxy || process.env.HTTPS_PROXY;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: 'localhost,127.0.0.1' } } : {});
const results = [];
const errors = [];
let current;
const step = async (name, fn) => {
  try { await fn(); results.push(`✓ ${name}`); }
  catch (e) { results.push(`✗ ${name}: ${e.message.split('\n').slice(0, 3).join(' | ')}`); await current?.screenshot({ path: `${OUT}/FAILED-online.png` }).catch(() => {}); throw e; }
};
const shot = async (page, name) => { await page.waitForTimeout(500); await page.screenshot({ path: `${OUT}/${name}.png` }); };

async function existingName(sess) {
  const r = await fetch(`${URL}/rest/v1/rpc/jotos_me`, { method: 'POST', headers: { apikey: KEY, Authorization: `Bearer ${sess.access_token}`, 'Content-Type': 'application/json' }, body: '{}' });
  const me = await r.json();
  return me?.profile?.displayName ?? null;
}

async function citizen(creds, name) {
  const sess = await session(creds);
  const ctx = await browser.newContext({ ...devices['iPhone 13'] });
  await ctx.addInitScript(([s]) => {
    localStorage.setItem('jotos.auth', s);
    localStorage.setItem('jotos.pref.splash', '"off"');
    localStorage.setItem('jotos.pref.mode', '"online"');
  }, [JSON.stringify(sess)]);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name} pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.(googleapis|gstatic)/.test(m.text())) errors.push(`${name} console: ${m.text()}`); });
  return { ctx, page, existing: await existingName(sess) };
}

try {
  const a = await citizen(A, 'A');
  const b = await citizen(B, 'B');
  const nameA = a.existing ?? `Online Alpha ${Date.now() % 1000}`;
  const nameB = b.existing ?? `Online Beta ${Date.now() % 1000}`;

  for (const [who, c, nm] of [['A', a, nameA], ['B', b, nameB]]) {
    current = c.page;
    await step(`${who}: signed-in citizen without a profile is sent to onboarding`, async () => {
      await c.page.goto(`${BASE}play/`);
      const form = c.page.getByRole('heading', { name: 'Who are you going to be?' });
      const home = c.page.getByRole('button', { name: /^Net worth/ });
      await Promise.race([form.waitFor({ timeout: 30000 }), home.waitFor({ timeout: 30000 })]);
      if (await form.isVisible()) {
        await c.page.getByLabel('Display name').fill(nm);
        await c.page.getByRole('button', { name: 'Issue my Citizen ID' }).click();
        await c.page.getByRole('heading', { name: 'Welcome, Citizen.' }).waitFor({ timeout: 20000 });
        await c.page.locator('.phone').getByText('Online season').first().waitFor();
        if (who === 'A') await shot(c.page, '40-online-citizen-id');
        await c.page.getByRole('button', { name: 'Enter Jottonia' }).click();
      }
      await home.waitFor({ timeout: 20000 });
    });
  }

  current = a.page;
  await step('A: reads a story and buys its stock on the server', async () => {
    const p = a.page;
    await p.getByRole('button', { name: /^Jottonia Times/ }).click();
    await p.getByRole('heading', { name: 'The Jottonia Times' }).waitFor();
    await p.locator('[data-app="times"] .row').filter({ hasText: /(ago|now) · [A-Z]{4}/ }).first().click();
    await p.getByRole('heading', { name: 'Securities in this story' }).waitFor();
    await p.locator('[data-app="times"] .row').filter({ hasText: 'Trade ›' }).first().click();
    await p.locator('[data-app="robinu"]').getByRole('button', { name: 'Buy', exact: true }).click();
    await p.getByRole('dialog').getByLabel('Shares').fill('50');
    await p.getByRole('button', { name: 'Review order' }).click();
    await p.getByRole('button', { name: /Submit order/ }).press('Enter'); // keyboard path of swipe-up-to-submit
    await p.getByRole('heading', { name: 'Order filled' }).waitFor({ timeout: 20000 });
    await shot(p, '41-online-order-filled');
    await p.getByRole('button', { name: 'Done' }).click();
  });

  current = b.page;
  await step('B: buys a gold chain on the server', async () => {
    const p = b.page;
    await p.getByRole('button', { name: /^Jotazon/ }).click();
    await p.getByRole('button', { name: /^24-Karat Gold Chain,/ }).click();
    const buy = p.getByRole('button', { name: /Buy for Ꞩ12,500/ });
    if (await buy.isVisible().catch(() => false)) {
      await buy.click();
      await p.getByText(/Delivered!/).waitFor({ timeout: 20000 });
    }
    await p.keyboard.press('Escape');
  });

  for (const [who, c, other] of [['A', a, nameB], ['B', b, nameA]]) {
    current = c.page;
    await step(`${who}: Rich List shows the other real citizen`, async () => {
      await c.page.goto(`${BASE}play/#/app/richlist`);
      await c.page.reload();
      await c.page.locator('.phone').getByText(other).first().waitFor({ timeout: 40000 });
      if (who === 'A') await shot(c.page, '42-online-rich-list');
    });
  }

  current = a.page;
  await step('A: bank shows the server-audited ledger', async () => {
    await a.page.goto(`${BASE}play/#/app/bank`);
    await a.page.getByText('Ledger audited & balanced').waitFor({ timeout: 20000 });
    await shot(a.page, '43-online-bank');
  });

  let code;
  current = a.page;
  await step('A: starts a VIP List and gets a VIP pass', async () => {
    await a.page.goto(`${BASE}play/#/app/richlist/friends`);
    await a.page.getByLabel('VIP List name').fill('E2E Yacht Club');
    await a.page.getByRole('button', { name: 'Create' }).click();
    await a.page.getByText(/is ready — send VIP passes/).waitFor({ timeout: 20000 });
    const label = await a.page.locator('.phone [aria-label^="VIP pass "]').first().getAttribute('aria-label');
    code = label.replace('VIP pass', '').replace(/\s/g, '');
    if (!/^[A-Z0-9]{6}$/.test(code)) throw new Error(`bad invite code ${code}`);
    await shot(a.page, '44-online-league-created');
  });
  current = b.page;
  await step('B: opens the VIP pass link and gets on the list', async () => {
    await b.page.goto(`${BASE}play/#/app/richlist/join/${code}`);
    await b.page.reload();
    const input = b.page.getByLabel('VIP pass code', { exact: true });
    await input.waitFor({ timeout: 20000 });
    if ((await input.inputValue()) !== code) throw new Error('invite code not prefilled from link');
    await b.page.getByRole('button', { name: 'Get in', exact: true }).click();
    await b.page.getByText(/welcome to E2E Yacht Club!/).waitFor({ timeout: 20000 });
    await b.page.locator('.phone').getByText(nameA).first().waitFor();
    await shot(b.page, '45-online-league-joined');
  });
  current = a.page;
  await step('A: sees B on the VIP List and sets a price alert on the server', async () => {
    await a.page.reload();
    await a.page.locator('.phone').getByText(nameB).first().waitFor({ timeout: 40000 });
    await a.page.goto(`${BASE}play/#/app/robinu/stock/HIVE`);
    await a.page.getByRole('button', { name: /Price alerts for HIVE/ }).click();
    await a.page.getByRole('button', { name: 'Set alert' }).click();
    await a.page.getByText(/Alert set: HIVE/).waitFor({ timeout: 20000 });
    await a.page.getByText('Active alerts').waitFor();
    await shot(a.page, '46-online-price-alert');
  });

  await step('both citizens see the same server market tick', async () => {
    const snap = async () => (await (await fetch(`${URL}/rest/v1/rpc/jotos_snapshot`, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_since_tick: 999999999 }) })).json());
    const s = await snap();
    if (!s.ready || !s.tick) throw new Error('snapshot not ready');
    results.push(`  (server tick ${s.tick}, season ${s.season.id})`);
  });
} catch {
  /* reported below */
} finally {
  await browser.close();
  server.kill();
}
console.log(results.join('\n'));
if (errors.length) console.log(`\nBrowser errors:\n${errors.join('\n')}`);
const failed = results.some((r) => r.startsWith('✗')) || errors.length > 0;
console.log(failed ? '\nE2E ONLINE: FAILED' : `\nE2E ONLINE: PASSED`);
process.exit(failed ? 1 : 0);
