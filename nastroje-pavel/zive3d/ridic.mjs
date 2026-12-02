// Zkouška řízení (běžící server.py): Kamera → Za volantem, rozjezd, zatáčka, smyk na ruční, náraz; snímky a chyby.
//   node nastroje-pavel/zive3d/ridic.mjs → snimky/zive3d-ridic-*.png
import { webkit } from 'playwright';

const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
const chyby = [];
page.on('pageerror', (e) => chyby.push(e.message));
await page.goto('http://127.0.0.1:8793/zive3d.html?dir=build/zive3d/vyrez/namesti');
await page.evaluate(() => sessionStorage.clear());
await page.reload();
await page.waitForFunction(() => window.READY && window.ZIVE, null, { timeout: 120000 });
await page.evaluate(() => { window.ZIVE.VZ.kamera = 'auto'; window.ZIVE.pouzij(); });
await page.waitForTimeout(1500);
await page.evaluate(() => {                                     // start na začátku nejdelší hlavní silnice
  const Z = window.ZIVE, r = Z.AUTA.roads.filter((r) => r.c === 'primary').sort((a, b) => b.L - a.L)[0];
  Z.ridic.zacni(r.w[0][0], r.w[0][1]);
});
await page.waitForTimeout(300);
const stav = () => page.evaluate(() => { const r = window.ZIVE.ridic; return { x: +r.poz.x.toFixed(1), y: +r.poz.y.toFixed(1), kmh: Math.round(Math.hypot(r.vx, r.vy) * 3.6), h: +(r.h * 180 / Math.PI).toFixed(0) }; });
await page.screenshot({ path: 'snimky/zive3d-ridic-start.png' });
console.log('start', JSON.stringify(await stav()));
const drz = async (klavesy, ms) => { for (const k of klavesy) await page.keyboard.down(k); await page.waitForTimeout(ms); for (const k of klavesy) await page.keyboard.up(k); };
await page.mouse.click(450, 300);
await drz(['ArrowUp'], 4000);
const s1 = await stav(); console.log('po 4 s plynu', JSON.stringify(s1));
await page.screenshot({ path: 'snimky/zive3d-ridic-jizda.png' });
await drz(['ArrowDown'], 2000);
const s1b = await stav(); console.log('couvání 2 s', JSON.stringify(s1b), `${Math.hypot(s1b.x - s1.x, s1b.y - s1.y).toFixed(1)} m`);
await drz(['ArrowUp', 'ArrowLeft'], 1500);
const s2 = await stav(); console.log('zatáčka vlevo 1,5 s', JSON.stringify(s2), `otočení ${s2.h - s1.h}°`);
await drz(['ArrowUp', 'ArrowRight', 'Space'], 1200);
const s3 = await stav(); console.log('smyk vpravo s ruční', JSON.stringify(s3));
await page.screenshot({ path: 'snimky/zive3d-ridic-smyk.png' });
await drz(['ArrowUp'], 6000);                                   // dlouho rovně: buď jede, nebo narazí
const s4 = await stav();
console.log('6 s rovně', JSON.stringify(s4));
await page.screenshot({ path: 'snimky/zive3d-ridic-konec.png' });
await page.keyboard.press('Enter');
await page.waitForTimeout(300);
console.log('Enter = zpět na silnici', JSON.stringify(await stav()));
const fps = await page.evaluate(() => window.ZIVE.MERENI.at(-1)?.fps);
console.log(`${fps} snímků/s`);
console.log(chyby.length ? `❌ chyby:\n${chyby.join('\n')}` : '✅ bez chyb');
await browser.close();
