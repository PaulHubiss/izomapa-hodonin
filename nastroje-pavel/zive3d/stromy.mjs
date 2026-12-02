// Zkouška stromů ve 3D (běžící server.py): tvary a počty stromů v nich, částice (listí, sníh) po chvíli, chyby.
//   node nastroje-pavel/zive3d/stromy.mjs [season=autumn]
import { webkit } from 'playwright';

const A = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const browser = await webkit.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
const chyby = [];
page.on('pageerror', (e) => chyby.push(e.message));
await page.goto(`http://127.0.0.1:8793/zive3d.html?dir=build/zive3d/vyrez/namesti&season=${A.season || 'summer'}`);
await page.evaluate(() => sessionStorage.clear());
await page.reload();
await page.waitForFunction(() => window.READY && window.ZIVE, null, { timeout: 120000 });
await page.evaluate(() => { window.ZIVE.VZ.stromy = '3d'; window.ZIVE.pouzij(); });
const tvary = await page.evaluate(() => window.ZIVE.STROMY.meshe.map((m) => `${m.count}×${m.geometry.attributes.position.count / 3} tr.`));
console.log('tvary (stromů × trojúhelníků):', tvary.join(', '));
await page.waitForTimeout(4000);
console.log('po 4 s:', JSON.stringify(await page.evaluate(() => window.ZIVE.STROMY.pocty())));
console.log(chyby.length ? `❌ chyby:\n${chyby.join('\n')}` : '✅ bez chyb');
await browser.close();
