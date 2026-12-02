// Zkouška procházky (běžící server.py): zapne Kamera → Pěšky, drží šipku nahoru, ověří posun, kolize a chyby.
//   node nastroje-pavel/zive3d/chuze.mjs → snimky/zive3d-chuze-start.png, -po-chuzi.png
import { webkit } from 'playwright';

const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
const chyby = [];
page.on('pageerror', (e) => chyby.push(e.message));
await page.goto('http://127.0.0.1:8793/zive3d.html?dir=build/zive3d/vyrez/namesti');
await page.evaluate(() => sessionStorage.clear());
await page.reload();
await page.waitForFunction(() => window.READY && window.ZIVE, null, { timeout: 120000 });
await page.evaluate(() => { window.ZIVE.VZ.kamera = 'chuze'; window.ZIVE.pouzij(); });
await page.waitForTimeout(1500);
const poz = () => page.evaluate(() => { const c = window.ZIVE.chuze; return [+c.poz.x.toFixed(1), +c.poz.y.toFixed(1), +c.y.toFixed(1)]; });
const p0 = await poz();
await page.screenshot({ path: 'snimky/zive3d-chuze-start.png' });
await page.mouse.click(450, 300);                               // fokus na plátno
await page.keyboard.down('ArrowUp'); await page.waitForTimeout(3000); await page.keyboard.up('ArrowUp');
await page.waitForTimeout(500);
const p1 = await poz();
await page.screenshot({ path: 'snimky/zive3d-chuze-po-chuzi.png' });
console.log('start', p0, '→ po 3 s', p1, `ušel ${Math.hypot(p1[0] - p0[0], p1[1] - p0[1]).toFixed(1)} m (čekáno ~4,8 m, míň = narazil)`);
// kolize: každý bod 2 m kolem musí být volný, nebo stojím u překážky; uvnitř domu stát nesmím
const kontrola = await page.evaluate(() => {
  const c = window.ZIVE.chuze; return { volnoTady: c.volno(c.poz.x, c.poz.y) };
});
console.log('stojím na volném místě:', kontrola.volnoTady ? '✅' : '❌');
// náraz: postavit se k cíli, otočit se k němu a 4 s jít (dům u náměstí; Stará Morava jižně od cesty u řeky)
for (const [jm, cx, cy] of [['dům', 312, 484], ['řeka', 285, 428]]) {
  const st = await page.evaluate(([cx, cy]) => {
    const c = window.ZIVE.chuze; c.zacni(cx + 12, cy + 12, 0);
    c.yaw = Math.atan2(cy - c.poz.y, cx - c.poz.x); return [c.poz.x, c.poz.y];
  }, [cx, cy]);
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(4000); await page.keyboard.up('ArrowUp');
  const k = await page.evaluate(() => { const c = window.ZIVE.chuze; return [c.poz.x, c.poz.y, c.volno(c.poz.x, c.poz.y)]; });
  await page.screenshot({ path: `snimky/zive3d-chuze-naraz-${jm === 'dům' ? 'dum' : 'reka'}.png` });
  console.log(`${jm}: ušel ${Math.hypot(k[0] - st[0], k[1] - st[1]).toFixed(1)} m z ~6,4, zůstal venku ${k[2] ? '✅' : '❌'}`);
}
const most = await page.evaluate(() => { const c = window.ZIVE.chuze; return [c.mostovka(455, 520), c.zem(455, 520), c.volno(455, 520)]; });
console.log(`most u [455, 520]: mostovka ${most[0]?.toFixed(1)} m, zem ${most[1].toFixed(1)} m, volno ${most[2] ? '✅' : '❌'}`);
const fps = await page.evaluate(() => window.ZIVE.MERENI.at(-1)?.fps);
console.log(`${fps} snímků/s`);
console.log(chyby.length ? `❌ chyby:\n${chyby.join('\n')}` : '✅ bez chyb');
await browser.close();
