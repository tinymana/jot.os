/**
 * jotos-tick Edge Function (source). Bundled with the engine into index.ts by `npm run build:worker`.
 * Triggered by pg_cron every minute with the tick secret. Holds no secrets itself: it calls the
 * jotos_worker_* RPCs with the project's public key, and those RPCs verify the tick secret.
 */
import { buildInit, buildStep, type WorkerLoad } from '../../../src/server/worker';

declare const Deno: { env: { get(k: string): string | undefined }; serve(h: (r: Request) => Promise<Response>): void };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405);
  let body: { secret?: string; apikey?: string } = {};
  try { body = await req.json(); } catch { /* empty */ }
  const secret = body.secret;
  const url = Deno.env.get('SUPABASE_URL');
  const key = body.apikey || Deno.env.get('SUPABASE_ANON_KEY');
  if (!secret || !url || !key) return json({ error: 'missing secret or configuration' }, 400);

  const rpc = async <T,>(fn: string, args: unknown): Promise<T> => {
    const r = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
    });
    const text = await r.text();
    if (!r.ok) throw new Error(`${fn} ${r.status}: ${text.slice(0, 300)}`);
    return JSON.parse(text) as T;
  };

  try {
    const started = Date.now();
    const load = await rpc<WorkerLoad>('jotos_worker_load', { p_secret: secret });
    if (!load.initialized) {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      const payload = buildInit(seed, load.nowMs);
      const res = await rpc('jotos_worker_init', { p_secret: secret, p: payload });
      return json({ init: res, tick: payload.tick, ms: Date.now() - started });
    }
    const payload = buildStep(load, load.nowMs);
    if (!payload) return json({ ok: true, idle: true, tick: load.tick });
    const res = await rpc('jotos_worker_apply', { p_secret: secret, p: payload });
    return json({ res, from: payload.fromTick, to: payload.toTick, news: payload.news.length, rollover: payload.rollover?.id ?? null, ms: Date.now() - started });
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 500);
  }
});
