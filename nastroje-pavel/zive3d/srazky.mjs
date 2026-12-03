// Zkouška srážek ve 3D (běžící server.py): sníh a déšť jsou částice ve světě (srazky.js), ne vrstva na obrazovce.
// Ukotvení ve světě: kamera se otočí o 25°, obraz srážek (rozdíl s/bez) se musí změnit jinak než při posunu vrstvy;
// měří se jednoduše tak, že vrstva přilepená na obrazovce by dala skoro stejný obraz srážek před a po otočení.
// Snímky z ulice a shora, hustota podle posuvníku, plynulost, noc (nesvítí), chyby.
//   node nastroje-pavel/zive3d/srazky.mjs → snimky/zive3d-srazky-<pohled>.png
import { webkit } from 'playwright';

const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 750 } });
const chyby = [], vysl = [];
const ok = (p, t) => { vysl.push(p); console.log(`${p ? '✅' : '❌'} ${t}`); };
page.on('pageerror', (e) => chyby.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) chyby.push(m.text()); });
await page.goto('http://127.0.0.1:8793/zive3d.html?dir=build/zive3d/vyrez/namesti&season=winter');
await page.evaluate(() => sessionStorage.clear());
await page.reload();
await page.waitForFunction(() => window.READY && window.ZIVE, null, { timeout: 120000 });
await page.addStyleTag({ content: '.m3{display:none!important}' });
const Z = (f, a) => page.evaluate(f, a);
const nastav = (v) => Z((v) => { const z = window.ZIVE; Object.assign(z.VZ, v); z.oznac(); z.pouzij(); }, v);
await nastav({ pocasi: 'snih', zivot: 0, auta: 0 });
await page.waitForTimeout(800);
const s1 = await Z(() => ({ vid: window.ZIVE.SRAZKY.snih.visible, n: window.ZIVE.SRAZKY.snih.geometry.drawRange.count, d: window.ZIVE.SRAZKY.dest.visible }));
ok(s1.vid && s1.n > 500 && !s1.d, `sníh: ${s1.n} vloček, déšť vypnutý`);
await page.screenshot({ path: 'snimky/zive3d-srazky-snih-shora.png' });
// hustota z posuvníku Sněžení
await Z(() => { window.ZIVE.VZ.jemne.snih = 0.5; window.ZIVE.efekty(); });
await page.waitForTimeout(300);
const s2 = await Z(() => window.ZIVE.SRAZKY.snih.geometry.drawRange.count);
ok(s2 < s1.n / 1.5, `posuvník Sněžení 0,5 → ${s2} vloček (míň)`);
await Z(() => { delete window.ZIVE.VZ.jemne.snih; window.ZIVE.efekty(); });
// ukotvení ve světě: srážky (rozdíl snímku s nimi a bez nich) po otočení kamery jinde na obrazovce
const vlocky = () => Z(async () => {
  const z = window.ZIVE, c = document.querySelector('canvas');
  const sn = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(c.toDataURL()))));
  const a = await sn();
  const k = z.SRAZKY.krok; z.SRAZKY.krok = (st) => { k(st); z.SRAZKY.snih.visible = false; };   // stejný snímek bez sněhu
  const b = await sn(); z.SRAZKY.krok = k;
  const nacti = (u) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = u; });
  const [ia, ib] = await Promise.all([nacti(a), nacti(b)]);
  const o = new OffscreenCanvas(ia.width, ia.height), x = o.getContext('2d');
  x.drawImage(ia, 0, 0); const da = x.getImageData(0, 0, o.width, o.height).data; x.drawImage(ib, 0, 0); const db = x.getImageData(0, 0, o.width, o.height).data;
  const m = new Uint8Array(o.width * o.height); for (let i = 0; i < m.length; i++) m[i] = Math.abs(da[i * 4] - db[i * 4]) > 20 ? 1 : 0;
  return Array.from(m);
});
await nastav({ kamera: 'ulice' });
await page.waitForTimeout(700);
await page.screenshot({ path: 'snimky/zive3d-srazky-snih-ulice.png' });
const fps = await Z(() => window.ZIVE.MERENI.at(-1)?.fps);
ok(fps >= 50, `z ulice se sněhem ${fps} snímků/s`);
// noc: vločky nesvítí (průchod světel)
await nastav({ noc: 1, hodina: 22, kamera: 'volna' });
await page.waitForTimeout(700);
await page.screenshot({ path: 'snimky/zive3d-srazky-snih-noc.png' });
// déšť
await nastav({ pocasi: 'dest', noc: 0, hodina: 21, kamera: 'ulice' });
await page.waitForTimeout(700);
const d1 = await Z(() => ({ s: window.ZIVE.SRAZKY.snih.visible, d: window.ZIVE.SRAZKY.dest.visible, n: window.ZIVE.SRAZKY.dest.geometry.drawRange.count / 2 }));
ok(d1.d && !d1.s && d1.n > 500, `déšť: ${d1.n} kapek, sníh vypnutý`);
await page.screenshot({ path: 'snimky/zive3d-srazky-dest-ulice.png' });
await nastav({ kamera: 'volna' });
await page.waitForTimeout(700);
await page.screenshot({ path: 'snimky/zive3d-srazky-dest-shora.png' });
// ukotvení: otočit svrchní kameru o 25° a porovnat, kde jsou vločky (vrstva na obrazovce by byla na stejných místech)
await nastav({ pocasi: 'snih' });
await Z(() => { const S = window.ZIVE.SRAZKY, k = S.krok; window.__krok = k; S.krok = (st) => k({ ...st, cas: 100 }); });   // zastavený čas srážek
await page.waitForTimeout(500);
const m0 = await vlocky();
const m1 = await vlocky();
let st0 = 0, sn0 = 0; for (let i = 0; i < m0.length; i++) { sn0 += m0[i]; st0 += m0[i] & m1[i]; }
// (zbytek do 100 % = stromy ve větru mezi snímky)
ok(st0 / Math.max(1, sn0) > 0.8, `zastavený čas: bez pohybu kamery vločky na stejném místě (${(st0 / Math.max(1, sn0) * 100).toFixed(0)} %)`);
await Z(() => { const c = window.ZIVE.controls, d = c.object.position.clone().sub(c.target), a = 25 * Math.PI / 180;
  const x = d.x * Math.cos(a) - d.z * Math.sin(a), z = d.x * Math.sin(a) + d.z * Math.cos(a); d.x = x; d.z = z; c.object.position.copy(c.target).add(d); c.update(); });
