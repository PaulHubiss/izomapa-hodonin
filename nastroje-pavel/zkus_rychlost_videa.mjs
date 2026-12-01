// Ladění (2026-11-27, Pavel: „vyrobené video se přehrává rychleji, než je pohyb na mapě“): jak daleko ujedou auta za 3 s
// na živé mapě (skutečný čas) a se zastavenými hodinami stránky jako ve video.mjs (page.clock, 90× runFor(1000/30)),
// a kolik snímků za sekundu živá mapa kreslí.
//   node nastroje-pavel/zkus_rychlost_videa.mjs [chromium|webkit] [obdobi@lat,lon,km]     (běžící náhled na :8000)
import { chromium, webkit } from 'playwright';
const ENG = process.argv[2] === 'webkit' ? webkit : chromium, HASH = process.argv[3] || 'zima@48.848728,17.12866,0.216';
const b = await ENG.launch(ENG === chromium ? { args: ['--use-angle=metal'] } : {});
const URL = `http://localhost:8000/#${HASH}`;
const poloha = (p) => p.evaluate(() => (window.__izo?.cars || []).map((c) => c.s ?? null));
const ujeto = (a, c) => { const d = []; for (let i = 0; i < Math.min(a.length, c.length); i++) if (a[i] != null && c[i] != null && Math.abs(c[i] - a[i]) < 200) d.push(Math.abs(c[i] - a[i])); d.sort((x, y) => x - y); return d.length ? `${d[Math.floor(d.length / 2)].toFixed(1)} m (aut ${d.length})` : '–'; };
for (const hodiny of [false, true]) {
  const ctx = await b.newContext({ viewport: { width: 1080, height: 1080 } }), p = await ctx.newPage();
  if (hodiny) await p.clock.install({ time: new Date('2026-01-14T12:00:00+01:00') });
  await p.goto(URL, { waitUntil: 'load' });
  const ma = () => p.evaluate(() => (window.__izo?.cars || []).length > 5);
  if (hodiny) { for (let i = 0; i < 400 && !(await ma()); i++) { await p.clock.runFor(50); await p.waitForTimeout(20); } }
  else await p.waitForFunction(() => (window.__izo?.cars || []).length > 5, null, { timeout: 60000 });
  await p.evaluate((w) => window.__izo.setWeather?.(w), 'snow');
  if (hodiny) await p.clock.runFor(2000); else await p.waitForTimeout(2000);
  if (!hodiny) await p.evaluate(() => { window.__fps = 0; const t0 = performance.now(); const f = () => { window.__fps++; if (performance.now() - t0 < 3000) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const a = await poloha(p);
  if (hodiny) for (let i = 0; i < 90; i++) await p.clock.runFor(1000 / 30); else await p.waitForTimeout(3000);
  const c = await poloha(p), fps = hodiny ? null : await p.evaluate(() => window.__fps / 3);
  console.log(hodiny ? 'video (zastavené hodiny, 90 × 33 ms)' : `živá mapa, 3 s (${fps.toFixed(0)} snímků/s)`, '→ medián ujeté dráhy', ujeto(a, c));
  await ctx.close();
}
await b.close();
