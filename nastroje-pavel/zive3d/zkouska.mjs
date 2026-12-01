// Zkouška živé 3D stránky (běžící server.py): načte výřez u radnice v Chromiu s GPU, změří plynulost při otáčení
// a uloží snímky ze čtyř stran do snimky/zive3d-*.png.
//   node nastroje-pavel/zive3d/zkouska.mjs [pix=2] [r=300] [stin=8192] [season=summer]
import { chromium, webkit } from 'playwright';   // prohlizec=webkit = engine Safari
import fs from 'node:fs';

const A = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
// jiný výřez: dir=build fx=-477 fy=-523 cy=0 (silo; cy = sever středu čtverce v mapě, pro výpis modelů)
const q = new URLSearchParams({ dir: A.dir || 'build/c0_-1', fx: A.fx || '325', fy: A.fy || '675', r: A.r || '300', pix: A.pix || '2', season: A.season || 'summer', ...(A.stin ? { stin: A.stin } : {}), ...(A.povrch ? { povrch: A.povrch } : {}) });
const browser = A.prohlizec === 'webkit' ? await webkit.launch()
  : await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
// telefon=1: napodobený iPhone (dotyk) → stránka si sama přepne menší povrch a stín
const { devices } = await import('playwright');
const page = await browser.newPage(A.telefon ? { ...devices['iPhone 13'] } : { viewport: { width: 1280, height: 800 } });
const chyby = [];
page.on('pageerror', (e) => chyby.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') chyby.push(m.text()); });
const t0 = Date.now();
await page.goto(`http://127.0.0.1:8793/zive3d.html?${q}`);
page.on('requestfailed', (r) => chyby.push(`${r.url()} ${r.failure()?.errorText}`));
page.on('response', (r) => { if (r.status() >= 400) chyby.push(`${r.status()} ${r.url()}`); });
try { await page.waitForFunction(() => window.READY && window.ZIVE, null, { timeout: 180000 }); }
catch (e) { console.log(`❌ nenačteno:\n${chyby.join('\n')}`); await browser.close(); process.exit(1); }
console.log(`načteno za ${((Date.now() - t0) / 1000).toFixed(1)} s · ${page.url().split('?')[1]}`);
// kde se při načítání čeká: soubory podle druhu (počet, kB, součet časů) a kdy doběhl poslední
const nac = await page.evaluate(() => {
  const S = {}; let konec = 0;
  for (const e of performance.getEntriesByType('resource')) {
    const u = new URL(e.name).pathname, k = u.startsWith('/pamatky/') ? (u.endsWith('.json') ? 'pamatky json' : 'pamatky js') : u.split('/').pop();
    const s = (S[k] ||= { n: 0, kB: 0, ms: 0 }); s.n++; s.kB += (e.transferSize || e.encodedBodySize || 0) / 1024; s.ms += e.duration;
    konec = Math.max(konec, e.responseEnd);
  }
  return { S, konec, ready: performance.now() };
});
console.log(`poslední soubor v ${(nac.konec / 1000).toFixed(1)} s, měřeno v ${(nac.ready / 1000).toFixed(1)} s`);
for (const [k, s] of Object.entries(nac.S).sort((a, b) => b[1].ms - a[1].ms).slice(0, 8)) console.log(`  ${k}: ${s.n}× · ${s.kB.toFixed(0)} kB · součet ${(s.ms / 1000).toFixed(1)} s`);
const pam = await page.evaluate(([fx, fy, r, cy]) => {
  const S = window.PAM_STATS || {}, ve = [], mimo = [];
  // obalka je v souřadnicích mapy, střed čtverce 0,-1 je (0, -1670)
  for (const [s, st] of Object.entries(S)) { if (!(st.vrsek > -1e8)) continue; const [a, b, c, d] = st.obalka;
    const x = (a + c) / 2, y = (b + d) / 2 - cy; (Math.hypot(x - fx, y - fy) <= r ? ve : mimo).push(s); }
  return { ve, mimo: mimo.length, log: window.PAM_LOG || [] };
}, [+(A.fx || 325), +(A.fy || 675), +(A.r || 300), +(A.cy ?? -1670)]);
console.log(`modely ve výřezu (${pam.ve.length}): ${pam.ve.join(', ')}\nmodelů ve čtverci mimo výřez: ${pam.mimo}${pam.log.length ? `\nPAM_LOG: ${pam.log.join(' | ')}` : ''}`);
fs.mkdirSync('snimky', { recursive: true });
const otoc = (deg) => page.evaluate((d) => {
  const c = window.ZIVE.controls; c.minAzimuthAngle = -Infinity;
  const off = c.object.position.clone().sub(c.target);
  const a = d * Math.PI / 180, x = off.x * Math.cos(a) - off.z * Math.sin(a), z = off.x * Math.sin(a) + off.z * Math.cos(a);
  off.x = x; off.z = z; c.object.position.copy(c.target).add(off); c.update();
}, deg);
for (const [jm, d] of [['jz', 0], ['sz', 90], ['sv', 90], ['jv', 90]]) {
  if (d) await otoc(d);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `snimky/zive3d-${jm}.png` });
}
// plynulost: 6 s plynulého otáčení
await page.evaluate(() => { window.ZIVE.MERENI.length = 0; window.__toc = setInterval(() => {
  const c = window.ZIVE.controls, off = c.object.position.clone().sub(c.target), a = 0.02;
  const x = off.x * Math.cos(a) - off.z * Math.sin(a), z = off.x * Math.sin(a) + off.z * Math.cos(a);
  off.x = x; off.z = z; c.object.position.copy(c.target).add(off); c.update(); }, 16); });
await page.waitForTimeout(6500);
const m = await page.evaluate(() => { clearInterval(window.__toc); return window.ZIVE.MERENI.slice(); });
console.log('snímků/s po sekundách:', m.map((x) => x.fps).join(' '), '· nejdelší snímek ms:', m.map((x) => x.msMax).join(' '));
console.log(await page.evaluate(() => document.querySelector('div').textContent));
console.log(chyby.length ? `❌ chyby:\n${chyby.join('\n')}` : '✅ bez chyb v konzoli');
await browser.close();
