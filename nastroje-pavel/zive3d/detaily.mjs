// Zkouška detailů zblízka (běžící server.py): struktura země a čáry na silnici.
// Snímky s detaily a bez nich z ulice, zblízka shora a zdálky; rozdíl obrazu v % pixelů (zdálky má být ~0: struktura
// se podle velikosti pixelu sama ztratí, takže nebliká), počet kusů čáry, plynulost, chyby.
//   node nastroje-pavel/zive3d/detaily.mjs [season=autumn] → snimky/zive3d-detaily-<pohled>-<zap|vyp>.png
import { webkit } from 'playwright';

const A = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 750 } });
const chyby = [], vysl = [];
const ok = (p, t) => { vysl.push(p); console.log(`${p ? '✅' : '❌'} ${t}`); };
page.on('pageerror', (e) => chyby.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) chyby.push(m.text()); });
await page.goto(`http://127.0.0.1:8793/zive3d.html?dir=build/zive3d/vyrez/namesti&season=${A.season || 'autumn'}`);
await page.evaluate(() => sessionStorage.clear());
await page.reload();
await page.waitForFunction(() => window.READY && window.ZIVE, null, { timeout: 120000 });
await page.addStyleTag({ content: '.m3{display:none!important}' });
const kusu = await page.evaluate(() => window.ZIVE.ZNACKY?.kusu ?? 0);
ok(kusu > 20, `čáry na silnici: ${kusu} kusů`);
const metru = await page.evaluate(() => window.ZIVE.ZNACKY?.metru ?? 0);
ok(metru > 1000, `obrubníky: ${(metru / 1000).toFixed(1).replace('.', ',')} km`);
const zn = await page.evaluate(() => ({ p: window.ZIVE.ZNACKY?.prechodu ?? 0, z: window.ZIVE.ZNACKY?.znacek ?? 0 }));
ok(zn.p > 5 && zn.z > 5, `přechody ${zn.p}, dopravní značky ${zn.z}`);
await page.evaluate(() => { window.ZIV_ZNACKA = window.ZIVE.ZNACKY.seznam.find((z) => z[4] === 'ip6'); });
// bod na nejdelší hlavní silnici (střed)
await page.evaluate(() => {
  const Z = window.ZIVE, r = Z.AUTA.roads.filter((r) => ['primary', 'secondary', 'tertiary'].includes(r.c)).sort((a, b) => b.L - a.L)[0];
  const p = r.w[Math.floor(r.w.length / 2)];
  window.__bod = [p[0], p[2], -p[1]];
});
const POHLEDY = {
  ulice: () => { const Z = window.ZIVE; Z.VZ.kamera = 'volna'; Z.pouzij(); Z.controls.target.set(...window.__bod); Z.VZ.kamera = 'ulice'; Z.pouzij();
    Z.pctl.target.set(...window.__bod); const t = Z.pctl.target; Z.pcam.position.set(t.x + 9, t.y + 4, t.z + 9); Z.pctl.update(); },
  blizko: () => { const Z = window.ZIVE; Z.VZ.kamera = 'volna'; Z.pouzij(); const c = Z.controls, d = c.object.position.clone().sub(c.target);
    c.target.set(...window.__bod); c.object.position.copy(c.target).add(d); c.object.zoom = 30; c.object.updateProjectionMatrix(); c.update(); },
  znacka: () => { const Z = window.ZIVE, s = window.ZIV_ZNACKA; Z.VZ.kamera = 'ulice'; Z.pouzij();     // před značkou Přechod
    Z.pctl.target.set(s[0], s[2] + 2.0, -s[1]); Z.pcam.position.set(s[0] + Math.cos(s[3]) * 7 + Math.sin(s[3]) * 2, s[2] + 1.7, -(s[1] + Math.sin(s[3]) * 7 - Math.cos(s[3]) * 2)); Z.pctl.update(); },
  zdalky: () => { const Z = window.ZIVE; Z.VZ.kamera = 'volna'; Z.pouzij(); Z.controls.object.zoom = 2.2; Z.controls.object.updateProjectionMatrix(); Z.controls.update(); },
};
const snimek = () => page.evaluate(() => new Promise((res) => {        // obsah plátna (bez menu) jako pixely
  requestAnimationFrame(() => { const c = document.querySelector('canvas'); res(c.toDataURL('image/png')); });
}));
const rozdil = (a, b) => page.evaluate(async ([a, b]) => {           // podíl pixelů, které se liší o víc než 6/255
  const nacti = (u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = u; });
  const [ia, ib] = await Promise.all([nacti(a), nacti(b)]);
  const c = new OffscreenCanvas(ia.width, ia.height), x = c.getContext('2d');
  x.drawImage(ia, 0, 0); const da = x.getImageData(0, 0, ia.width, ia.height).data;
  x.drawImage(ib, 0, 0); const db = x.getImageData(0, 0, ia.width, ia.height).data;
  let n = 0; for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 18) n++;
  return n / (da.length / 4) * 100;
}, [a, b]);
for (const [jm, f] of Object.entries(POHLEDY)) {
  await page.evaluate(`(${f})()`);
  const obr = {};
  for (const zap of [1, 0]) {
    await page.evaluate((z) => { const Z = window.ZIVE; Z.VZ.detaily = z; Z.VZ.zivot = 0; Z.VZ.auta = 0; Z.efekty(); }, zap);
    await page.waitForTimeout(900);
    obr[zap] = await snimek();
    await page.screenshot({ path: `snimky/zive3d-detaily-${jm}-${zap ? 'zap' : 'vyp'}.png` });
  }
  const r = await rozdil(obr[1], obr[0]);
  // zdálky: zbytek rozdílu je pohyb mezi snímky (stromy ve větru, vlnky na řece; ověřeno mapou rozdílů 2026-12-02)
  if (jm === 'zdalky') ok(r < 1.5, `zdálky se obraz skoro nemění: ${r.toFixed(2)} % pixelů (nebliká)`);
  else ok(r > (jm === 'blizko' ? 1.5 : 3), `${jm}: detaily mění ${r.toFixed(1)} % pixelů`);   // v zimě shora sníh = jen jiskry
}
await page.evaluate(() => { const Z = window.ZIVE; Z.VZ.detaily = 1; Z.efekty(); Z.MERENI.length = 0; });
await page.evaluate(`(${POHLEDY.ulice})()`);
await page.waitForTimeout(3200);
const fps = await page.evaluate(() => Math.min(...window.ZIVE.MERENI.slice(-2).map((m) => m.fps)));
ok(fps >= 50, `z ulice s detaily ${fps} snímků/s`);
ok(!chyby.length, `bez chyb${chyby.length ? `\n${chyby.join('\n')}` : ''}`);
await browser.close();
console.log(vysl.every(Boolean) ? '\n✅ vše v pořádku' : '\n❌ něco selhalo');
process.exitCode = vysl.every(Boolean) ? 0 : 1;
