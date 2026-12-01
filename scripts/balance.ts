/**
 * Economy balance report. Usage: npm run balance -- [seasons=200] [seedOffset=1]
 * Runs reference strategies over independent simulated 7-day seasons with the real market engine.
 */
import { STRATEGIES, simulateSeason, summarize } from '../src/sim/strategies';

const n = Number(process.argv[2] ?? 200);
const offset = Number(process.argv[3] ?? 1);
const t0 = Date.now();
const results = Array.from({ length: n }, (_, i) => simulateSeason(offset + i * 7919));
const stats = summarize(results);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`.padStart(7);
console.log(`\nJotOS balance report — ${n} seasons (${((Date.now() - t0) / 1000).toFixed(1)}s)\n`);
console.log('strategy           mean  median     p5     p95  win-rate  best-in-season');
for (const s of STRATEGIES) {
  const r = stats[s];
  console.log(`${s.padEnd(16)} ${pct(r.mean)} ${pct(r.median)} ${pct(r.p5)} ${pct(r.p95)}   ${pct(r.winRate)}   ${String(r.bestCount).padStart(4)}`);
}
