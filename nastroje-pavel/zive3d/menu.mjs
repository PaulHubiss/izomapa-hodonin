// Zkouška levého menu 3D mapy (běžící server.py): všechny sekce, texty se vejdou, panel se vejde nebo posouvá,
// posuvník hodin, vlnky, režim za volantem (herní lišta, ukazatele, rychloměr), Esc, konec jízdy, chyby.
//   node nastroje-pavel/zive3d/menu.mjs [w=1440 h=860] → snimky/zive3d-menu-<sekce>.png
import { webkit } from 'playwright';

const A = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: +(A.w || 1440), height: +(A.h || 860) } });
const chyby = [];
page.on('pageerror', (e) => chyby.push(e.message));
page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('custom_models')) chyby.push(`${r.status()} ${r.url()}`); });
await page.goto('http://127.0.0.1:8793/zive3d.html?dir=build/zive3d/vyrez/namesti&season=autumn');
await page.evaluate(() => { sessionStorage.clear(); localStorage.removeItem('zive3d:videl'); });
await page.reload();
await page.waitForFunction(() => window.READY && window.ZIVE, null, { timeout: 120000 });
await page.waitForTimeout(800);
const kontrola = () => page.evaluate(() => {
  const out = [], p = document.querySelector('.m3-panel');
  for (const el of document.querySelectorAll('.m3 *')) {
    if (el.children.length || !el.textContent.trim() || !el.offsetParent) continue;
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.push(`široké „${el.textContent.trim().slice(0, 30)}“`);
  }
  for (const b of document.querySelectorAll('.m3 .chips button, .m3-rail button')) if (b.offsetParent && b.offsetHeight > (b.closest('.m3-rail') ? 56 : 40)) out.push(`zalomené „${b.textContent.trim()}“ ${b.offsetHeight}px`);
  const r = p.getBoundingClientRect();
  return { out, posun: Math.max(0, p.scrollHeight - p.clientHeight), dole: Math.round(innerHeight - r.bottom) };
});
const klik = (sel) => page.click(sel);
for (const s of ['vzhled', 'pohled', 'mesto', 'hra', 'vice']) {
  await page.evaluate((s) => { const Z = window.ZIVE; Z.MS.sekce = s; Z.MS.otevreny = true; Z.oznac(); }, s);
  await page.waitForTimeout(s === 'vice' ? 1300 : 300);
  const k = await kontrola();
  await page.screenshot({ path: `snimky/zive3d-menu-${s}.png` });
  console.log(`${s}: ${k.out.length ? '❌ ' + k.out.join(', ') : '✅ texty'}${k.posun ? ` · panel se posouvá o ${k.posun} px` : ' · vejde se'}`);
}
// posuvník denní doby: 20:00 = noc, 11:00 = den, slunce jako číslo
await page.evaluate(() => { const Z = window.ZIVE; Z.MS.sekce = 'vzhled'; Z.oznac(); });
const hod = await page.evaluate(async () => {
  const set = (v) => { const s = document.querySelector('.m3 input.den'); s.value = v; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); };
  set(20); const a = { noc: window.ZIVE.VZ.noc, popis: document.querySelector('[data-cas]')?.textContent };
  set(11); return [a, { noc: window.ZIVE.VZ.noc, slunce: window.ZIVE.VZ.slunce }];
});
console.log(hod[0].noc === 1 && hod[1].noc === 0 && hod[1].slunce === 11 ? `✅ hodina: 20:00 noc („${hod[0].popis}“), 11:00 den` : `❌ hodina ${JSON.stringify(hod)}`);
// vlnky
await page.evaluate(() => { const Z = window.ZIVE; Z.MS.sekce = 'mesto'; Z.oznac(); });
await klik('.m3 [data-sw="vlny"]');
const vlny = await page.evaluate(() => { let w = null; window.ZIVE.world.traverse((o) => { const u = o.material?.uniforms?.uVodaR; if (u) w = u.value.w; }); return [window.ZIVE.VZ.vlny, w]; });
console.log(vlny[0] === 0 && vlny[1] === 0 ? '✅ vlnky jdou vypnout' : `❌ vlnky ${vlny}`);
await klik('.m3 [data-sw="vlny"]');
// za volantem: herní lišta, ukazatele, zavřený panel, rychloměr se hýbe
await page.evaluate(() => { const Z = window.ZIVE; Z.MS.sekce = 'pohled'; Z.oznac(); });
await klik('.m3 [data-kamera="auto"]');
await page.waitForTimeout(500);
await page.mouse.click(900, 450);
await page.keyboard.down('ArrowUp'); await page.waitForTimeout(2500); await page.keyboard.up('ArrowUp');
const hra = await page.evaluate(() => ({
  lista: [...document.querySelectorAll('.m3-rail [data-sekce]')].map((b) => b.textContent.trim()).join(' · '),
  zavreny: document.querySelector('.m3-panel').classList.contains('zavreny'),
  tacho: document.querySelector('.m3-hud-tacho:not([hidden]) text')?.textContent ?? null,
  klavesy: !!document.querySelector('.m3-hud-klavesy:not([hidden])')?.getClientRects().length, mise: document.querySelector('.m3-hud-mise')?.textContent.trim(),
}));
await page.screenshot({ path: 'snimky/zive3d-menu-volant.png' });
console.log(hra.zavreny && +hra.tacho > 10 && hra.klavesy ? `✅ za volantem: ${hra.lista} · ${hra.tacho} km/h · ${hra.mise}` : `❌ za volantem ${JSON.stringify(hra)}`);
await page.keyboard.press('Escape');
const esc = await page.evaluate(() => !document.querySelector('.m3-panel').classList.contains('zavreny') && document.querySelector('.m3-rail .on')?.textContent.trim());
await page.screenshot({ path: 'snimky/zive3d-menu-volant-menu.png' });
console.log(esc ? `✅ Esc otevře menu (${esc})` : '❌ Esc');
await klik('.m3-rail .konec');
const konec = await page.evaluate(() => window.ZIVE.VZ.kamera);
console.log(konec === 'volna' ? '✅ Konec vrátí prohlížení' : `❌ konec: ${konec}`);
console.log(chyby.length ? `❌ chyby:\n${chyby.join('\n')}` : '✅ bez chyb');
await browser.close();
