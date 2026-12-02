// Čistý snímek 3D mapy bez ovládání (podklad pro návrhy rozhraní): node nastroje-pavel/zive3d/snimek.mjs kamera=volna out=… [w=1440 h=900 season=autumn]
// kamera=auto: postaví auto na hlavní silnici a 2,5 s jede; kamera=chuze: procházka od středu výřezu.
import { webkit } from 'playwright';

const A = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: +(A.w || 1440), height: +(A.h || 900) } });
await page.goto(`http://127.0.0.1:8793/zive3d.html?dir=build/zive3d/vyrez/namesti&season=${A.season || 'autumn'}`);
await page.evaluate(() => sessionStorage.clear());
await page.reload();
await page.waitForFunction(() => window.READY && window.ZIVE, null, { timeout: 120000 });
await page.addStyleTag({ content: '.m3{display:none!important}' });   // menu (menu.js) schovat
await page.evaluate((k) => {
  const Z = window.ZIVE; Z.VZ.kamera = k; Z.pouzij();
  if (k === 'auto') { const r = Z.AUTA.roads.filter((r) => r.c === 'primary').sort((a, b) => b.L - a.L)[0]; Z.ridic.zacni(r.w[0][0], r.w[0][1]); }
  if (k === 'volna') { Z.cam.zoom = 3.2; Z.cam.updateProjectionMatrix(); Z.controls.update(); }
}, A.kamera || 'volna');
if (A.kamera === 'auto') { await page.mouse.click(700, 450); await page.keyboard.down('ArrowUp'); await page.waitForTimeout(2500); await page.keyboard.up('ArrowUp'); }
await page.waitForTimeout(1500);
await page.evaluate(() => { for (const e of document.querySelectorAll('body > div')) if (/km\/h$/.test(e.textContent)) e.style.visibility = 'hidden'; });
await page.screenshot({ path: A.out || 'snimky/zive3d-cisty.png' });
console.log('✅', A.out);
await browser.close();
