// Zkouška podrobného nastavení vzhledu a vlastních předvoleb 3D mapy (běžící server.py):
// posuvníky Podrobně mění efekt a vrací se dvojklikem, čip zahodí posunuté hodnoty skupiny, vlastní slunce,
// Uložit jako… / listování / Přepsat / Smazat přes volby/predvolby3d.json (obsah souboru na konci vrátí), texty se vejdou.
//   node nastroje-pavel/zive3d/predvolby.mjs [w=1440 h=860] → snimky/zive3d-podrobne.png
import { webkit } from 'playwright';
import fs from 'node:fs';

const A = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const SOUBOR = 'volby/predvolby3d.json';
const puvodni = fs.existsSync(SOUBOR) ? fs.readFileSync(SOUBOR, 'utf8') : null;
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: +(A.w || 1440), height: +(A.h || 860) } });
const chyby = [], vysledky = [];
const ok = (podminka, text, detail = '') => { vysledky.push(podminka); console.log(`${podminka ? '✅' : '❌'} ${text}${!podminka && detail ? ` ${detail}` : ''}`); };
page.on('pageerror', (e) => chyby.push(e.message));
page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('custom_models')) chyby.push(`${r.status()} ${r.url()}`); });
try {
  await page.goto('http://127.0.0.1:8793/zive3d.html?dir=build/zive3d/vyrez/namesti&season=autumn');
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await page.waitForFunction(() => window.READY && window.ZIVE, null, { timeout: 120000 });
  const Z = (f, a) => page.evaluate(f, a);
  await Z(() => { const z = window.ZIVE; z.pouzijPredvolbu('izomapa'); z.MS.sekce = 'vzhled'; z.MS.otevreny = true; z.oznac(); });
  // otevřít všechna Podrobně (stav si pamatuje menu)
  for (const id of ['slunce', 'pocasi', 'kresba', 'barvy']) await page.click(`.m3 details[data-podr="${id}"] > summary`);
  const pocet = await Z(() => document.querySelectorAll('.m3 [data-j]').length);
  ok(pocet >= 12, `posuvníky v Podrobně: ${pocet}`);
  // posuvník: síla obrysů → uniforma, „upraveno“, předvolba = Vlastní nastavení
  const tahni = (k, v) => Z(([k, v]) => { const s = document.querySelector(`.m3 [data-j="${k}"]`); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); }, [k, v]);
  await tahni('obrysSila', 2.2);
  const po = await Z(() => ({ u: window.ZIVE.VZ.jemne.obrysSila, nazev: document.querySelector('.m3 .listuj .nazev').textContent, upr: !!document.querySelector('.m3 details[data-podr="kresba"] summary i') }));
  ok(po.u === 2.2 && po.nazev === 'Vlastní nastavení' && po.upr, 'posuvník obrysů: hodnota, „upraveno“, Vlastní nastavení', JSON.stringify(po));
  // dvojklik vrátí výchozí, předvolba se zase pozná
  await page.dblclick('.m3 [data-j="obrysSila"]');
  const zpet = await Z(() => ({ j: { ...window.ZIVE.VZ.jemne }, nazev: document.querySelector('.m3 .listuj .nazev').textContent }));
  ok(!('obrysSila' in zpet.j) && zpet.nazev === 'Jako izomapa', 'dvojklik vrátí výchozí a pozná předvolbu', JSON.stringify(zpet));
  // čip zahodí posunuté hodnoty své skupiny, jiné nechá
  await tahni('obrysSila', 0.5); await tahni('teplota', 0.6);
  await page.click('.m3 [data-k="obrysy"][data-v="2"]');
  const cip = await Z(() => ({ ...window.ZIVE.VZ.jemne }));
  ok(!('obrysSila' in cip) && cip.teplota === 0.6, 'čip Výrazné zahodí jen obrysy, teplotu nechá', JSON.stringify(cip));
  // vlastní slunce: oba úhly, stínová mapa se přepočte bez chyby
  await tahni('slunceAz', 300);
  const sl = await Z(() => ({ ...window.ZIVE.VZ.jemne }));
  ok(sl.slunceAz === 300 && typeof sl.slunceVys === 'number', `vlastní slunce: směr 300°, výška ${sl.slunceVys}°`);
  await page.screenshot({ path: 'snimky/zive3d-podrobne.png' });
  // texty a čísla se vejdou (žádné přetečení vodorovně)
  const siroke = await Z(() => {
    const out = [];
    for (const el of document.querySelectorAll('.m3-panel *')) {
      if (el.children.length || !el.textContent.trim() || !el.offsetParent) continue;
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.push(el.textContent.trim().slice(0, 30));
    }
    for (const s of document.querySelectorAll('.m3 .jem > span, .m3 .jem > b')) if (s.offsetParent && s.offsetHeight > 22) out.push(`zalomené „${s.textContent}“`);
    return out;
  });
  ok(!siroke.length, 'texty v panelu se vejdou', siroke.join(', '));
  // Uložit jako… → název → Enter → soubor
  await page.click('.m3 [data-pv="uloz"]');
  await page.fill('.m3 [data-pvnazev]', 'Zkouška teplá');
  await page.press('.m3 [data-pvnazev]', 'Enter');
  await page.waitForFunction(() => window.ZIVE.VLASTNI.some((p) => p.nazev === 'Zkouška teplá'), null, { timeout: 5000 });
  const soubor = JSON.parse(fs.readFileSync(SOUBOR, 'utf8'));
  const ulozena = soubor.find((p) => p.nazev === 'Zkouška teplá');
  ok(ulozena?.jemne?.teplota === 0.6 && ulozena.obrysy === 2 && ulozena.jemne.slunceAz === 300 && !ulozena.sezona, 'uloženo do volby/predvolby3d.json (teplota, obrysy, slunce, bez období)', JSON.stringify(ulozena));
  const klic = await Z(() => Object.keys(window.ZIVE.PREDVOLBY).find((k) => window.ZIVE.PREDVOLBY[k].nazev === 'Zkouška teplá'));
  ok(await Z((k) => window.ZIVE.jePredvolba(k), klic), 'po uložení je předvolba vybraná');
  // jiná předvolba a zpět šipkou ← na konec seznamu = moje
  await Z(() => window.ZIVE.pouzijPredvolbu('izomapa'));
  await page.keyboard.press('ArrowLeft');
  const nazpet = await Z((k) => ({ je: window.ZIVE.jePredvolba(k), j: window.ZIVE.VZ.jemne }), klic);
  ok(nazpet.je && nazpet.j.teplota === 0.6, 'šipka ← vrátí vlastní předvolbu i s podrobnostmi', JSON.stringify(nazpet));
  // Přepsat: změna kontrastu, uloží se pod stejným jménem
  await tahni('kontrast', 1.3);
  await page.click('.m3 [data-pv="prepis"]');
  await page.waitForFunction(() => window.ZIVE.VLASTNI.find((p) => p.nazev === 'Zkouška teplá')?.jemne?.kontrast === 1.3, null, { timeout: 5000 });
  const poPrepisu = JSON.parse(fs.readFileSync(SOUBOR, 'utf8')).filter((p) => p.nazev === 'Zkouška teplá');
  ok(poPrepisu.length === 1 && poPrepisu[0].jemne.kontrast === 1.3, 'Přepsat: jedna předvolba s novým kontrastem');
  // psaní názvu nepřepíná pixel (klávesa P)
  await page.click('.m3 [data-pv="uloz"]');
  const pix0 = await Z(() => window.ZIVE.pix);
  await page.type('.m3 [data-pvnazev]', 'Pp');
  ok(await Z(() => window.ZIVE.pix) === pix0, 'psaní do názvu nemění pixel (P)');
  await page.press('.m3 [data-pvnazev]', 'Escape');
  // Smazat s potvrzením
  await page.click('.m3 [data-pv="smaz"]');
  await page.click('.m3 [data-pv="smazano"]');
  await page.waitForFunction(() => !window.ZIVE.VLASTNI.some((p) => p.nazev === 'Zkouška teplá'), null, { timeout: 5000 });
  ok(!JSON.parse(fs.readFileSync(SOUBOR, 'utf8')).some((p) => p.nazev === 'Zkouška teplá'), 'Smazat: předvolba je pryč i ze souboru');
  // Bez efektů: klávesa B, uniformy jako izomapa, štítek na mapě; změna efektu ho sama zruší
  await Z(() => window.ZIVE.pouzijPredvolbu('tisk'));
  await page.keyboard.press('b');
  const by = await Z(() => ({ v: window.ZIVE.VZ.bypass, polo: window.ZIVE.POST.uniforms.uPolo.value, stitek: !document.querySelector('.m3-stitek').hidden, nazev: document.querySelector('.m3 .listuj .nazev').textContent }));
  ok(by.v === 1 && by.polo === 0 && by.stitek && by.nazev === 'Tisk', 'B = bez efektů (polotón vypnutý, štítek na mapě, předvolba zůstává)', JSON.stringify(by));
  await page.click('.m3 [data-k="zare"][data-v="1"]');
  const by2 = await Z(() => ({ v: window.ZIVE.VZ.bypass, polo: window.ZIVE.POST.uniforms.uPolo.value, zare: window.ZIVE.POST.uniforms.uZare.value }));
  ok(by2.v === 0 && by2.polo > 0 && by2.zare > 0, 'změna efektu zruší Bez efektů', JSON.stringify(by2));
  await page.keyboard.press('b'); await page.click('.m3 [data-bypass]');
  ok(await Z(() => window.ZIVE.VZ.bypass) === 0, 'přepínač v kartě vrátí efekty');
  ok(!chyby.length, 'bez chyb', `\n${chyby.join('\n')}`);
} finally {
  if (puvodni == null) fs.rmSync(SOUBOR, { force: true }); else fs.writeFileSync(SOUBOR, puvodni);
  await browser.close();
}
console.log(vysledky.every(Boolean) ? '\n✅ vše v pořádku' : '\n❌ něco selhalo');
process.exitCode = vysledky.every(Boolean) ? 0 : 1;
