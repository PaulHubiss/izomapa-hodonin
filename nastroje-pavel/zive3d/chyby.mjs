// Načte živou 3D stránku (běžící server.py) a vypíše chyby z konzole a stav načtení. Na ladění shaderů.
//   node nastroje-pavel/zive3d/chyby.mjs [prohlizec=webkit] [dir=build/zive3d/vyrez/namesti]
import { chromium, webkit } from 'playwright';

const A = Object.fromEntries(process.argv.slice(2).map((a) => a.split('=')));
const browser = A.prohlizec === 'chromium' ? await chromium.launch({ args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] }) : await webkit.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
const vypis = [];
page.on('response', (r) => { if (r.status() >= 400) vypis.push(`${r.status()}: ${r.url()}`); });
page.on('pageerror', (e) => vypis.push(`pageerror: ${e.message}`));
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') vypis.push(`${m.type()}: ${m.text().slice(0, 3000)}`); });
await page.goto(`http://127.0.0.1:8793/zive3d.html?dir=${A.dir || 'build/zive3d/vyrez/namesti'}`);
const ok = await page.waitForFunction(() => window.READY, null, { timeout: 60000 }).then(() => true, () => false);
console.log(ok ? '✅ načteno' : '❌ nenačteno do 60 s');
console.log(vypis.join('\n') || '(konzole bez chyb)');
await browser.close();
