// Kolik procesoru stojí prostředníci z functions/api/ (Worker má na tarifu zdarma limit 10 ms na volání).
// Stáhne stejná data jako Worker a změří jen zpracování (síť se do limitu nepočítá). M5 je rychlejší než
// server Cloudflaru, takže jde o poměry mezi prostředníky, ne o přesná čísla na Cloudflaru.
//   node nastroje-pavel/mereni_prostredniku.mjs
// Vzniklo 2026-12-01: hlídač spotřeby (Spolecne-nastroje/ucty/cloudflare_spotreba.mjs) ukázal u hodonin-mapa až 12,6 ms.
import { ZDROJE } from '../functions/api/program.js';
import { preved, UA } from '../functions/api/vyluky.js';

const OPAKOVANI = 30;
const zmer = (jmeno, kb, f) => {
  for (let i = 0; i < 3; i++) f();                       // zahřátí (Worker bývá často „studený“, viz poznámka na konci)
  const t = [];
  for (let i = 0; i < OPAKOVANI; i++) { const a = performance.now(); f(); t.push(performance.now() - a); }
  t.sort((x, y) => x - y);
  console.log(`${jmeno.padEnd(34)} ${String(kb).padStart(5)} kB   medián ${t[t.length >> 1].toFixed(2)} ms   nejhorší ${t.at(-1).toFixed(2)} ms`);
};
const studene = (jmeno, f) => { const a = performance.now(); f(); console.log(`${jmeno.padEnd(34)} první běh ${(performance.now() - a).toFixed(2)} ms`); };

const vyl = await (await fetch('https://www.idsjmk.cz/api/web/lockout', { headers: { 'user-agent': UA, accept: 'application/json' } })).text();
studene('výluky (každé volání)', () => preved(JSON.parse(vyl), 'Hodonínsko'));
zmer('výluky (každé volání)', (vyl.length / 1024) | 0, () => preved(JSON.parse(vyl), 'Hodonínsko'));

for (const [id, z] of Object.entries(ZDROJE)) {
  const html = await (await fetch(z.url, { headers: { 'user-agent': UA } })).text();
  studene(`program ${id} (1× za hodinu)`, () => z.cti(html, z.zaklad));
  zmer(`program ${id} (1× za hodinu)`, (html.length / 1024) | 0, () => z.cti(html, z.zaklad));
}
