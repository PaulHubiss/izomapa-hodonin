// ---------- živá 3D zkouška (nastroje-pavel/zive3d, napady/3D-MAPA.md) ----------
// Připojuje se ZA scénu z render.html místo kreslení dlaždic (sestav.py). Používá jeho proměnné:
// world, cam, camDir, renderer, rt, post, postScene, postCam, CLIP, BG, ALPHA, PARAMS, pamVyska, EL, allMats, SEASON, VYR,
// SUN, shadowRT, FLOOR, HE, scene.
// Parametry adresy: fx, fy = střed výřezu v místních souřadnicích čtverce (m), r = poloměr výřezu (m),
// pix = kolik pixelů obrazovky na jeden pixel scény (pixelace), stin = velikost stínové mapy (v sestav.py), season.
// Panel Vzhled: kamera (volná, dron, z ulice), pixel, obrysy, stínování koutů, kreslené barvy, maketa, film, barvy,
// den/noc, slunce, počasí, mlha, roční období, uložení obrázku; pod sekcemi Podrobně = posuvníky (JEMNE, VZ.jemne) a vlastní
// předvolby ve volby/predvolby3d.json (server.py), napady/3D-MAPA.md kap. 4.1. Efekty jsou v jednom dokončovacím průchodu (POST), aby
// to unesl telefon; noc = denní obraz ztmavený + obraz světel (uLights) se září; slunce = nová stínová mapa.
// Roční období mění povrch a kresbu stromů, které se staví při načtení → přenačtení s uloženým pohledem (sessionStorage).
const NACTENO = performance.now();                               // od začátku načítání stránky po hotovou scénu
const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
// balíček výřezu (vyrez.py): střed a velikost z výřezu, bez kruhového ořezu (okraj je řez zeminou)
const FX = VYR ? (VYR.x0 + VYR.x1) / 2 : parseFloat(PARAMS.fx ?? '0'), FY = VYR ? (VYR.y0 + VYR.y1) / 2 : parseFloat(PARAMS.fy ?? '0');
const RAD = VYR ? (VYR.x1 - VYR.x0) / 2 : parseFloat(PARAMS.r ?? '300');
const FZ = pamVyska(FX, FY);
if (!VYR) CLIP.value.set(FX, -FY, RAD);                         // okolí dál než RAD se nekreslí (shader zahodí)
const DOTYK = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
const vyskaTerenu = (x, z) => pamVyska(x, -z);                  // three (x, z) → výška terénu

// ---------- nastavení vzhledu (přežije přenačtení kvůli ročnímu období) ----------
const KLIC = `zive3d4:${PARAMS.dir || ''}`;                     // 2 = pixel 1×, 3 = 3D stromy, 4 = levé menu a hodina 0–24 (staré nastavení neplatí)
const ULOZENO = (() => { try { return JSON.parse(sessionStorage.getItem(KLIC) || 'null'); } catch { return null; } })();
const VZ = Object.assign({
  kamera: 'volna', pix: Math.max(1, Math.min(4, Math.round(parseFloat(PARAMS.pix ?? '1')))), obrysy: 1, kouty: 0, kreslene: 0,
  maketa: 0, film: 0, barvy: 'prirozene', noc: 0, hodina: 21, slunce: 'puvodni', pocasi: 'jasno', mlha: 0, zivot: 1, auta: 1, stromy: '3d', vlny: 1, realny: 0, jemne: {}, bypass: 0,
  zare: 0, paprsky: 0, ostrost: 0, poloton: 0, paleta: 'ne', pozadi: 'mapa', crt: 0, detaily: 1,
}, ULOZENO?.vz || {});
if (!VZ.jemne || typeof VZ.jemne !== 'object') VZ.jemne = {};
const BARVY = {                                                   // násobení, posun, sytost, kontrast, vinětace
  prirozene: { t: [1, 1, 1], l: [0, 0, 0], s: 1, c: 1, v: 0, nazev: 'Přirozené' },
  zlata: { t: [1.12, 1.0, 0.8], l: [0.03, 0.012, 0], s: 1.12, c: 1.05, v: 0.3, nazev: 'Zlatá hodinka' },
  retro: { t: [1.04, 1.0, 0.86], l: [0.07, 0.06, 0.05], s: 0.72, c: 0.88, v: 0.4, nazev: 'Retro pohlednice' },
  rano: { t: [0.9, 0.98, 1.1], l: [0.02, 0.035, 0.06], s: 0.85, c: 0.95, v: 0.15, nazev: 'Chladné ráno' },
  sepie: { t: [1.1, 0.93, 0.72], l: [0.03, 0.02, 0.0], s: 0.0, c: 1.02, v: 0.35, nazev: 'Sépie' },
  syte: { t: [1, 1, 1], l: [0, 0, 0], s: 1.4, c: 1.08, v: 0.1, nazev: 'Sytě' },
};
// slunce: hodina → směr (azimut od severu po směru hodin, výška nad obzorem); 'puvodni' = jako v mapě
const SLUNCE = { puvodni: null, rano: 8, poledne: 12, odpoledne: 15.5, vecer: 18.5 };
const SUN0 = SUN.clone();
// předvolby: celá kombinace vzhledu jedním klepnutím (kameru nemění); sezona = přenačtení s jiným obdobím
const ZAKLAD = { pix: 1, obrysy: 1, kouty: 0, kreslene: 0, maketa: 0, film: 0, barvy: 'prirozene', noc: 0, hodina: 21, slunce: 'puvodni', pocasi: 'jasno', mlha: 0,
  zare: 0, paprsky: 0, ostrost: 0, poloton: 0, paleta: 'ne',     // efekty z 2026-12-02 (Pavel: všechny čtyři)
  pozadi: 'mapa', crt: 0 };                                       // 2. várka 2026-12-02 (obloha, CRT; křivka a světla jen v Podrobně)
// palety (vlastní, ne převzaté ze hry): nejbližší barva, volitelně s rozptýlením (dithering)
const PALETY = {
  ne: { nazev: 'Ne' }, urovne: { nazev: 'Úrovně' },
  retro: { nazev: 'Retro 16', b: ['#14121a', '#3d3f4a', '#7c7f8a', '#e8e6df', '#6b2a24', '#c4473a', '#e8893a', '#f2d35b', '#2f4a2a', '#4f8a3c', '#a6c96a', '#1f3157', '#3c6fb0', '#8cc3e6', '#7a5233', '#d9a982'] },
  plakat: { nazev: 'Plakát', b: ['#1d2b3a', '#c8553d', '#f2a541', '#f4ecd8', '#2a7f7a', '#6b8f3f', '#8a6a4f'] },
  displej: { nazev: 'Displej', b: ['#1e2f1a', '#3f5f2c', '#86a35a', '#cfdc9e'] },
};
const PREDVOLBY = {
  izomapa: { nazev: 'Jako izomapa' },
  maketa: { nazev: 'Maketa na stole', maketa: 2, film: 1, slunce: 'odpoledne', barvy: 'syte', kouty: 1 },
  zlata: { nazev: 'Zlatá hodinka', slunce: 'vecer', barvy: 'zlata', mlha: 1, film: 1 },
  ranni: { nazev: 'Ranní opar', slunce: 'rano', barvy: 'rano', mlha: 2 },
  dest: { nazev: 'Deštivé odpoledne', slunce: 'odpoledne', pocasi: 'dest', barvy: 'rano', mlha: 1, film: 1 },
  pohlednice: { nazev: 'Retro pohlednice', slunce: 'poledne', barvy: 'retro', film: 2 },
  komiks: { nazev: 'Komiks', pix: 3, obrysy: 2, kreslene: 1, kouty: 1, barvy: 'syte' },
  noc: { nazev: 'Noční město', noc: 1, mlha: 1, film: 1 },
  zima: { nazev: 'Zimní večer', sezona: 'winter', noc: 1, hodina: 18, pocasi: 'snih', mlha: 1, barvy: 'rano' },
  noc_plyne: { nazev: 'Den za minutu', noc: 1, hodina: 'plyne', film: 1 },
  podzim: { nazev: 'Podzimní odpoledne', sezona: 'autumn', slunce: 'odpoledne', barvy: 'zlata', pocasi: 'mraky', film: 1 },
  // s efekty z 2026-12-02
  zare: { nazev: 'Noční záře', noc: 1, zare: 2, mlha: 1, film: 1 },
  paprsky: { nazev: 'Ranní paprsky', slunce: 'rano', mlha: 1, paprsky: 2, barvy: 'rano' },
  tisk: { nazev: 'Tisk', poloton: 1, obrysy: 0, barvy: 'retro' },
  hra: { nazev: 'Retro hra', pix: 3, paleta: 'retro', obrysy: 2 },
  // 2. várka (obloha, CRT, křivka)
  crt: { nazev: 'Stará obrazovka', crt: 2, pix: 2, barvy: 'syte', pozadi: 'cas' },
  soumrak: { nazev: 'Soumrak', noc: 1, hodina: 16.5, slunce: 16.5, pozadi: 'cas', zare: 1, barvy: 'zlata' },
  hvezdna: { nazev: 'Hvězdná noc', noc: 1, hodina: 22, pozadi: 'cas', zare: 1, mlha: 1 },
};
const predvolbaVZ = (p) => { const { nazev, sezona, vlastni, jemne, ...v } = PREDVOLBY[p]; return { ...ZAKLAD, ...v, jemne: { ...(jemne || {}) } }; };
// vlastní předvolby (Pavel 2026-12-02): volby/predvolby3d.json přes server.py (GET/POST /predvolby3d), v gitu → M5 i M2
const VESTAVENE = Object.keys(PREDVOLBY);
let VLASTNI = await fetch('/predvolby3d', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : [])).catch(() => []);
function obnovPredvolby() {
  for (const k of Object.keys(PREDVOLBY)) if (!VESTAVENE.includes(k)) delete PREDVOLBY[k];
  VLASTNI.forEach((p, i) => { PREDVOLBY[`u${i}`] = { ...p, vlastni: 1 }; });
}
obnovPredvolby();

