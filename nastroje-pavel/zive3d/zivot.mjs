// Zkouška života ve 3D (běžící server.py): počty figurek, plynulost a snímky zblízka → snimky/zive3d-zivot-<místo>.png
//   node nastroje-pavel/zive3d/zivot.mjs [prohlizec=webkit] [zoom=12] [season=summer]
import { chromium, webkit } from 'playwright';
import fs from 'node:fs';

const A = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const MISTA = {                                         // místní souřadnice čtverce c0_-1 (x na východ, y na sever)
  most: [455, 520],                                     // most přes Starou Moravu
  reka: [285, 428],                                     // Stará Morava západně od mostu (kachny, labutě)
  namesti: [300, 655],                                  // Masarykovo náměstí
};
const browser = A.prohlizec === 'chromium' ? await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }) : await webkit.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
const chyby = [];
page.on('pageerror', (e) => chyby.push(e.message));
await page.goto(`http://127.0.0.1:8793/zive3d.html?dir=build/zive3d/vyrez/namesti&season=${A.season || 'summer'}`);
await page.evaluate(() => sessionStorage.clear());
await page.reload();
await page.waitForFunction(() => window.READY && window.ZIVE, null, { timeout: 120000 });
console.log('figurky:', JSON.stringify(await page.evaluate(() => window.ZIVE.ZIVOT?.pocty)));
const stromy = () => page.evaluate(() => window.ZIVE.STROMY?.pocty());
console.log('auta:', JSON.stringify(await page.evaluate(() => window.ZIVE.AUTA?.pocty())));
if (A.auto) {                                           // auto=i: kamera na auto číslo i (to se ale mezitím pohne)
  await page.waitForTimeout(500);
  MISTA[`auto${A.auto}`] = await page.evaluate((i) => { const c = window.ZIVE.AUTA.cars.filter((c) => c.px != null)[i]; return [c.px, c.py]; }, +A.auto);   // i-té viditelné
  for (const k of ['most', 'reka', 'namesti']) delete MISTA[k];
}
fs.mkdirSync('snimky', { recursive: true });
if (A.chodec) {                                         // chodec=i: kamera na chodce číslo i (zblízka)
  MISTA[`chodec${A.chodec}`] = await page.evaluate((i) => window.ZIVE.ZIVOT.kde(i).slice(0, 2), +A.chodec);
  for (const k of ['most', 'reka', 'namesti']) delete MISTA[k];
}
if (A.lod) {                                            // lod=i: kamera na loďku číslo i
  MISTA[`lod${A.lod}`] = await page.evaluate((i) => window.ZIVE.ZIVOT.kdeLod(i).slice(0, 2), +A.lod);
  for (const k of ['most', 'reka', 'namesti']) delete MISTA[k];
}
if (A.nastav) await page.evaluate((p) => {                   // nastav=noc:1,hodina:18 (cokoli z panelu Vzhled)
  for (const kv of p.split(',')) { const [k, v] = kv.split(':'); window.ZIVE.VZ[k] = isNaN(+v) ? v : +v; }
  window.ZIVE.pouzij();
}, A.nastav);
if (A.stromy) await page.evaluate((s) => { window.ZIVE.VZ.stromy = s; window.ZIVE.pouzij(); }, A.stromy);   // stromy=3d
if (A.bezvln) await page.evaluate(() => window.ZIVE.world.traverse((o) => { const u = o.material?.uniforms?.uVodaR; if (u) u.value.w = 0; }));
for (const [jm, [x, y]] of Object.entries(MISTA)) {
  if (A.jen && !jm.includes(A.jen)) continue;
  await page.evaluate(([x, y, z]) => {
    const c = window.ZIVE.controls, cam = c.object, d = cam.position.clone().sub(c.target);
    c.target.set(x, c.target.y, -y); cam.position.copy(c.target).add(d); cam.zoom = z; cam.updateProjectionMatrix(); c.update();
  }, [x, y, +(A.zoom || 12)]);
  await page.waitForTimeout(1500);
  const fps = await page.evaluate(() => window.ZIVE.MERENI.at(-1)?.fps);
  await page.screenshot({ path: `snimky/zive3d-zivot-${jm}.png` });
  console.log(`${jm}: ${fps ?? '?'} snímků/s · stromy ${JSON.stringify(await stromy())}`);
}
console.log(chyby.length ? `❌ chyby:\n${chyby.join('\n')}` : '✅ bez chyb');
await browser.close();
