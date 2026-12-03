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
  noc_18: { noc: 1, hodina: 18 },
  noc_23: { noc: 1, hodina: 23 },
  noc_2: { noc: 1, hodina: 2 },
  noc_530: { noc: 1, hodina: 5.5 },
  noc_rozedni_67: { noc: 1, hodina: 6.7 },
  noc_rozedni_73: { noc: 1, hodina: 7.3 },
  noc_soumrak_163: { noc: 1, hodina: 16.3 },
  noc_sovy_4: { noc: 1, hodina: 4 },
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
  // efekty z 2026-12-02 a Bez efektů (všechno zapnuté, ale bypass = jako výchozí)
  zare_noc: { noc: 1, zare: 2 },
  zare_den: { zare: 2 },
  paprsky: { slunce: 'rano', mlha: 1, paprsky: 2 },
  ostrost: { ostrost: 1 },
  poloton_cb: { poloton: 1 },
  poloton_barevny: { poloton: 2 },
  paleta_urovne: { paleta: 'urovne' },
  paleta_retro: { paleta: 'retro', pix: 3 },
  paleta_plakat: { paleta: 'plakat' },
  paleta_displej: { paleta: 'displej', pix: 2 },
  // 2. várka: obloha, CRT, tónová křivka, dělené tónování, noční světla
  nebe_cas_den: { pozadi: 'cas' },
  nebe_cas_soumrak: { pozadi: 'cas', noc: 1, hodina: 16.5, slunce: 16.5 },
  nebe_hvezdy: { pozadi: 'cas', noc: 1, hodina: 22 },
  nebe_vlastni: { pozadi: 'vlastni', jemne: { nebeH: 280, nebeD: 330, nebeJas: 0.55 } },
  crt_jemny: { crt: 1 },
  crt_silny: { crt: 2, pix: 2 },
  krivka: { jemne: { cerna: 0.06, tStred: 0.5, tSvetla: -0.4, tStiny: 0.3 } },
  deleni: { jemne: { splitSila: 0.6, splitSt: 200, splitSv: 35 } },
  svetla_tepla: { noc: 1, hodina: 21, jemne: { svJas: 2, svBarva: 1 } },
  svetla_studena: { noc: 1, hodina: 21, jemne: { svJas: 1.5, svBarva: -1 } },
  bypass: { barvy: 'sepie', film: 2, maketa: 2, mlha: 2, zare: 2, poloton: 1, paleta: 'retro', bypass: 1 },
};
const browser = A.prohlizec === 'webkit' ? await webkit.launch()
  : await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
const chyby = [];
page.on('pageerror', (e) => chyby.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) chyby.push(m.text()); });
const q = new URLSearchParams({ dir: A.dir || 'build/zive3d/vyrez/namesti', season: A.season || 'autumn', ...(A.vadne ? { vadne: 1 } : {}) });
await page.goto(`http://127.0.0.1:8793/zive3d.html?${q}`);
await page.evaluate(() => sessionStorage.clear());
await page.reload();
await page.waitForFunction(() => window.READY && window.ZIVE, null, { timeout: 120000 });
// zoom=8 (blízko), jen=noc (jen varianty, jejichž jméno obsahuje text)
await page.evaluate((z) => { const c = window.ZIVE.controls; c.object.zoom = z; c.object.updateProjectionMatrix(); c.update(); }, +(A.zoom || 2.2));
if (A.jen) for (const k of Object.keys(VARIANTY)) if (!k.includes(A.jen)) delete VARIANTY[k];
fs.mkdirSync('snimky', { recursive: true });
const vychozi = await page.evaluate(() => ({ ...window.ZIVE.VZ }));
for (const [jm, v] of Object.entries(VARIANTY)) {
  await page.evaluate(([z, v]) => { Object.assign(window.ZIVE.VZ, z, v); window.ZIVE.oznac(); window.ZIVE.pouzij(); }, [vychozi, v]);
  await page.waitForTimeout(700);
  const fps = await page.evaluate(() => window.ZIVE.MERENI.at(-1)?.fps);
  await page.screenshot({ path: `snimky/zive3d-vzhled-${jm}.png` });
  console.log(`${jm}: ${fps ?? '?'} snímků/s`);
}
// předvolby (jen ty bez jiného ročního období – ty by stránku přenačetly; zimu: season=winter)
const pred = await page.evaluate(() => Object.entries(window.ZIVE.PREDVOLBY).map(([k, p]) => [k, p.sezona || '']));
for (const [k, s] of pred) {
  if (s && s !== (A.season || 'autumn')) continue;
  const ok = await page.evaluate((k) => { window.ZIVE.pouzijPredvolbu(k); return window.ZIVE.jePredvolba(k); }, k);
  await page.waitForTimeout(800);
  const fps = await page.evaluate(() => window.ZIVE.MERENI.at(-1)?.fps);
  await page.screenshot({ path: `snimky/zive3d-predvolba-${k}.png` });
  console.log(`předvolba ${k}: ${fps ?? '?'} snímků/s${ok ? '' : ' ❌ tlačítko se neoznačilo'}`);
}
// listování předvolbami: klávesa → a ← (Jako izomapa → Maketa na stole → zpět); menu a jeho texty: menu.mjs
await page.evaluate(() => window.ZIVE.pouzijPredvolbu('izomapa'));
await page.keyboard.press('ArrowRight');
const poSipce = await page.evaluate(() => window.ZIVE.jePredvolba('maketa'));
await page.keyboard.press('ArrowLeft');
const zpet = await page.evaluate(() => window.ZIVE.jePredvolba('izomapa'));
console.log(poSipce && zpet ? '✅ šipky listují předvolbami' : `❌ šipky: → ${poSipce}, ← ${zpet}`);
console.log(chyby.length ? `❌ chyby:\n${chyby.join('\n')}` : '✅ bez chyb v konzoli');
await browser.close();