// ---------- podrobné nastavení efektů (posuvníky „Podrobně“ v menu Vzhled) ----------
// VZ.jemne = jen hodnoty, které člověk posunul; ostatní se berou z čipu (z). Přepnutí čipu skupiny (sk) její
// posunuté hodnoty zahodí, takže čip = rychlá volba úrovně, posuvníky = doladění uvnitř ní.
const FL = (v) => [0, 0.6, 1.0][v.film] ?? 0;
const BAR = (v) => BARVY[v.barvy] || BARVY.prirozene;
const JEMNE = {
  slunceAz: { sk: 'slunce', z: () => Math.round(uhlySlunce().az), min: 0, max: 360, krok: 1, t: 'Směr', u: '°' },
  slunceVys: { sk: 'slunce', z: () => Math.round(uhlySlunce().el), min: 5, max: 85, krok: 1, t: 'Výška', u: '°' },
  mlhaHustota: { sk: 'mlha', z: (v) => [0, 1, 2.2][v.mlha] ?? 0, min: 0.2, max: 3.5, krok: 0.05, t: 'Hustota' },
  mlhaOd: { sk: 'mlha', z: () => 0, min: -300, max: 600, krok: 10, t: 'Začátek', u: 'm' },
  mlhaBarva: { sk: 'mlha', z: () => 0, min: -1, max: 1, krok: 0.05, t: 'Barva', kraje: ['chladná', 'teplá'] },
  mrakyStin: { sk: 'pocasi', z: (v) => (v.pocasi === 'jasno' ? 0 : 0.32), min: 0, max: 0.7, krok: 0.01, t: 'Stín mraků' },
  mrakyPokryti: { sk: 'pocasi', z: () => 0.5, min: 0, max: 1, krok: 0.01, t: 'Pokrytí' },
  dest: { sk: 'pocasi', z: (v) => (v.pocasi === 'dest' ? 1 : 0), min: 0, max: 2, krok: 0.05, t: 'Déšť' },
  sero: { sk: 'pocasi', z: (v) => (v.pocasi === 'dest' ? 0.18 : 0), min: 0, max: 0.5, krok: 0.01, t: 'Šero' },
  snih: { sk: 'pocasi', z: (v) => (v.pocasi === 'snih' ? 1 : 0), min: 0, max: 2, krok: 0.05, t: 'Sněžení' },
  obrysSila: { sk: 'obrysy', z: (v) => [0, 1, 1.8][v.obrysy] ?? 0, min: 0.1, max: 2.5, krok: 0.05, t: 'Síla' },
  obrysTl: { sk: 'obrysy', z: () => 1, min: 1, max: 3, krok: 0.25, t: 'Tloušťka', u: 'px' },
  koutySila: { sk: 'kouty', z: (v) => (v.kouty ? 1 : 0), min: 0.1, max: 2, krok: 0.05, t: 'Síla' },
  koutyDosah: { sk: 'kouty', z: () => 1, min: 0.5, max: 2.5, krok: 0.05, t: 'Dosah', u: '×' },
  odstiny: { sk: 'kreslene', z: () => 5, min: 2, max: 12, krok: 1, t: 'Odstínů', u: '' },
  jas: { sk: 'barvy', z: () => 0, min: -0.3, max: 0.3, krok: 0.01, t: 'Jas' },
  teplota: { sk: 'barvy', z: () => 0, min: -1, max: 1, krok: 0.02, t: 'Teplota', kraje: ['chladná', 'teplá'] },
  nadech: { sk: 'barvy', z: () => 0, min: -1, max: 1, krok: 0.02, t: 'Nádech', kraje: ['zelená', 'purpurová'] },
  stiny: { sk: 'barvy', z: () => 0, min: -0.1, max: 0.15, krok: 0.005, t: 'Zdvih stínů', n: 200 },
  sytost: { sk: 'barvy', z: (v) => BAR(v).s, min: 0, max: 2, krok: 0.01, t: 'Sytost' },
  kontrast: { sk: 'barvy', z: (v) => BAR(v).c, min: 0.5, max: 1.6, krok: 0.01, t: 'Kontrast' },
  vineta: { sk: 'barvy', z: (v) => BAR(v).v, min: 0, max: 1, krok: 0.01, t: 'Vinětace' },
  tiltSila: { sk: 'maketa', z: (v) => [0, 0.6, 1.0][v.maketa] ?? 0, min: 0.1, max: 1.6, krok: 0.02, t: 'Rozostření' },
  tiltPas: { sk: 'maketa', z: () => 0.12, min: 0, max: 0.4, krok: 0.01, t: 'Ostrý pás' },
  tiltPoloha: { sk: 'maketa', z: () => 0, min: -0.3, max: 0.3, krok: 0.01, t: 'Poloha pásu' },
  tiltSytost: { sk: 'maketa', z: () => 0.6, min: 0, max: 1, krok: 0.02, t: 'Sytost' },
  zrno: { sk: 'film', z: (v) => 0.07 * FL(v), min: 0, max: 0.2, krok: 0.005, t: 'Zrno', n: 500 },
  filmNadech: { sk: 'film', z: (v) => 0.5 * FL(v), min: 0, max: 1, krok: 0.02, t: 'Tónování' },
  filmKrivka: { sk: 'film', z: (v) => 0.3 * FL(v), min: 0, max: 1, krok: 0.02, t: 'Křivka' },
  filmLemy: { sk: 'film', z: (v) => 0.03 * FL(v), min: 0, max: 0.08, krok: 0.002, t: 'Barevné lemy', n: 1250 },
  filmVineta: { sk: 'film', z: (v) => 0.3 * FL(v), min: 0, max: 0.6, krok: 0.01, t: 'Vinětace' },
  zareSila: { sk: 'zare', z: (v) => [0, 0.6, 1.2][v.zare] ?? 0, min: 0.1, max: 2.5, krok: 0.05, t: 'Síla' },
  zareDosah: { sk: 'zare', z: () => 1, min: 0.5, max: 3, krok: 0.05, t: 'Dosah', u: '×' },
  zarePrah: { sk: 'zare', z: () => 0.75, min: 0.3, max: 0.98, krok: 0.01, t: 'Práh' },
  paprskySila: { sk: 'paprsky', z: (v) => [0, 0.5, 1][v.paprsky] ?? 0, min: 0.1, max: 2, krok: 0.05, t: 'Síla' },
  paprskyDelka: { sk: 'paprsky', z: () => 1, min: 0.3, max: 2.5, krok: 0.05, t: 'Délka', u: '×' },
  paprskyPrah: { sk: 'paprsky', z: () => 0.42, min: 0.15, max: 0.9, krok: 0.01, t: 'Práh' },
  ostrostSila: { sk: 'ostrost', z: () => 1, min: 0.1, max: 2, krok: 0.05, t: 'Rozostření' },
  ostrostHloubka: { sk: 'ostrost', z: () => 60, min: 5, max: 400, krok: 5, t: 'Ostrá hloubka', u: 'm' },
  polotonVel: { sk: 'poloton', z: () => 5, min: 2, max: 14, krok: 0.5, t: 'Velikost', u: 'px' },
  polotonUhel: { sk: 'poloton', z: () => 45, min: 0, max: 90, krok: 1, t: 'Úhel rastru', u: '°' },
  polotonSila: { sk: 'poloton', z: () => 1, min: 0.1, max: 1, krok: 0.02, t: 'Krytí' },
  ditherSila: { sk: 'paleta', z: () => 1, min: 0, max: 1.5, krok: 0.05, t: 'Rozptýlení' },
  ditherVel: { sk: 'paleta', z: () => 1, min: 1, max: 4, krok: 1, t: 'Zrno rastru', u: 'px' },
  urovne: { sk: 'paleta', z: () => 4, min: 2, max: 8, krok: 1, t: 'Úrovní', u: '' },
  // obloha a pozadí (čip Pozadí: Jako mapa / Podle času / Vlastní); odstíny a jas jen u Vlastní, hvězdy v noci u obou
  nebeH: { sk: 'pozadi', z: () => 215, min: 0, max: 360, krok: 1, t: 'Odstín nahoře', u: '°' },
  nebeD: { sk: 'pozadi', z: () => 25, min: 0, max: 360, krok: 1, t: 'Odstín dole', u: '°' },
  nebeJas: { sk: 'pozadi', z: () => 0.45, min: 0.05, max: 0.9, krok: 0.01, t: 'Jas' },
  nebeSyt: { sk: 'pozadi', z: () => 0.45, min: 0, max: 1, krok: 0.01, t: 'Sytost' },
  hvezdy: { sk: 'pozadi', z: () => 0.7, min: 0, max: 1.5, krok: 0.05, t: 'Hvězdy' },
  // tónová křivka a dělené tónování (bez čipu, výchozí = beze změny)
  cerna: { sk: 'tony', z: () => 0, min: -0.15, max: 0.3, krok: 0.005, t: 'Černá', n: 200 },
  bila: { sk: 'tony', z: () => 0, min: -0.3, max: 0.3, krok: 0.005, t: 'Bílá', n: 200 },
  tStiny: { sk: 'tony', z: () => 0, min: -1, max: 1, krok: 0.02, t: 'Stíny' },
  tStred: { sk: 'tony', z: () => 0, min: -1, max: 1, krok: 0.02, t: 'Střední tóny' },
  tSvetla: { sk: 'tony', z: () => 0, min: -1, max: 1, krok: 0.02, t: 'Světla' },
  splitSila: { sk: 'tony', z: () => 0, min: 0, max: 1, krok: 0.02, t: 'Síla' },
  splitSt: { sk: 'tony', z: () => 215, min: 0, max: 360, krok: 1, t: 'Odstín stínů', u: '°' },
  splitSv: { sk: 'tony', z: () => 40, min: 0, max: 360, krok: 1, t: 'Odstín světel', u: '°' },
  splitVyv: { sk: 'tony', z: () => 0, min: -1, max: 1, krok: 0.02, t: 'Vyvážení', kraje: ['stíny', 'světla'] },
  // CRT monitor (čip Ne / Jemný / Silný)
  crtRadky: { sk: 'crt', z: (v) => [0, 0.22, 0.45][v.crt] ?? 0, min: 0, max: 0.8, krok: 0.01, t: 'Řádky' },
  crtMaska: { sk: 'crt', z: (v) => [0, 0.08, 0.18][v.crt] ?? 0, min: 0, max: 0.3, krok: 0.01, t: 'Maska RGB', n: 333 },
  crtZakr: { sk: 'crt', z: (v) => [0, 0.05, 0.11][v.crt] ?? 0, min: 0, max: 0.25, krok: 0.005, t: 'Zakřivení', n: 400 },
  crtJas: { sk: 'crt', z: (v) => [1, 1.12, 1.28][v.crt] ?? 1, min: 0.8, max: 1.6, krok: 0.01, t: 'Jas' },
  // noční světla (lampy, okna, auta) a příroda (stromy.js)
  svJas: { sk: 'svetla', z: () => 1, min: 0, max: 3, krok: 0.05, t: 'Jas světel', u: '×' },
  svBarva: { sk: 'svetla', z: () => 0, min: -1, max: 1, krok: 0.05, t: 'Barva světel', kraje: ['studená', 'teplá'] },
  vitr: { sk: 'priroda', z: () => 1, min: 0, max: 4, krok: 0.05, t: 'Vítr', u: '×' },
  listi: { sk: 'priroda', z: () => 1, min: 0, max: 5, krok: 0.1, t: 'Padání listí', u: '×' },
  snihStromy: { sk: 'priroda', z: () => 1, min: 0, max: 5, krok: 0.1, t: 'Sníh z korun', u: '×' },
};
// obloha „Podle času“: barva nahoře a dole podle hodiny (noc, svítání, den, soumrak), lineárně mezi body
// (časy jako noc v kresli(): rozednívání 6:20–7:55, soumrak 15:35–17:10)
const NEBE_CAS = [[0, '#0b1430', '#18233f'], [5.9, '#0e1a3c', '#22305a'], [6.9, '#5d6fae', '#f0a487'], [8.3, '#86b3e0', '#e6dcc8'],
  [12, '#8fbde6', '#dde9ef'], [15.2, '#87acd8', '#ead6b4'], [16.3, '#4b5b9c', '#f08a5a'], [17.2, '#1a2350', '#5b3d5e'], [18.2, '#0b1430', '#18233f'], [24, '#0b1430', '#18233f']];