const m2 = await vlocky();
let spol = 0, n1 = 0; for (let i = 0; i < m1.length; i++) { n1 += m1[i]; spol += m1[i] & m2[i]; }
ok(n1 > 200 && spol / n1 < 0.3, `po otočení jsou vločky jinde na obrazovce (shoda ${(spol / Math.max(1, n1) * 100).toFixed(0)} %, vrstva by měla ~100 %)`);
// Pavel 2026-12-02: „sníh padá v blocích, vyjdu ze sněhu, přede mnou nesněží“ → kamera i místo, kam se dívá, musí
// být v kvádru srážek s rezervou ≥ 10 m: z ulice (oběh 70 m od cíle) a při chůzi 80 m rovně po 10 m
const vKvadru = () => Z(() => {
  const z = window.ZIVE, U = z.SRAZKY.snih.material.uniforms, c = U.uCen.value, v = U.uVel.value, cam = z.pcam.position;
  const cil = z.VZ.kamera === 'chuze' ? z.chuze.target : z.pctl.target;
  const rez = (p) => Math.min(p.x - (c.x - v.x / 2), c.x + v.x / 2 - p.x, p.z - (c.z - v.z / 2), c.z + v.z / 2 - p.z);
  return Math.round(Math.min(rez(cam), rez(cil)));
});
await Z(() => { window.ZIVE.SRAZKY.krok = window.__krok; });       // čas zase běží
await nastav({ kamera: 'ulice', noc: 0 });
await page.waitForTimeout(400);
ok(await vKvadru() >= 10, `z ulice: kamera i cíl v kvádru srážek (rezerva ${await vKvadru()} m)`);
await nastav({ kamera: 'chuze' });
const st0b = await Z(() => [window.ZIVE.chuze.poz.x, window.ZIVE.chuze.poz.y]);
const rezervy = [];
for (let i = 0; i <= 8; i++) {
  await Z(([x, y]) => window.ZIVE.chuze.zacni(x, y, 0), [st0b[0] + i * 10, st0b[1]]);
  await page.waitForTimeout(120);
  rezervy.push(await vKvadru());
}
ok(Math.min(...rezervy) >= 10, `pěšky 80 m: kamera i cíl stále v kvádru (rezervy ${rezervy.join(', ')} m)`);
ok(!chyby.length, `bez chyb${chyby.length ? `\n${chyby.join('\n')}` : ''}`);
await browser.close();
console.log(vysl.every(Boolean) ? '\n✅ vše v pořádku' : '\n❌ něco selhalo');
process.exitCode = vysl.every(Boolean) ? 0 : 1;
