// ---------- život ve výřezu: chodci, psi, loďky, kachny a labutě (nastroje-pavel/zive3d/zivot.js) ----------
// sestav.py ho vloží PŘED zive.js (sdílí proměnné render.html: THREE, scene, VYR, DIR, mat, world). Podklady zivot.json
// z vyrez.py: cesty chodců s výškou každého bodu (terén, na mostě mostovka), plavební dráhy na řece, místa ptáků.
// Figurky jsou malé kvádry (voxely) ve skutečné velikosti, kreslené instancemi: každý druh má dvě pózy (krok vlevo,
// vpravo; pádlo vlevo, vpravo) a každá figurka má v obou stálé místo, neaktivní póza je schovaná (nulové měřítko).
// Barvy oblečení a srsti jsou na instanci (aTop, aLegs, aHair, aSkin). Stín nevrhají (stínová mapa je statická,
// vrstva 1 jako stromy), stín budov a stromů na ně padá. ZIVOT.krok(stav) volá zive.js před každým snímkem.
// ---- společné pro život a auta (auta.js): podklady výřezu a stavebnice kvádrů ----
const ZIV_DATA = VYR?.zivot ? await fetch(`${DIR}/zivot.json`).then((r) => r.json()) : null;
// kvádr v rámci figurky (x dopředu, y doleva, z nahoru) → three (X = x, Y = z, Z = -y); druh = jak se barví (aKind)
function stavba() { return { p: [], n: [], k: [], c: [] }; }
function kvadr(G, x0, x1, y0, y1, z0, z1, druh, col = [0, 0, 0]) {
  const V = (x, y, z) => [x, z, -y];
  const steny = [   // [normála three, 4 rohy]
    [[1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]],
    [[-1, 0, 0], [[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]]],
    [[0, 0, -1], [[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]]],
    [[0, 0, 1], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]],
    [[0, 1, 0], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
    [[0, -1, 0], [[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]]],
  ];
  for (const [nn, R] of steny) for (const i of [0, 1, 2, 0, 2, 3]) {
    G.p.push(...V(...R[i])); G.n.push(...nn); G.k.push(druh); G.c.push(...col);
  }
}
function geometrie(G) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(G.n, 3));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(G.k, 1));
  g.setAttribute('aCol', new THREE.Float32BufferAttribute(G.c, 3));
  return g;
}