const hexV = (h, v) => { const n = parseInt(h.slice(1), 16); return v.set((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
function nebePodleCasu(h, hore, dole) {
  let i = 0; while (i < NEBE_CAS.length - 2 && NEBE_CAS[i + 1][0] <= h) i++;
  const [h0, t0, d0] = NEBE_CAS[i], [h1, t1, d1] = NEBE_CAS[i + 1], f = Math.min(1, Math.max(0, (h - h0) / (h1 - h0)));
  hore.copy(hexV(t0, _a)).lerp(hexV(t1, _b), f); dole.copy(hexV(d0, _a)).lerp(hexV(d1, _b), f);
}
const hsl = (st, s, l, v) => { const c = new THREE.Color().setHSL(((st % 360) + 360) % 360 / 360, s, l); return v.set(c.r, c.g, c.b); };
const J = (k, v = VZ) => v.jemne?.[k] ?? JEMNE[k].z(v);
// posunuté hodnoty bez těch, které se rovnají výchozí (předvolba se pozná i po návratu posuvníku)
function cistJemne(v) {
  const o = {};
  for (const [k, x] of Object.entries(v.jemne || {})) if (JEMNE[k] && Math.abs(x - JEMNE[k].z(v)) > 1e-6) o[k] = x;
  if ('slunceAz' in (v.jemne || {}) || 'slunceVys' in (v.jemne || {})) { o.slunceAz = J('slunceAz', v); o.slunceVys = J('slunceVys', v); }   // vlastní slunce = obě
  return o;
}
function zrusSkupinu(sk) { if (VZ.jemne) for (const k of Object.keys(VZ.jemne)) if (JEMNE[k]?.sk === sk) delete VZ.jemne[k]; }

// ---------- kamery ----------
renderer.domElement.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;display:block;touch-action:none';
const target = new THREE.Vector3(FX, FZ, -FY);
cam.position.copy(target).addScaledVector(camDir, 4000);
cam.near = 3000; cam.far = 5000; cam.zoom = 1;
const controls = new OrbitControls(cam, renderer.domElement);
controls.target.copy(target);
controls.enableDamping = true;
controls.dampingFactor = 0.12;
controls.minPolarAngle = THREE.MathUtils.degToRad(15);
controls.maxPolarAngle = THREE.MathUtils.degToRad(80);
controls.minZoom = 0.4; controls.maxZoom = 30;                  // 30× = chodec asi 20 bodů vysoký (život ve výřezu)
controls.zoomToCursor = true;
controls.update();
controls.saveState();                                            // R = zpět na výchozí pohled
if (ULOZENO?.kam) {
  cam.position.fromArray(ULOZENO.kam.p); controls.target.fromArray(ULOZENO.kam.t); cam.zoom = ULOZENO.kam.z;
  cam.updateProjectionMatrix(); controls.update();
}
// „Z ulice“: perspektivní kamera nízko nad bodem, kolem kterého se otáčí (obrysy a mlha počítají s lineární hloubkou)
const pcam = new THREE.PerspectiveCamera(55, 1, 0.5, 2500);
pcam.layers.mask = cam.layers.mask;                              // stejné vrstvy (stromy ano, tělesa jen pro stíny ne)
const pctl = new OrbitControls(pcam, renderer.domElement);
pctl.enabled = false; pctl.enableDamping = true; pctl.dampingFactor = 0.1;
pctl.minDistance = 6; pctl.maxDistance = 420;
pctl.minPolarAngle = THREE.MathUtils.degToRad(35); pctl.maxPolarAngle = THREE.MathUtils.degToRad(88);
// „Procházka“: stejná perspektivní kamera, řízení z chuze.js (výška očí, kolize s domy, stromy a vodou)
const PREK = PREKAZKY(vyskaTerenu);
const chuze = CHUZE(pcam, renderer.domElement, PREK);
const ridic = AUTA ? RIDIC(pcam, renderer.domElement, PREK) : null;   // hra: Kamera → Za volantem (ridic.js)
let aktivni = cam, actl = controls;
function nastavKameru() {
  if (VZ.kamera === 'auto' && !ridic) VZ.kamera = 'volna';
  const ulice = VZ.kamera === 'ulice', jde = VZ.kamera === 'chuze', ridi = VZ.kamera === 'auto';
  const bod = actl === controls ? controls.target.clone() : actl === pctl ? pctl.target.clone()
    : actl === ridic ? new THREE.Vector3(ridic.poz.x, 0, -ridic.poz.y) : new THREE.Vector3(chuze.poz.x, 0, -chuze.poz.y);
  if (ulice && actl !== pctl) {                                  // z ulice: nad bodem, kam se dívá svrchní kamera (nebo kde stojí chodec)
    const t = bod; t.y = vyskaTerenu(t.x, t.z) + 2;
    const az = Math.atan2(camDir.x, camDir.z);
    pctl.target.copy(t);
    pcam.position.set(t.x + Math.sin(az) * 70 * Math.cos(0.2), t.y + 70 * Math.sin(0.2), t.z + Math.cos(az) * 70 * Math.cos(0.2));
    pctl.update();
  }
  if (jde && actl !== chuze) chuze.zacni(bod.x, -bod.z, Math.atan2(camDir.z, -camDir.x));   // směr chůze = směr pohledu
  if (ridi && actl !== ridic) ridic.zacni(bod.x, -bod.z);         // auto na nejbližší silnici
  const persp = ulice || jde || ridi;
  if (!persp && aktivni === pcam) {                              // zpět nahoru nad bod, kam se díval chodec / kde je auto
    const d = cam.position.clone().sub(controls.target); bod.y = vyskaTerenu(bod.x, bod.z);
    controls.target.copy(bod); cam.position.copy(bod).add(d);
  }
  aktivni = persp ? pcam : cam; actl = ridi ? ridic : jde ? chuze : ulice ? pctl : controls;
  controls.enabled = !persp; pctl.enabled = ulice; chuze.ukaz(jde); ridic?.ukaz(ridi);
  pcam.fov = jde ? 70 : ridi ? 62 : 55; pcam.updateProjectionMatrix();
  menuKamera();                                                   // menu (menu.js): herní lišta a ukazatele, nebo prohlížení
  for (const c of [controls, pctl]) { c.autoRotate = VZ.kamera === 'dron' && c === controls; c.autoRotateSpeed = 0.7; }
}

// ---------- předlohy: den (rt z render.html) a světla v noci (rtL) ----------
const rtL = new THREE.WebGLRenderTarget(2, 2, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
const POST = new THREE.ShaderMaterial({
  uniforms: {
    tC: { value: rt.texture }, tD: { value: rt.depthTexture }, tL: { value: rtL.texture }, px: { value: new THREE.Vector2(1, 1) },
    range: { value: cam.far - cam.near }, uPersp: { value: 0 }, uNear: { value: 0.5 }, uFar: { value: 2500 },
    uInvPV: { value: new THREE.Matrix4() }, uTime: { value: 0 }, uDcil: { value: 1000 },
    uObrys: { value: 1 }, uAO: { value: 0 }, uPoster: { value: 0 }, uTilt: { value: 0 }, uNoc: { value: 0 },
    uMraky: { value: 0 }, uDest: { value: 0 }, uSnih: { value: 0 }, uMlha: { value: 0 },
    uT: { value: new THREE.Vector3(1, 1, 1) }, uL: { value: new THREE.Vector3() }, uS: { value: 1 }, uC: { value: 1 }, uV: { value: 0 },
    // podrobné nastavení (JEMNE)
    uObrysT: { value: 1 }, uAOr: { value: 1 }, uLv: { value: 5 }, uTiltPas: { value: 0.12 }, uTiltPol: { value: 0 }, uTiltSyt: { value: 0.6 },
    uZrno: { value: 0 }, uFNad: { value: 0 }, uFKriv: { value: 0 }, uFLem: { value: 0 }, uFVin: { value: 0 },
    uMlhaOd: { value: 0 }, uMlhaB: { value: 0 }, uMrPok: { value: 0.5 }, uSero: { value: 0 },
    // nové efekty: záře, paprsky, ostrost podle bodu, polotón, paleta s rozptýlením
    uZare: { value: 0 }, uZareR: { value: 1 }, uZareP: { value: 0.75 },
    uPapr: { value: 0 }, uPaprD: { value: 1 }, uPaprP: { value: 0.6 }, uSunS: { value: new THREE.Vector2(0, 1) },
    uOstr: { value: 0 }, uOstrH: { value: 60 }, uFok: { value: new THREE.Vector2(0.5, 0.5) },
    uPolo: { value: 0 }, uPoloBar: { value: 0 }, uPoloV: { value: 5 }, uPoloU: { value: 0.785 },
    uPal: { value: Array.from({ length: 16 }, () => new THREE.Vector3()) }, uPalN: { value: 0 }, uUrov: { value: 0 }, uDith: { value: 1 }, uDithV: { value: 1 },
    // obloha, tónová křivka, dělené tónování, CRT, noční světla
    uPoz: { value: 0 }, uHvezdy: { value: 0 }, uNebeH: { value: new THREE.Vector3() }, uNebeD: { value: new THREE.Vector3() },
    uCern: { value: 0 }, uBila: { value: 0 }, uTSt: { value: 0 }, uTStr: { value: 0 }, uTSv: { value: 0 },
    uSplS: { value: 0 }, uSplB: { value: 0 }, uSplSt: { value: new THREE.Vector3(1, 1, 1) }, uSplSv: { value: new THREE.Vector3(1, 1, 1) },
    uCrtR: { value: 0 }, uCrtM: { value: 0 }, uCrtZ: { value: 0 }, uCrtJ: { value: 1 }, uSvT: { value: new THREE.Vector3(1, 1, 1) },
  },
  vertexShader: 'varying vec2 vV; void main(){ vV = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tC, tD, tL; uniform vec2 px; uniform mat4 uInvPV;
    uniform float range, uPersp, uNear, uFar, uTime, uDcil, uObrys, uAO, uPoster, uTilt, uNoc, uMraky, uDest, uSnih, uMlha, uS, uC, uV;
    uniform float uObrysT, uAOr, uLv, uTiltPas, uTiltPol, uTiltSyt, uZrno, uFNad, uFKriv, uFLem, uFVin, uMlhaOd, uMlhaB, uMrPok, uSero;
    uniform float uZare, uZareR, uZareP, uPapr, uPaprD, uPaprP, uOstr, uOstrH, uPolo, uPoloBar, uPoloV, uPoloU, uPalN, uUrov, uDith, uDithV;
    uniform vec2 uSunS, uFok; uniform vec3 uPal[16];
    float bayer2(vec2 a){ a = floor(a); return fract(a.x / 2.0 + a.y * a.y * 0.75); }
    float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }   // 0–1, vzor 4 × 4
    // polotón: kruhové body v natočené mřížce, poloměr podle tmavosti (v = světlost 0–1)
    float tecka(vec2 p, float uh, float v){
      float s = sin(uh), co = cos(uh); vec2 q = mat2(co, -s, s, co) * p / uPoloV;
      vec2 b = fract(q) - 0.5; float r = sqrt(clamp(1.0 - v, 0.0, 1.0)) * 0.62;
      return 1.0 - smoothstep(r - 0.06, r + 0.06, length(b));
    }
    uniform vec3 uT, uL;
    // obloha a pozadí, tónová křivka a dělené tónování, CRT, noční světla (2026-12-02)
    uniform float uPoz, uHvezdy, uCern, uBila, uTSt, uTStr, uTSv, uSplS, uSplB, uCrtR, uCrtM, uCrtZ, uCrtJ;
    uniform vec3 uNebeH, uNebeD, uSplSt, uSplSv, uSvT;
    varying vec2 vV;
    vec2 UV;                                                   // souřadnice obrazu (CRT: zakřivené)
    float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p){ return vn(p) * 0.55 + vn(p * 2.03 + 7.1) * 0.3 + vn(p * 4.11 + 3.7) * 0.15; }
    float lin(float z){ float n = uNear, f = uFar; return 2.0 * n * f / (f + n - (2.0 * z - 1.0) * (f - n)); }
    float D(vec2 o){ float z = texture2D(tD, UV + o * px).r; return uPersp > 0.5 ? lin(z) : z * range; }
    vec3 barva(vec2 uv){                                     // film: barevné lemy k okrajům (jako levný objektiv)
      if (uFLem < 0.0001) return texture2D(tC, uv).rgb;
      vec2 d = uv - 0.5; vec2 o = d * dot(d, d) * uFLem;
      return vec3(texture2D(tC, uv + o).r, texture2D(tC, uv).g, texture2D(tC, uv - o).b);
    }
    void main(){
      UV = vV;
      if (uCrtZ > 0.0) {                                        // CRT: vypouklá obrazovka, mimo ni černo
        vec2 q = vV * 2.0 - 1.0; q *= 1.0 + uCrtZ * dot(q, q) * vec2(0.6, 0.9); UV = q * 0.5 + 0.5;
        if (UV.x < 0.0 || UV.x > 1.0 || UV.y < 0.0 || UV.y > 1.0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
      }
      float zr = texture2D(tD, UV).r;
      bool pozadi = zr > 0.99999;
      float d = D(vec2(0.0));
      vec3 c = barva(UV);
      // maketa (tilt-shift): ostrý pás uprostřed, nahoře a dole rozmazání (12 vzorků na kružnici)
      float b = uTilt * smoothstep(uTiltPas, uTiltPas + 0.38, abs(UV.y - 0.5 - uTiltPol));
      // ostrost podle bodu (hloubka ostrosti): ostré jen to, co je v hloubce bodu uFok (střed nebo myš), ±uOstrH/2
      if (uOstr > 0.0) {
        float zf = texture2D(tD, uFok).r, fd = uPersp > 0.5 ? lin(zf) : zf * range;
        float od = abs(d - fd) - uOstrH * 0.5;
        b = max(b, uOstr * smoothstep(0.0, uOstrH * 1.5 + 20.0, od));
      }
      if (b > 0.01) {
        vec3 a = c; float r = b * 6.0;
        for (int i = 0; i < 12; i++) { float u = float(i) * 0.5236; a += barva(UV + vec2(cos(u), sin(u)) * px * r * (0.5 + 0.5 * mod(float(i), 2.0))); }
        c = a / 13.0;
      }
      float prah = uPersp > 0.5 ? 0.6 + d * 0.03 : 1.6;           // skok hloubky = hrana (z ulice roste se vzdáleností)
      // pixel-artové obrysy jako v render.html: tmavá hrana u skoku hloubky, světlá nahoře (slábnou s rozmazáním)
      if (uObrys > 0.0 && !pozadi) {
        float up = D(vec2(0.0, uObrysT));
        float m = max(max(D(vec2(uObrysT, 0.0)), D(vec2(-uObrysT, 0.0))), max(up, D(vec2(0.0, -uObrysT))));
        float k = uObrys * (1.0 - min(b, 1.0));
        if (m - d > prah) c = (up - d > prah) ? c * mix(1.0, 1.18, min(k, 1.0)) : c * mix(1.0, 0.5, min(k, 1.0)) * (k > 1.0 ? 0.75 : 1.0);
      }
      // stínování koutů: dvojice protilehlých vzorků bližších, než by odpovídalo rovině = kout (rovná plocha se vyruší)
      if (uAO > 0.0 && !pozadi) {
        float ao = 0.0, mez = uPersp > 0.5 ? 2.0 + d * 0.05 : 8.0, sk = uPersp > 0.5 ? 0.05 + d * 0.004 : 0.15;
        for (int i = 0; i < 8; i++) {
          float u = float(i) * 0.3927, r = (i < 4 ? 2.5 : 6.0) * uAOr;
          vec2 o = vec2(cos(u), sin(u)) * r;
          float pa = D(o) - d, pb = D(-o) - d;
          if (abs(pa) < mez && abs(pb) < mez) ao += smoothstep(sk, sk * 10.0, -(pa + pb));
        }
        c *= 1.0 - ao / 8.0 * 0.55 * uAO;
      }
      // svět pod pixelem (pro stíny mraků): zpětná projekce z hloubky
      vec4 w = uInvPV * vec4(UV * 2.0 - 1.0, zr * 2.0 - 1.0, 1.0); w.xyz /= w.w;
      if (uMraky > 0.0 && !pozadi) {
        float n = fbm(w.xz * 0.0045 + vec2(uTime * 0.018, uTime * 0.007));
        float s = (0.5 - uMrPok) * 0.4;                            // pokrytí: posune práh šumu
        c *= 1.0 - smoothstep(0.48 + s, 0.68 + s, n) * uMraky;
      }
      if (uSero > 0.0) c *= 1.0 - uSero;                             // déšť: šerší světlo
      // kreslené barvy: plakátově odstupňované tóny
      if (uPoster > 0.0 && !pozadi) { c = floor(c * uLv + 0.5) / uLv; }
      // mlha / opar do dálky (svrchní kamera: od roviny bodu, kam se dívá; z ulice: od kamery)
      if (uMlha > 0.0) {
        float f = uPersp > 0.5 ? smoothstep(40.0 + uMlhaOd, 900.0 / uMlha + uMlhaOd + 40.0, d)
          : smoothstep(uDcil - 150.0 + uMlhaOd, uDcil + 700.0 / uMlha + uMlhaOd, d);
        if (pozadi) f = uPersp > 0.5 ? 1.0 : 0.0;
        vec3 mc = mix(vec3(0.78, 0.83, 0.88), uMlhaB > 0.0 ? vec3(0.93, 0.84, 0.70) : vec3(0.62, 0.73, 0.90), abs(uMlhaB));
        mc = mix(mc, vec3(0.05, 0.06, 0.1), uNoc);
        c = mix(c, mc, f * min(0.45 * uMlha, 0.85));
      }
      // noc: ztmavit a zmodrat den, přičíst světla a jejich záři (8 vzorků okolí); uNoc 0–1 = soumrak a rozednívání,
      // světla při rozednívání pohasínají rychleji, než se rozjasní (uNoc²)
      if (uNoc > 0.001) {
        vec3 l = texture2D(tL, UV).rgb, g = vec3(0.0);
        for (int i = 0; i < 8; i++) { float u = float(i) * 0.7854; g += texture2D(tL, UV + vec2(cos(u), sin(u)) * px * 3.0).rgb; }
        vec3 tma = c * mix(vec3(1.0), vec3(0.20, 0.24, 0.40), uNoc);
        if (pozadi) tma = mix(c, vec3(0.0), uNoc);
        c = tma + (l * 1.1 + g / 8.0 * 0.55) * uSvT * uNoc * uNoc;   // uSvT = jas a barva nočních světel
      }
      // obloha a pozadí: přechod shora dolů místo jednolité barvy (uNebeH/D spočítá JS podle času nebo z posuvníků),
      // v noci hvězdy; z ulice je pozadí nebe
      if (pozadi && uPoz > 0.0) {
        float t = clamp(UV.y * 1.15 - 0.05, 0.0, 1.0);
        c = mix(uNebeD, uNebeH, t * t * (3.0 - 2.0 * t));
        if (uHvezdy > 0.0) {
          vec2 hp = floor(gl_FragCoord.xy / 2.0); float h = h2(hp);
          c += step(0.9965, h) * (0.5 + 0.5 * sin(uTime * (1.0 + h2(hp + 3.0) * 3.0) + h * 40.0)) * uHvezdy * (0.4 + 0.6 * t);
        }
      }
      // záře (bloom): světlé části obrazu (ve dne nad prahem, v noci světla) se rozlévají do okolí; 16 vzorků ve 2 kruzích
      if (uZare > 0.0) {
        vec3 z = vec3(0.0);
        for (int i = 0; i < 16; i++) {
          float u = float(i) * 0.3927 + (i < 8 ? 0.0 : 0.196), r = (i < 8 ? 4.0 : 9.0) * uZareR;
          vec2 o = UV + vec2(cos(u), sin(u)) * px * r;
          vec3 s = texture2D(tC, o).rgb;
          vec3 den = max(s - uZareP, 0.0) / (1.0 - uZareP);
          z += mix(den, texture2D(tL, o).rgb * 1.6 * uSvT, uNoc) * (i < 8 ? 1.0 : 0.6);
        }
        c += z / 12.8 * uZare;
      }
      // paprsky slunce: světlo z jasných míst táhne podél směru slunce na obrazovce (uSunS), víc v mlze; ve dne
      if (uPapr > 0.0 && uNoc < 0.95) {
        float a = 0.0, j = h2(gl_FragCoord.xy);                        // náhodný posun vzorků = bez zdvojených obrysů
        for (int i = 1; i <= 16; i++) {
          vec2 o = UV + uSunS * px * (float(i) - j) * 9.0 * uPaprD;
          float l = dot(texture2D(tC, o).rgb, vec3(0.299, 0.587, 0.114));
          a += smoothstep(uPaprP, uPaprP + 0.3, l) * (1.0 - float(i) / 17.0);
        }
        c += vec3(1.0, 0.88, 0.66) * a / 6.0 * uPapr * (0.5 + min(uMlha, 1.5) * 0.5) * (1.0 - uNoc);
      }
      // barevné ladění
      c = c * uT + uL;
      float y = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(y), c, uS);
      c = (c - 0.5) * uC + 0.5;
      // tónová křivka (jako v Lightroomu): černý a bílý bod, stíny, střední tóny (gama), světla
      if (abs(uCern) + abs(uBila) + abs(uTSt) + abs(uTStr) + abs(uTSv) > 0.0001) {
        c = clamp((c - uCern) / max(1.0 + uBila - uCern, 0.05), 0.0, 1.0);
        c = pow(c, vec3(exp2(-uTStr)));
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c += uTSt * 0.35 * (1.0 - smoothstep(0.0, 0.5, l)) + uTSv * 0.35 * smoothstep(0.5, 1.0, l);
      }
      // dělené tónování: jiný nádech stínů a světel (uSplSt/Sv = barvy odstínů, uSplS síla, uSplB vyvážení)
      if (uSplS > 0.0) {
        float l = clamp(dot(c, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
        vec3 tint = mix(uSplSt, uSplSv, smoothstep(0.2 - uSplB * 0.3, 0.8 - uSplB * 0.3, l));   // vyvážení posouvá předěl
        c = mix(c, c * (0.55 + 0.9 * tint), uSplS);
      }
      // film: studené stíny, teplé světlé tóny, měkká křivka kontrastu, zrno
      if (uFNad + uFKriv + uZrno > 0.0) {
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c *= mix(vec3(0.93, 0.99, 1.07), vec3(1.07, 1.0, 0.9), smoothstep(0.15, 0.75, l)) * uFNad + (1.0 - uFNad);
        c = mix(c, c * c * (3.0 - 2.0 * c), uFKriv);
        c += (h2(floor(UV / px) + fract(uTime * 5.3) * 73.1) - 0.5) * uZrno * (1.0 - l * 0.5);
      }
      // maketa: trochu sytější a světlejší (jako fotka modelu)
      c = mix(c, mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.25) * 1.04, min(uTilt, 1.0) * uTiltSyt);
      // déšť a sníh: dřív vrstvy přilepené na obrazovku, od 2026-12-02 částice ve 3D (srazky.js)
      vec2 q = UV - 0.5; c *= 1.0 - (uV + uFVin) * smoothstep(0.25, 0.75, length(q * vec2(1.0, 0.8)) * 1.2);
      c = clamp(c, 0.0, 1.0);
      // polotón (rastr jako v tisku) v pixelech obrazovky: černobílý (jedna barva) nebo barevný (CMY, tři úhly)
      if (uPolo > 0.0 && !pozadi) {                                 // pozadí kolem dioramatu nechat tmavé
        vec2 fp = gl_FragCoord.xy;
        vec3 h;
        if (uPoloBar > 0.5) {
          vec3 ink = vec3(tecka(fp, uPoloU + 0.262, c.r), tecka(fp, uPoloU + 1.309, c.g), tecka(fp, uPoloU, c.b));
          h = vec3(0.97, 0.95, 0.9) * (1.0 - ink * 0.92);
        } else {
          float t = tecka(fp, uPoloU, dot(c, vec3(0.299, 0.587, 0.114)));
          h = mix(vec3(0.96, 0.94, 0.88), vec3(0.13, 0.13, 0.16), t);
        }
        c = mix(c, h, uPolo);
      }
      // paleta: úrovně na kanál nebo nejbližší barva palety; rozptýlení vzorem 4 × 4 v pixelech scény
      if ((uUrov > 0.0 || uPalN > 0.0) && !pozadi) {
        float t = bayer4(floor(UV / px / uDithV)) - 0.5;
        if (uUrov > 0.0) c = floor(c * (uUrov - 1.0) + 0.5 + t * uDith) / (uUrov - 1.0);
        else {
          vec3 x = c + t * uDith * 0.22, nej = uPal[0]; float dmin = 1e9;
          for (int i = 0; i < 16; i++) {
            if (float(i) >= uPalN) break;
            vec3 e = (x - uPal[i]) * vec3(0.9, 1.2, 0.7); float dd = dot(e, e);
            if (dd < dmin) { dmin = dd; nej = uPal[i]; }
          }
          c = nej;
        }
      }
      // CRT: vodorovné řádky (perioda 3 px obrazovky), maska RGB po sloupcích, jas jako náhrada ztmavení, tmavší okraje obrazovky
      if (uCrtR + uCrtM > 0.0) {
        float r = 0.5 + 0.5 * cos(gl_FragCoord.y * 2.0944);
        c *= 1.0 - uCrtR * r;
        float m = mod(floor(gl_FragCoord.x), 3.0);
        c *= mix(vec3(1.0), m < 1.0 ? vec3(1.0, 0.7, 0.7) : m < 2.0 ? vec3(0.7, 1.0, 0.7) : vec3(0.7, 0.7, 1.0), uCrtM * 3.0);
        c *= uCrtJ;
        vec2 e = abs(UV - 0.5) * 2.0; c *= 1.0 - smoothstep(0.85, 1.0, max(e.x, e.y)) * min(uCrtZ * 6.0, 0.8);
      }
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
});
post.material = POST;

function velikost() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  const rw = Math.max(1, Math.round(w / VZ.pix)), rh = Math.max(1, Math.round(h / VZ.pix));
  rt.setSize(rw, rh); rtL.setSize(rw, rh);
  POST.uniforms.px.value.set(1 / rw, 1 / rh);
  // při zoomu 1 se výřez vejde na kratší stranu: kruh je v pohledu zploštělý, čtverec balíčku natočený o 45° (úhlopříčka)
  const span = RAD * (VYR ? 3.0 : 1.5), a = w / h;
  const sx = a >= 1 ? span * a : span, sy = a >= 1 ? span : span / a;
  Object.assign(cam, { left: -sx / 2, right: sx / 2, top: sy / 2, bottom: -sy / 2 });
  cam.updateProjectionMatrix();
  pcam.aspect = a; pcam.updateProjectionMatrix();
}
addEventListener('resize', velikost);

// ---------- slunce: směr a nová stínová mapa (stejný postup jako render.html, jen na výřez) ----------
const bb = window.TREE_BB;
const stinMat = new THREE.MeshDepthMaterial();
// směr slunce: hodina (číslo) → azimut od severu po směru hodin a výška nad obzorem; null = jako v mapě. Jen osvětlení,
// stínová mapa až v nastavSlunce (táhnutí hodiny v menu a Den za minutu mění směr hned, stín méně často)
// úhly slunce ve stupních pro hodinu (null = jako v mapě); vlastní směr z Podrobně (JEMNE slunceAz/slunceVys) má přednost,
// kromě Dne za minutu
const hodinaSlunce = () => (typeof VZ.slunce === 'number' ? VZ.slunce : SLUNCE[VZ.slunce]);
function uhlySlunce(h = hodinaSlunce()) {
  if (h == null) {
    return { az: (THREE.MathUtils.radToDeg(Math.atan2(SUN0.x, -SUN0.z)) + 360) % 360, el: THREE.MathUtils.radToDeg(Math.asin(SUN0.y / SUN0.length())) };
  }
  h = Math.min(18.6, Math.max(6.4, h));
  return { az: 90 + (h - 6) * 15, el: Math.max(7, 58 * Math.sin(Math.PI * (h - 6) / 12)) };
}
const vlastniSlunce = () => VZ.jemne?.slunceAz != null && VZ.hodina !== 'plyne';
function smerSlunce(h) {
  if (!vlastniSlunce() && h == null) { SUN.copy(SUN0); return; }
  const u = vlastniSlunce() ? { az: J('slunceAz'), el: J('slunceVys') } : uhlySlunce(h);
  const az = THREE.MathUtils.degToRad(u.az), el = THREE.MathUtils.degToRad(u.el);
  SUN.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
}
function nastavSlunce(hodina) {
  smerSlunce(hodina ?? (typeof VZ.slunce === 'number' ? VZ.slunce : SLUNCE[VZ.slunce]));
  const lc = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 6000);
  lc.position.copy(SUN).multiplyScalar(3000); lc.lookAt(0, 0, 0); lc.updateMatrixWorld(); lc.layers.enable(2);
  const inv = lc.matrixWorldInverse;
  let mnx = 1e9, mxx = -1e9, mny = 1e9, mxy = -1e9, mnz = 1e9, mxz = -1e9;
  const xs = VYR ? [VYR.x0, VYR.x1] : [-HE, HE], zs = VYR ? [-VYR.y1, -VYR.y0] : [-HE, HE];
  for (const x of xs) for (const z of zs) for (const y of [FLOOR, (scene.top ?? 220) + 5]) {
    const v = new THREE.Vector3(x, y, z).applyMatrix4(inv);
    mnx = Math.min(mnx, v.x); mxx = Math.max(mxx, v.x); mny = Math.min(mny, v.y); mxy = Math.max(mxy, v.y); mnz = Math.min(mnz, v.z); mxz = Math.max(mxz, v.z);
  }
  Object.assign(lc, { left: mnx, right: mxx, bottom: mny, top: mxy, near: -mxz - 10, far: -mnz + 10 });
  lc.updateProjectionMatrix();
  world.overrideMaterial = stinMat;
  renderer.setRenderTarget(shadowRT); renderer.clear(); renderer.render(world, lc);
  renderer.setRenderTarget(null); world.overrideMaterial = null;
  const vp = new THREE.Matrix4().multiplyMatrices(lc.projectionMatrix, lc.matrixWorldInverse);
  for (const m of allMats) m.uniforms.uLightVP.value.copy(vp);
  if (bb?.material.uniforms?.uLightVP) bb.material.uniforms.uLightVP.value.copy(vp);
}

// nastavení → uniformy dokončovacího průchodu (bez kamery a menu: volá ho i táhnutí posuvníku v Podrobně)
function efekty() {
  const B = BARVY[VZ.barvy] || BARVY.prirozene;
  const U = POST.uniforms;
  // čip vypnutý = efekt vypnutý, posuvníky ladí jen zapnutý (uNoc nastavuje kresli() podle hodiny)
  U.uObrys.value = VZ.obrysy ? J('obrysSila') : 0; U.uObrysT.value = J('obrysTl');
  U.uAO.value = VZ.kouty ? J('koutySila') : 0; U.uAOr.value = J('koutyDosah');
  U.uPoster.value = VZ.kreslene; U.uLv.value = J('odstiny');
  U.uTilt.value = VZ.maketa ? J('tiltSila') : 0; U.uTiltPas.value = J('tiltPas'); U.uTiltPol.value = J('tiltPoloha'); U.uTiltSyt.value = J('tiltSytost');
  const film = VZ.film ? 1 : 0;
  U.uZrno.value = film * J('zrno'); U.uFNad.value = film * J('filmNadech'); U.uFKriv.value = film * J('filmKrivka');
  U.uFLem.value = film * J('filmLemy'); U.uFVin.value = film * J('filmVineta');
  U.uMraky.value = J('mrakyStin'); U.uMrPok.value = J('mrakyPokryti'); U.uDest.value = J('dest'); U.uSero.value = J('sero'); U.uSnih.value = J('snih');
  U.uMlha.value = VZ.mlha ? J('mlhaHustota') : 0; U.uMlhaOd.value = J('mlhaOd'); U.uMlhaB.value = J('mlhaBarva');
  // barvy: nálada (BARVY) + teplota, nádech, jas a stíny z Podrobně
  const tep = J('teplota'), nad = J('nadech'), jas = 1 + J('jas'), st = J('stiny');
  U.uT.value.set(B.t[0] * (1 + 0.12 * tep) * jas, B.t[1] * (1 - 0.08 * nad) * jas, B.t[2] * (1 - 0.12 * tep) * jas);
  U.uL.value.set(B.l[0] + st, B.l[1] + st, B.l[2] + st);
  U.uS.value = J('sytost'); U.uC.value = J('kontrast'); U.uV.value = J('vineta');
  // nové efekty
  U.uZare.value = VZ.zare ? J('zareSila') : 0; U.uZareR.value = J('zareDosah'); U.uZareP.value = J('zarePrah');
  U.uPapr.value = VZ.paprsky ? J('paprskySila') : 0; U.uPaprD.value = J('paprskyDelka'); U.uPaprP.value = J('paprskyPrah');
  U.uOstr.value = VZ.ostrost ? J('ostrostSila') : 0; U.uOstrH.value = J('ostrostHloubka');
  if (VZ.ostrost !== 2) U.uFok.value.set(0.5, 0.5);                 // 1 = střed obrazu, 2 = bod pod myší (pointermove)
  U.uPolo.value = VZ.poloton ? J('polotonSila') : 0; U.uPoloBar.value = VZ.poloton === 2 ? 1 : 0;
  U.uPoloV.value = J('polotonVel'); U.uPoloU.value = THREE.MathUtils.degToRad(J('polotonUhel'));
  const pal = PALETY[VZ.paleta]?.b;
  U.uUrov.value = VZ.paleta === 'urovne' ? J('urovne') : 0; U.uPalN.value = pal ? pal.length : 0;
  // hex přímo na 0–1 (THREE.Color by převedl do lineárního prostoru, obraz v průchodu je ale v sRGB)
  if (pal) pal.forEach((h, i) => { const n = parseInt(h.slice(1), 16); U.uPal.value[i].set((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); });
  U.uDith.value = J('ditherSila'); U.uDithV.value = J('ditherVel');
  // tónová křivka a dělené tónování
  U.uCern.value = J('cerna'); U.uBila.value = J('bila'); U.uTSt.value = J('tStiny'); U.uTStr.value = J('tStred'); U.uTSv.value = J('tSvetla');
  U.uSplS.value = J('splitSila'); U.uSplB.value = J('splitVyv');
  hsl(J('splitSt'), 1, 0.5, U.uSplSt.value); hsl(J('splitSv'), 1, 0.5, U.uSplSv.value);
  // CRT
  U.uCrtR.value = VZ.crt ? J('crtRadky') : 0; U.uCrtM.value = VZ.crt ? J('crtMaska') : 0; U.uCrtZ.value = VZ.crt ? J('crtZakr') : 0; U.uCrtJ.value = VZ.crt ? J('crtJas') : 1;
  // noční světla: jas × barva (teplá = víc červené, studená = víc modré)
  const sb = J('svBarva'), sj = J('svJas');
  U.uSvT.value.set(sj * (1 + 0.15 * sb), sj * (1 - 0.03 * Math.abs(sb)), sj * (1 - 0.3 * sb)).max(new THREE.Vector3(0, 0, 0));
  // detaily zblízka: struktura země (sestav.py DETAIL_GLSL) a čáry na silnici (znacky.js); Bez efektů je nevypíná
  DETAIL.value = VZ.detaily ? 1 : 0;                              // čáry a obrubníky zapíná kresli() podle přiblížení
  // obloha: Vlastní = z posuvníků; Podle času počítá kresli() každý snímek
  U.uPoz.value = VZ.pozadi === 'mapa' ? 0 : 1;
  if (VZ.pozadi === 'vlastni') { const s = J('nebeSyt'), l = J('nebeJas'); hsl(J('nebeH'), s, l * 0.8, U.uNebeH.value); hsl(J('nebeD'), s, Math.min(0.95, l * 1.25), U.uNebeD.value); }
  // Bez efektů (porovnání, klávesa B): obraz jako izomapa (jemné obrysy, přirozené barvy), čas, slunce a počasí zůstávají
  if (VZ.bypass) {
    for (const k of ['uAO', 'uPoster', 'uTilt', 'uZrno', 'uFNad', 'uFKriv', 'uFLem', 'uFVin', 'uMlha', 'uV', 'uZare', 'uPapr', 'uOstr', 'uPolo', 'uUrov', 'uPalN',
      'uCern', 'uBila', 'uTSt', 'uTStr', 'uTSv', 'uSplS', 'uCrtR', 'uCrtM', 'uCrtZ', 'uPoz']) U[k].value = 0;
    U.uCrtJ.value = 1; U.uSvT.value.set(1, 1, 1);
    U.uObrys.value = 1; U.uObrysT.value = 1; U.uT.value.set(1, 1, 1); U.uL.value.set(0, 0, 0); U.uS.value = 1; U.uC.value = 1;
  }
  try { sessionStorage.setItem(KLIC, JSON.stringify({ vz: VZ, kam: ULOZENO?.kam })); } catch { /* soukromé okno */ }
}
function pouzij() {                                               // nastavení → uniformy, kamera, slunce
  efekty();
  const s = JSON.stringify([VZ.slunce, VZ.jemne.slunceAz, VZ.jemne.slunceVys]);
  if (pouzij.slunce !== s && VZ.hodina !== 'plyne') { pouzij.slunce = s; nastavSlunce(); }
  for (const u of VODA_U) u.value.w = VZ.vlny && VYR?.voda ? 1 : 0;   // vlnky na vodě (menu Město)
  nastavKameru();
  velikost();
}
pouzij.slunce = JSON.stringify(['puvodni', undefined, undefined]);
const VODA_U = [];                                                 // uniformy masky vody (sestav.py, terén)
world.traverse((o) => { const u = o.material?.uniforms?.uVodaR; if (u && !VODA_U.includes(u)) VODA_U.push(u); });

// stromy jsou pixelové obrázky (billboardy): natočit ke kameře, jen když se změnil směr pohledu
const lastQ = new THREE.Quaternion(0, 0, 0, 0);
function natocStromy() {
  if (!bb || lastQ.angleTo(aktivni.quaternion) < 0.005) return;
  lastQ.copy(aktivni.quaternion);
  const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (let i = 0; i < bb.count; i++) { bb.getMatrixAt(i, m); m.decompose(p, q, s); m.compose(p, aktivni.quaternion, s); bb.setMatrixAt(i, m); }
  bb.instanceMatrix.needsUpdate = true;
}
// materiály s přepínačem světel (noc): všechny ze scény + stromy
const SVETLA = [...allMats, ...(bb && bb.material.uniforms?.uLights ? [bb.material] : [])];
const svetla = (v) => { for (const m of SVETLA) m.uniforms.uLights.value = v; };

// ---------- dvojklik / dvojí klepnutí: otáčet se kolem tohoto místa ----------
const paprsek = new THREE.Raycaster();
const TERCE = [];
world.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.visible && o.layers.mask & 1) TERCE.push(o); });
function zamer(cx, cy) {
  const r = renderer.domElement.getBoundingClientRect();
  paprsek.setFromCamera(new THREE.Vector2((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), aktivni);
  const hit = paprsek.intersectObjects(TERCE, false).find((h) => h.object.material?.colorWrite !== false);
  if (!hit) return;
  if (actl === ridic) return;                                     // za volantem dvojklik nic nedělá
  if (actl === chuze) return chuze.zacni(hit.point.x, -hit.point.z, chuze.yaw);   // pěšky: dvojklik = přejít tam
  const d = hit.point.clone().sub(actl.target);
  actl.target.add(d); aktivni.position.add(d);
}
renderer.domElement.addEventListener('dblclick', (e) => zamer(e.clientX, e.clientY));
let posledniKlep = 0;
renderer.domElement.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'touch') return;
  const t = performance.now();
  if (t - posledniKlep < 320) { zamer(e.clientX, e.clientY); posledniKlep = 0; } else posledniKlep = t;
});

