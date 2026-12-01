// Snímky variant vzhledu živé 3D zkoušky (běžící server.py) do snimky/zive3d-vzhled-<varianta>.png + chyby z konzole.
//   node nastroje-pavel/zive3d/vzhled.mjs [prohlizec=webkit] [dir=build/zive3d/vyrez/namesti] [season=autumn]
import { chromium, webkit } from 'playwright';
import fs from 'node:fs';

const A = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const VARIANTY = {
  vychozi: {},
  bez_obrysu: { obrysy: 0 },
  vyrazne: { obrysy: 2, pix: 3 },
  maketa: { maketa: 2 },
  zlata: { barvy: 'zlata' },
  retro: { barvy: 'retro' },
  rano: { barvy: 'rano' },
  sepie: { barvy: 'sepie' },
  syte: { barvy: 'syte' },
  noc: { noc: 1 },
  kouty: { kouty: 1 },
  kreslene: { kreslene: 1 },
  film: { film: 2 },
  rano_slunce: { slunce: 'rano' },
  vecer_slunce: { slunce: 'vecer' },
  mraky: { pocasi: 'mraky' },
  dest: { pocasi: 'dest' },
  snih: { pocasi: 'snih' },
  mlha: { mlha: 2 },
  ulice: { kamera: 'ulice' },
  ulice_mlha_film: { kamera: 'ulice', mlha: 1, film: 1 },
  dron: { kamera: 'dron' },
};
const browser = A.prohlizec === 'webkit' ? await webkit.launch()
  : await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
const chyby = [];
page.on('pageerror', (e) => chyby.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) chyby.push(m.text()); });
const q = new URLSearchParams({ dir: A.dir || 'build/zive3d/vyrez/namesti', season: A.season || 'autumn' });
await page.goto(`http://127.0.0.1:8793/zive3d.html?${q}`);
await page.evaluate(() => sessionStorage.clear());
await page.reload();
await page.waitForFunction(() => window.READY && window.ZIVE, null, { timeout: 120000 });
await page.evaluate(() => { const c = window.ZIVE.controls; c.object.zoom = 2.2; c.object.updateProjectionMatrix(); c.update(); });
fs.mkdirSync('snimky', { recursive: true });
const vychozi = await page.evaluate(() => ({ ...window.ZIVE.VZ }));
for (const [jm, v] of Object.entries(VARIANTY)) {
  await page.evaluate(([z, v]) => { Object.assign(window.ZIVE.VZ, z, v); window.ZIVE.oznac(); window.ZIVE.pouzij(); }, [vychozi, v]);
  await page.waitForTimeout(700);
  const fps = await page.evaluate(() => window.ZIVE.MERENI.at(-1)?.fps);
  await page.screenshot({ path: `snimky/zive3d-vzhled-${jm}.png` });
  console.log(`${jm}: ${fps ?? '?'} snímků/s`);
}
// panel otevřený (kontrola rozhraní)
await page.click('#z-tlacitko');
await page.waitForTimeout(300);
await page.screenshot({ path: 'snimky/zive3d-vzhled-panel.png' });
console.log(chyby.length ? `❌ chyby:\n${chyby.join('\n')}` : '✅ bez chyb v konzoli');
await browser.close();