const ZIVOT = await (async () => {
  if (!ZIV_DATA) return null;
  const Z = ZIV_DATA;
  const rnd = (() => { let s = 12345; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })();
  const vyber = (a) => a[Math.floor(rnd() * a.length)];
  // druh barvy: 0 = pevná (aCol), 1 = aTop (svršek, srst, trup), 2 = aLegs, 3 = aHair (vlasy, čepice, hlava), 4 = aSkin
  const TMAVA = [0.16, 0.14, 0.13];

  function chodec(f) {                                   // f = ±1: která noha je vpředu
    const G = stavba();
    for (const [y, s] of [[0.09, f], [-0.09, -f]]) {
      const x = 0.11 * s;
      kvadr(G, x - 0.07, x + 0.07, y - 0.065, y + 0.065, 0.08, 0.82, 2);
      kvadr(G, x - 0.07, x + 0.11, y - 0.065, y + 0.065, 0, 0.08, 0, TMAVA);
    }
    kvadr(G, -0.11, 0.11, -0.18, 0.18, 0.80, 1.40, 1);
    for (const [y, s] of [[0.235, -f], [-0.235, f]]) {   // ruce proti nohám
      const x = 0.09 * s;
      kvadr(G, x - 0.055, x + 0.055, y - 0.055, y + 0.055, 0.90, 1.38, 1);
      kvadr(G, x - 0.05, x + 0.05, y - 0.05, y + 0.05, 0.80, 0.90, 4);
    }
    kvadr(G, -0.10, 0.10, -0.10, 0.10, 1.42, 1.64, 4);
    kvadr(G, -0.115, 0.07, -0.11, 0.11, 1.61, 1.71, 3);
    kvadr(G, -0.115, -0.06, -0.11, 0.11, 1.45, 1.62, 3);
    return geometrie(G);
  }
  function pes(f) {
    const G = stavba();
    kvadr(G, -0.30, 0.26, -0.10, 0.10, 0.24, 0.44, 1);
    for (const [x, y, s] of [[0.18, 0.06, f], [0.18, -0.06, -f], [-0.22, 0.06, -f], [-0.22, -0.06, f]]) {
      const d = 0.06 * s;
      kvadr(G, x + d - 0.035, x + d + 0.035, y - 0.035, y + 0.035, 0, 0.26, 1);
    }
    kvadr(G, 0.22, 0.42, -0.08, 0.08, 0.36, 0.56, 1);
    kvadr(G, 0.40, 0.50, -0.045, 0.045, 0.38, 0.46, 3);    // čenich
    kvadr(G, 0.24, 0.30, -0.08, -0.04, 0.54, 0.62, 3);     // uši
    kvadr(G, 0.24, 0.30, 0.04, 0.08, 0.54, 0.62, 3);
    kvadr(G, -0.40, -0.28, -0.025, 0.025, 0.40 + 0.04 * f, 0.47 + 0.04 * f, 1);   // ocas vrtí
    return geometrie(G);
  }
  function kachna(f) {
    const G = stavba();
    kvadr(G, -0.17, 0.15, -0.09, 0.09, -0.02, 0.12, 1);
    kvadr(G, -0.22, -0.15, -0.05, 0.05, 0.06, 0.13, 1);   // ocásek
    kvadr(G, 0.08, 0.18, -0.045, 0.045, 0.10 + 0.01 * f, 0.22 + 0.01 * f, 3);
    kvadr(G, 0.18, 0.25, -0.025, 0.025, 0.15 + 0.01 * f, 0.18 + 0.01 * f, 0, [0.95, 0.62, 0.16]);
    return geometrie(G);
  }
  function labut(f) {
    const G = stavba(), B = [0.96, 0.96, 0.93];
    kvadr(G, -0.42, 0.34, -0.20, 0.20, -0.03, 0.26, 0, B);
    kvadr(G, -0.52, -0.38, -0.10, 0.10, 0.14, 0.30, 0, B);
    kvadr(G, 0.22, 0.32, -0.05, 0.05, 0.20, 0.80, 0, B);   // krk
    kvadr(G, 0.22 + 0.02 * f, 0.40 + 0.02 * f, -0.055, 0.055, 0.76, 0.88, 0, B);
    kvadr(G, 0.40 + 0.02 * f, 0.50 + 0.02 * f, -0.03, 0.03, 0.78, 0.83, 0, [0.92, 0.42, 0.12]);
    return geometrie(G);
  }
  function sedici(G, x, druh) {                         // postava sedící v lodi (svršek = aLegs u loděk)
    kvadr(G, x - 0.12, x + 0.12, -0.17, 0.17, 0.15, 0.68, druh);
    kvadr(G, x - 0.09, x + 0.09, -0.09, 0.09, 0.70, 0.90, 4);
    kvadr(G, x - 0.10, x + 0.06, -0.10, 0.10, 0.88, 0.96, 3);
  }
  function kanoe(f) {                                    // dva pádlující, pádla střídavě vlevo a vpravo
    const G = stavba();
    kvadr(G, -2.1, 2.1, -0.36, 0.36, -0.06, 0.24, 1);
    kvadr(G, 2.1, 2.45, -0.18, 0.18, 0.02, 0.30, 1);
    kvadr(G, -2.45, -2.1, -0.18, 0.18, 0.02, 0.30, 1);
    kvadr(G, -1.8, 1.8, -0.28, 0.28, 0.20, 0.25, 0, [0.30, 0.22, 0.15]);
    for (const x of [1.1, -1.1]) {
      sedici(G, x, 2);
      kvadr(G, x + 0.05, x + 0.13, 0.42 * f - 0.04, 0.42 * f + 0.04, -0.05, 0.85, 0, [0.85, 0.72, 0.45]);
    }
    return geometrie(G);
  }
  function pramice(f) {                                  // veslař s dvěma vesly (přítah / návrat)
    const G = stavba();
    kvadr(G, -1.7, 1.6, -0.65, 0.65, -0.06, 0.32, 1);
    kvadr(G, 1.6, 1.95, -0.4, 0.4, 0.0, 0.34, 1);
    kvadr(G, -1.5, 1.4, -0.55, 0.55, 0.24, 0.29, 0, [0.42, 0.30, 0.20]);
    sedici(G, -0.15, 2);
    const v = 0.35 * f;
    for (const s of [1, -1]) kvadr(G, v - 0.04, v + 0.04, s * 0.5, s * 1.6, 0.30, 0.36, 0, [0.72, 0.58, 0.38]);
    for (const s of [1, -1]) kvadr(G, v - 0.04, v + 0.04, s * 1.6, s * 1.95, -0.06, 0.32, 0, [0.72, 0.58, 0.38]);
    return geometrie(G);
  }

  // ---- materiál: osvětlení a stíny jako budovy (shade z render.html), v průchodu světel černé ----
  const VERT_Z = /* glsl */`
    attribute float aKind; attribute vec3 aCol; attribute vec3 aTop, aLegs, aHair, aSkin;
    varying vec3 vC; varying vec3 vN; varying vec3 vW;
    void main(){
      mat4 m = modelMatrix * instanceMatrix;
      vec4 w = m * vec4(position, 1.0);
      vW = w.xyz; vN = normalize(mat3(m) * normal);
      vC = aKind < 0.5 ? aCol : aKind < 1.5 ? aTop : aKind < 2.5 ? aLegs : aKind < 3.5 ? aHair : aSkin;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const FRAG_Z = /* glsl */`
    varying vec3 vC; varying vec3 vN; varying vec3 vW;
    void main(){
      if (uLights > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
      gl_FragColor = vec4(shade(vC, fn(normalize(vN)), vW), 1.0);
    }`;
  const material = mat(FRAG_Z);
  material.vertexShader = VERT_Z;

  // ---- druh figurek: dvě pózy, stálá místa, barvy na instanci ----
  const SKRYT = new THREE.Matrix4().makeScale(0, 0, 0);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), osaY = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  function druh(stavitel, n) {
    const barvy = {}, meshe = [];
    for (const a of ['aTop', 'aLegs', 'aHair', 'aSkin']) barvy[a] = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    for (const f of [1, -1]) {
      const g = stavitel(f);
      for (const [a, b] of Object.entries(barvy)) g.setAttribute(a, b);
      const m = new THREE.InstancedMesh(g, material, n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < n; i++) m.setMatrixAt(i, SKRYT);
      m.frustumCulled = false; m.layers.set(1);
      world.add(m); meshe.push(m);
    }
    return {
      n, meshe,
      barva(i, a, c) { barvy[a].setXYZ(i, ...c); barvy[a].needsUpdate = true; },
      dej(i, x, y, z, uhel, s, poza) {                   // (x, y) čtverce, uhel od východu proti směru hodin
        q.setFromAxisAngle(osaY, uhel);
        m4.compose(pos.set(x, z, -y), q, sc.set(s, s, s));
        meshe[poza].setMatrixAt(i, m4); meshe[1 - poza].setMatrixAt(i, SKRYT);
      },
      skryj(i) { meshe[0].setMatrixAt(i, SKRYT); meshe[1].setMatrixAt(i, SKRYT); },
      hotovo() { for (const m of meshe) m.instanceMatrix.needsUpdate = true; },
    };
  }

  // ---- cesty: lomené čáry s výškou, poloha podle ujeté délky ----
  function draha(b) {
    const P = [], L = [0];
    for (let i = 0; i < b.length; i += 3) P.push([b[i], b[i + 1], b[i + 2]]);
    for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
    return { P, L, delka: L[L.length - 1] };
  }
  function bod(d, s) {                                   // → [x, y, z, směr úseku]
    let lo = 0, hi = d.L.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (d.L[m] <= s) lo = m; else hi = m; }
    const a = d.P[lo], b = d.P[hi], t = (s - d.L[lo]) / Math.max(1e-6, d.L[hi] - d.L[lo]);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, Math.atan2(b[1] - a[1], b[0] - a[0])];
  }

  // ---- barvy oblečení podle ročního období ----
  const RGB = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
  const OBLECENI = {
    summer: { top: [0xf2f2ee, 0xd8433b, 0xf0c53c, 0x6fa8dc, 0x5c9e58, 0xe58fb0, 0x2f3b55, 0xf08a3c], legs: [0x3a5a8c, 0x2b3f63, 0xc9b38a, 0x2a2a2e, 0x6b6f75, 0xd6cfc0] },
    spring: { top: [0x8fb3d9, 0xc84b42, 0xe8d6a8, 0x5e8a5a, 0x3c4b6b, 0xd98aa6, 0xa0a4aa], legs: [0x3a5a8c, 0x2b3f63, 0x2a2a2e, 0x6b6f75, 0xb8a07a] },
    autumn: { top: [0x8a5a3a, 0x3f5a3a, 0x2f3b55, 0xa3342f, 0x6e6e70, 0xc58a3c, 0x1f1f22], legs: [0x2b3f63, 0x2a2a2e, 0x4a4038, 0x3a5a8c] },
    winter: { top: [0x1f2a44, 0x222226, 0x8c2a2a, 0x2f4a36, 0x5a5f66, 0x6a4a35, 0x3a3f8a], legs: [0x222226, 0x2b3f63, 0x3a3a3e, 0x4a4038] },
  }[SEASON] || null;
  const VLASY = [0x2a1d14, 0x4a3020, 0x7a5532, 0xc9a56a, 0x1a1a1a, 0x8c8c8c, 0xd0d0d0];
  const CEPICE = [0xc8342c, 0x2f4a8c, 0xe8e2d6, 0x2a2a2e, 0x3f7a4a, 0xd9a23a];
  const KUZE = [0xf1c8a8, 0xe2b08c, 0xc98f6a, 0x9c6a48];
  const SRST = [0x2a221c, 0x8a5a32, 0xd9b88a, 0xeeeae2, 0x5a4a3a, 0xb07840];

  // ---- chodci: dvojice, děti, psi ----
  const CESTY = (Z.cesty || []).map(([w, b]) => ({ w, d: draha(b) })).filter((c) => c.d.delka > 8);
  const vahy = []; let suma = 0;
  for (const c of CESTY) { suma += c.w * c.d.delka; vahy.push(suma); }
  const nahodnaCesta = () => { const r = rnd() * suma; let i = 0; while (vahy[i] < r) i++; return i; };
  const NCH = CESTY.length ? 380 : 0;                    // ~1 člověk na 40 m cest (víc u náměstí podle vah)
  const CH = druh(chodec, NCH), PSI = druh(pes, 60);
  const lidi = [], psi = [];
  while (lidi.length < NCH) {
    const c = nahodnaCesta(), d = CESTY[c].d;
    const zakl = { c, s: rnd() * d.delka, smer: rnd() < 0.5 ? 1 : -1, v: 1.05 + rnd() * 0.45, bok: (rnd() - 0.5) * 0.6, faze: rnd() * 2, r: rnd() };
    const skupina = [zakl];
    const k = rnd();
    if (k < 0.22 && lidi.length + 2 <= NCH) skupina.push({ ...zakl, bok: zakl.bok + 0.62, faze: zakl.faze + 0.5 });
    if (k > 0.22 && k < 0.30 && lidi.length + 2 <= NCH) skupina.push({ ...zakl, bok: zakl.bok + 0.55, faze: zakl.faze + 0.3, dite: true });
    for (const o of skupina) {
      o.vedouci = skupina[0]; o.i = lidi.length;
      lidi.push(o);
      if (OBLECENI) {
        CH.barva(o.i, 'aTop', RGB(vyber(OBLECENI.top))); CH.barva(o.i, 'aLegs', RGB(vyber(OBLECENI.legs)));
        CH.barva(o.i, 'aHair', RGB(SEASON === 'winter' && rnd() < 0.7 ? vyber(CEPICE) : vyber(o.dite ? VLASY.slice(0, 4) : VLASY)));
        CH.barva(o.i, 'aSkin', RGB(vyber(KUZE)));
      }
    }
    if (rnd() < 0.13 && psi.length < PSI.n) {
      const p = { pan: skupina[0], i: psi.length, bok: -0.75 - rnd() * 0.3, pred: 0.4 + rnd() * 0.7, s: 0.8 + rnd() * 0.45 };
      psi.push(p);
      PSI.barva(p.i, 'aTop', RGB(vyber(SRST))); PSI.barva(p.i, 'aHair', RGB(0x1a1512));
    }
  }

  // ---- loďky na řece, kachny a labutě ----
  const RAMENA = (Z.reka || []).map(draha);
  const LODE = [];
  const KAN = druh(kanoe, 2), PRAM = druh(pramice, 2);
  RAMENA.forEach((d, k) => {
    const D = k % 2 ? PRAM : KAN;
    const i = LODE.filter((l) => l.D === D).length;
    LODE.push({ D, i, d, s: d.delka * (0.2 + 0.6 * rnd()), smer: 1, v: D === KAN ? 1.1 : 0.7, pauza: 0, faze: rnd() * 2 });
    D.barva(i, 'aTop', RGB(D === KAN ? vyber([0xd8433b, 0xf0c53c, 0x3f7a4a]) : vyber([0x5f7f9a, 0x7a5a3a, 0x3f6a5a])));
    D.barva(i, 'aLegs', RGB(vyber([0xf08a3c, 0xf0c53c, 0xd8433b, 0x6fa8dc])));
    D.barva(i, 'aHair', RGB(vyber(VLASY))); D.barva(i, 'aSkin', RGB(vyber(KUZE)));
  });
  const PTACI = (Z.ptaci || []).flatMap(([x, y, z], k) => {
    const labute = k % 4 === 1, n = labute ? 2 : 3 + Math.floor(rnd() * 4);
    return Array.from({ length: n }, (_, j) => ({ labute, x, y, z, a: rnd() * 6.28, b: rnd() * 6.28, r: 2 + rnd() * 5, w: 0.02 + rnd() * 0.03, samec: j % 2 === 0 }));
  });
  const KACH = druh(kachna, PTACI.filter((p) => !p.labute).length || 1), LAB = druh(labut, PTACI.filter((p) => p.labute).length || 1);
  { let ik = 0, il = 0; for (const p of PTACI) { if (p.labute) p.i = il++; else {
    p.i = ik++;
    KACH.barva(p.i, 'aTop', RGB(p.samec ? 0x9a948a : 0x8a6a48)); KACH.barva(p.i, 'aHair', RGB(p.samec ? 0x1f5a3a : 0x7a5a3c));
  } } }

  // ---- krok: stav = { t (s), noc (0–1), hodina, pocasi, zapnuto } ----
  let t0 = performance.now() / 1000;
  function podil(stav) {                                 // kolik lidí venku (0–1)
    let f = 1;
    if (stav.nocni) {
      const h = stav.hodina;
      f = h >= 16 && h < 18 ? 0.7 : h >= 18 && h < 20 ? 0.45 : h >= 20 && h < 22 ? 0.25 : h >= 22 || h < 5 ? 0.05 : h < 7 ? 0.2 : 0.6;
    }
    if (stav.pocasi === 'dest') f *= 0.35; else if (stav.pocasi === 'snih') f *= 0.6;
    return f;
  }
  function krok(stav) {
    const t = performance.now() / 1000, dt = Math.min(0.1, t - t0); t0 = t;
    const zap = stav.zapnuto, f = podil(stav);
    for (const o of lidi) {
      const v = o.vedouci;
      if (o === v) {
        v.s += v.smer * v.v * dt;
        const L = CESTY[v.c].d.delka;
        if (v.s > L) { v.s = 2 * L - v.s; v.smer = -1; } else if (v.s < 0) { v.s = -v.s; v.smer = 1; }
        v.faze += v.v * dt / 0.36;
      }
      if (!zap || !OBLECENI || v.r >= f) { CH.skryj(o.i); continue; }
      const [x, y, z, a] = bod(CESTY[v.c].d, v.s), u = v.smer > 0 ? a : a + Math.PI;
      const bx = -Math.sin(u) * o.bok, by = Math.cos(u) * o.bok;
      CH.dej(o.i, x + bx, y + by, z, u, o.dite ? 0.6 : 1, Math.floor(o.faze + (o.dite ? o.faze * 0.4 : 0)) % 2);
    }
    for (const p of psi) {
      const v = p.pan;
      if (!zap || !OBLECENI || v.r >= f) { PSI.skryj(p.i); continue; }
      const L = CESTY[v.c].d.delka, sp = Math.min(L, Math.max(0, v.s + v.smer * p.pred));
      const [x, y, z, a] = bod(CESTY[v.c].d, sp), u = v.smer > 0 ? a : a + Math.PI;
      PSI.dej(p.i, x - Math.sin(u) * p.bok, y + Math.cos(u) * p.bok, z, u, p.s, Math.floor(v.faze * 1.7) % 2);
    }
    const lodeVen = zap && !stav.nocni && SEASON !== 'winter' && stav.pocasi !== 'dest' && stav.pocasi !== 'snih';
    for (const l of LODE) {
      if (l.pauza > 0) l.pauza -= dt;
      else {
        l.s += l.smer * l.v * dt; l.faze += dt / 0.75;
        if (l.s > l.d.delka - 3 || l.s < 3) { l.smer = -l.smer; l.s = Math.min(l.d.delka - 3, Math.max(3, l.s)); l.pauza = 5 + rnd() * 6; }
      }
      if (!lodeVen) { l.D.skryj(l.i); continue; }
      const [x, y, z, a] = bod(l.d, l.s), u = l.smer > 0 ? a : a + Math.PI;
      l.D.dej(l.i, x, y, z + 0.04 * Math.sin(t * 1.3 + l.faze), u, 1, l.pauza > 0 ? 0 : Math.floor(l.faze) % 2);
    }
    for (const p of PTACI) {
      const D = p.labute ? LAB : KACH;
      if (!zap) { D.skryj(p.i); continue; }
      const w = p.w * (p.labute ? 0.5 : 1), ph = t * w;
      const x = p.x + p.r * Math.sin(ph + p.a) + 1.5 * Math.sin(ph * 2.3 + p.b);
      const y = p.y + p.r * Math.cos(ph * 0.8 + p.a) + 1.5 * Math.cos(ph * 1.7 + p.b);
      const vx = p.r * w * Math.cos(ph + p.a) + 3.45 * w * Math.cos(ph * 2.3 + p.b);
      const vy = -p.r * w * 0.8 * Math.sin(ph * 0.8 + p.a) - 2.55 * w * Math.sin(ph * 1.7 + p.b);
      D.dej(p.i, x, y, p.z + 0.015 * Math.sin(t * 2 + p.a * 5), Math.atan2(vy, vx), p.labute ? 1.3 : 1.6, Math.floor(t * 0.7 + p.b) % 2);   // větší než skutečnost, jako zvířata ve 2D mapě
    }
    for (const D of [CH, PSI, KAN, PRAM, KACH, LAB]) D.hotovo();
  }
  const kde = (i) => { const v = lidi[i].vedouci; return bod(CESTY[v.c].d, v.s); };   // pro zkoušky: poloha chodce i
  const kdeLod = (i) => bod(LODE[i].d, LODE[i].s);
  return { krok, kde, kdeLod, pocty: { lidi: lidi.length, psi: psi.length, lode: LODE.length, ptaci: PTACI.length, cesty: CESTY.length } };
})();