// ---------- rozhraní: levé menu (menu.js, vloží sestav.py) ----------
// @menu.js
oznac(); pouzij();

let snimku = 0, t0 = performance.now(), fps = 0, msMax = 0, last = performance.now();
const MERENI = [];                                              // pro zkoušku z prohlížeče (window.ZIVE)
addEventListener('keydown', (e) => {
  if (e.target.matches?.('input[type="text"]')) return;              // psaní názvu předvolby (menu.js)
  if (e.key === 'p' || e.key === 'P') { VZ.pix = VZ.pix >= 4 ? 1 : VZ.pix + 1; oznac(); pouzij(); }
  if (e.key === 'r' || e.key === 'R') { VZ.kamera = 'volna'; oznac(); pouzij(); controls.reset(); }
  if ((e.key === 'b' || e.key === 'B') && !e.metaKey && !e.ctrlKey) { VZ.bypass = VZ.bypass ? 0 : 1; oznac(); efekty(); }   // Bez efektů
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && VZ.kamera !== 'chuze' && VZ.kamera !== 'auto' && e.target.tagName !== 'SELECT' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault(); listuj(e.key === 'ArrowRight' ? 1 : -1);
  }
});

// ---------- smyčka ----------
const BGC = new THREE.Color(...BG), CERNA = new THREE.Color(0, 0, 0), NEBE = new THREE.Color(0.62, 0.74, 0.86);
const PV = new THREE.Matrix4(), SUN_S = new THREE.Vector3();
// ostrost „Myš“: ostří na bod pod kurzorem (plynule, ať obraz při pohybu neskáče)
const FOK_CIL = new THREE.Vector2(0.5, 0.5);
renderer.domElement.addEventListener('pointermove', (e) => {
  const r = renderer.domElement.getBoundingClientRect();
  FOK_CIL.set((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height);
});
let tri = 0, calls = 0;
function kresli() {
  const U = POST.uniforms;
  actl.update();
  if (aktivni === pcam) {                                         // z ulice: nezalézt pod terén
    const g = vyskaTerenu(pcam.position.x, pcam.position.z) + 1.6;
    if (pcam.position.y < g) pcam.position.y = g;
  }
  camDir.copy(aktivni.position).sub(actl.target).normalize();    // stínování a obrysy počítají se směrem pohledu
  natocStromy();
  const ulice = aktivni === pcam;
  U.uPersp.value = ulice ? 1 : 0; U.uNear.value = pcam.near; U.uFar.value = pcam.far;
  U.range.value = cam.far - cam.near;
  U.uDcil.value = aktivni.position.distanceTo(actl.target) - cam.near;
  aktivni.updateMatrixWorld();
  U.uInvPV.value.copy(PV.multiplyMatrices(aktivni.projectionMatrix, aktivni.matrixWorldInverse)).invert();
  if (U.uPapr.value > 0) {                                        // paprsky: směr ke slunci na obrazovce
    const s = SUN_S.copy(SUN).transformDirection(aktivni.matrixWorldInverse);
    U.uSunS.value.set(s.x, s.y); if (U.uSunS.value.lengthSq() > 1e-6) U.uSunS.value.normalize(); else U.uSunS.value.set(0, 1);
  }
  if (VZ.ostrost === 2) U.uFok.value.lerp(FOK_CIL, 0.15);
  // čáry a obrubníky (znacky.js) jen zblízka: shora, když pixel pokryje do 15 cm, a z ulice; zdálky jsou menší než
  // pixel a při otáčení by blikaly (kresbu ve 2D povrchu terénu tam stačí)
  if (ZNACKY) ZNACKY.ukaz(VZ.detaily && (aktivni === pcam || (cam.top - cam.bottom) / cam.zoom / Math.max(1, rt.height) < 0.15));
  U.uTime.value = performance.now() / 1000;
  CAS.value = U.uTime.value;                                      // okna v noci (render.html upravený v sestav.py)
  // Den za minutu: 24 h za 60 s od 4:00; slunce se posouvá každý snímek, stínová mapa jednou za 0,5 s
  if (VZ.hodina === 'plyne') {
    if (kresli.plyne == null) kresli.plyne = CAS.value;
    HODINA.value = (4 + (CAS.value - kresli.plyne) * 0.4) % 24;
    if (CAS.value - (kresli.stin ?? 0) > 0.5) { kresli.stin = CAS.value; nastavSlunce(HODINA.value); } else smerSlunce(HODINA.value);
  } else { kresli.plyne = null; HODINA.value = +VZ.hodina; }
  // jak moc je noc (0 den – 1 noc): soumrak 15:35–17:10, rozednívání 6:20–7:55 (nabízené hodiny 18–5:30 = plná noc)
  const h = HODINA.value, ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const nocF = !VZ.noc ? 0 : h >= 12 ? ss(15.6, 17.2, h) : 1 - ss(6.3, 7.9, h);
  U.uNoc.value = nocF;
  if (U.uPoz.value > 0) {                                         // obloha: podle času se mění s hodinou, hvězdy v noci
    if (VZ.pozadi === 'cas') nebePodleCasu(hodinaTed(), U.uNebeH.value, U.uNebeD.value);
    U.uHvezdy.value = J('hvezdy') * (VZ.noc ? nocF : 0);
  }
  ZIVOT?.krok({ zapnuto: !!VZ.zivot, nocni: nocF > 0.3, hodina: h, pocasi: VZ.pocasi });
  menuKrok();
  AUTA?.krok({ zapnuto: !!VZ.auta, nocni: nocF > 0.3, hodina: VZ.noc ? h : SLUNCE[VZ.slunce] ?? 14, pocasi: VZ.pocasi, cas: U.uTime.value });
  // srážky ve 3D (srazky.js): kvádr kolem místa pohledu, z ulice kolem kamery; pixelů na metr pro velikost vločky
  SRAZKY.krok({ persp: ulice, kamera: aktivni, cil: actl.target, ortho: cam, smer: camDir, snih: J('snih'), dest: J('dest'), vitr: J('vitr'), cas: U.uTime.value,
    pxM: ulice ? rt.height / (2 * Math.tan(THREE.MathUtils.degToRad(pcam.fov) / 2)) : rt.height * cam.zoom / (cam.top - cam.bottom) });
  STROMY?.krok({ rezim: VZ.stromy, cas: U.uTime.value, pocasi: VZ.pocasi, stred: actl.target, vitr: J('vitr'), listi: J('listi'), snih: J('snihStromy'),   // listí a sníh jen v zorném poli
    polomer: ulice ? 60 : Math.min(250, (cam.top - cam.bottom) / cam.zoom * 0.7) });
  renderer.setClearColor(ulice ? NEBE : BGC, ALPHA ? 0 : 1);     // tmu pozadí dělá dokončovací průchod podle nocF
  renderer.setRenderTarget(rt); renderer.clear(); renderer.render(world, aktivni);
  tri = renderer.info.render.triangles; calls = renderer.info.render.calls;
  if (nocF > 0.001) {                                             // druhý průchod jen se světly
    svetla(1);
    renderer.setClearColor(CERNA, 1);
    renderer.setRenderTarget(rtL); renderer.clear(); renderer.render(world, aktivni);
    tri += renderer.info.render.triangles; calls += renderer.info.render.calls;
    svetla(0);
  }
  renderer.setRenderTarget(null); renderer.render(postScene, postCam);
}
function snimek(now) {
  kresli();
  const dt = now - last; last = now; msMax = Math.max(msMax, dt); snimku++;
  if (now - t0 >= 1000) {
    fps = snimku * 1000 / (now - t0);
    MERENI.push({ fps: Math.round(fps), msMax: Math.round(msMax) });
    if (MERENI.length > 120) MERENI.shift();
    const az = (THREE.MathUtils.radToDeg(Math.atan2(camDir.x, -camDir.z)) + 360) % 360;
    menuVykon(`${fps.toFixed(0)} snímků/s · nejdelší snímek ${msMax.toFixed(0)} ms\n` +   // menu → Více → Výkon
      `${(tri / 1000).toFixed(0)} tis. trojúhelníků · ${calls} kreslení\n` +
      `${VYR ? `diorama ${2 * RAD} × ${2 * RAD} m` : `výřez ${RAD} m`} · pohled ${az.toFixed(0)}° · načteno za ${(NACTENO / 1000).toFixed(1)} s`);
    snimku = 0; t0 = now; msMax = 0;
  }
  requestAnimationFrame(snimek);
}
requestAnimationFrame(snimek);
window.ZIVE = { ZIVOT, AUTA, STROMY, chuze, ridic, world, MERENI, controls, pctl, cam, pcam, VZ, pouzij, oznac, zamer, listuj, nastavHodinu, MS: MENU_ST, PREDVOLBY, pouzijPredvolbu, jePredvolba, JEMNE, J, efekty, PALETY, POST, ZNACKY, DETAIL, SRAZKY, ulozPredvolbu, smazPredvolbu, get VLASTNI() { return VLASTNI; }, get pix() { return VZ.pix; } };
renderer.domElement.addEventListener('webglcontextlost', () => window.ZIVE_STAV?.('❌ Prohlížeč zahodil 3D kreslení (nejspíš došla paměť grafiky). Zkus v adrese menší povrch=2048 a stin=1024.', true));
window.ZIVE_STAV?.('');
window.READY = true;
