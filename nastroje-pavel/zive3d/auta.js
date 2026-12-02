// ---------- auta ve výřezu (nastroje-pavel/zive3d/auta.js) ----------
// sestav.py ho vloží za zivot.js (stavebnice kvádrů stavba/kvadr/geometrie a podklady ZIV_DATA) a před zive.js.
// Silnice: zivot.json → silnice (vyrez.py z klikací vrstvy čtverce, body po 4 m s výškou, na mostě mostovka).
// Pravidla jako ve 2D mapě (web/js/70-animace.js): počet aut podle intenzity ze sčítání a délky silnic (CAR_DENS),
// na křižovatce směr podle intenzity, nákladní auta drží sčítané silnice, popeláři a traktory vedlejší, jednosměrky,
// rychlost podle limitu nebo třídy silnice, podíl aut podle hodiny (DAY_SHARE), popeláři jen ve dne, motorky mimo
// zimu a za sucha, kamion = tahač + návěs po silnici za ním. Navíc proti 2D: na okraji výřezu auto odjede a jiné
// přijede odjinud z okraje. Zatím bez semaforů a front (ve výřezu je jen pár semaforů, přijdou v dalším kroku).
// Modely z kvádrů ve skutečné velikosti, barvy na instanci (aTop karoserie / kabina, aLegs nástavba / návěs / helma);
// v noci svítí přední a zadní světla a před autem je na silnici světelný kužel (jen v průchodu světel).
const AUTA = (() => {
  const S = ZIV_DATA?.silnice;
  if (!S?.length) return null;
  const rndI = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

  // ---- silniční graf ----
  const roads = S.map((r) => {
    const w = []; for (let i = 0; i < r.w.length; i += 3) w.push([r.w[i], r.w[i + 1], r.w[i + 2]]);
    const len = [0]; for (let i = 1; i < w.length; i++) len.push(len[i - 1] + Math.hypot(w[i][0] - w[i - 1][0], w[i][1] - w[i - 1][1]));
    return { ...r, w, len, L: len[len.length - 1] };
  });
  const ek = (p) => Math.round(p[0]) + ',' + Math.round(p[1]);
  const ends = new Map();
  roads.forEach((r, i) => { for (const [end, dir] of [[r.w[0], 1], [r.w[r.w.length - 1], -1]]) { const q = ek(end); if (!ends.has(q)) ends.set(q, []); ends.get(q).push([i, dir]); } });
  roads.forEach((r, i) => {                                     // konce, které se minou o pár metrů, propojit (jako ve 2D)
    for (const end of [r.w[0], r.w[r.w.length - 1]]) {
      const q = ek(end); if (ends.get(q).length > 1) continue;
      let best = null, bd = 36; const X = Math.round(end[0]), Y = Math.round(end[1]);
      for (let dx = -6; dx <= 6; dx++) for (let dy = -6; dy <= 6; dy++) {
        const d = dx * dx + dy * dy, l2 = (dx || dy) && d < bd && ends.get((X + dx) + ',' + (Y + dy));
        if (l2) { bd = d; best = l2; }
      }
      if (best) { const mine = ends.get(q).slice(); ends.get(q).push(...best.filter((e) => e[0] !== i)); best.push(...mine); }
    }
  });
  const naOkraji = (p) => Math.min(p[0] - VYR.x0, VYR.x1 - p[0], p[1] - VYR.y0, VYR.y1 - p[1]) < 3;
  const vjezdy = [];                                            // [silnice, směr] z okraje výřezu dovnitř
  roads.forEach((r, i) => {
    if (naOkraji(r.w[0]) && (!r.o || r.o === 1)) vjezdy.push([i, 1]);
    if (naOkraji(r.w[r.w.length - 1]) && (!r.o || r.o === -1)) vjezdy.push([i, -1]);
  });

  function along(r, s) {
    const L = r.len; let i = 1; while (i < L.length - 1 && L[i] < s) i++;
    const t = Math.max(0, Math.min(1, (s - L[i - 1]) / ((L[i] - L[i - 1]) || 1)));
    const a = r.w[i - 1], b = r.w[i];
    return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, z: a[2] + (b[2] - a[2]) * t, dx: b[0] - a[0], dy: b[1] - a[1] };
  }

  // ---- auta (rozdělení druhů a barvy jako ve 2D) ----
  const CAR_DENS = 1;                                           // ve 2D 0,4 (velké obrázky aut tam působily jako zácpa), tady skutečná velikost
  const MINOR = new Set(['residential', 'living_street', 'unclassified', 'tertiary']);
  const CARC = ['#ecebe6', '#b3b8bf', '#2a2c31', '#b8291f', '#33529e', '#62666d', '#3d6b4c', '#cdbd99'];
  const TRUCKC = ['#c42a20|#ecebe6', '#eceeed|#d6a13a', '#eceeed|#3f5f8a', '#2f4f86|#e4e4de', '#eceeed|#9aa0a7'];
  const VANC = ['#ecebe6', '#ecebe6', '#ecebe6', '#ecebe6', '#b3b8bf', '#2f3f6e', '#c23b2a', '#e8c547'];
  const CABC = ['#ecebe6', '#ecebe6', '#c23b2a', '#2f5fa8', '#e3a52b', '#3c6e47', '#1d1f24', '#b3b8bf'];
  const BOXC = ['#e9e8e2', '#e9e8e2', '#e9e8e2', '#c9ccd0', '#2f4f8a', '#a33a2c', '#4f6b4a', '#d9d2bf'];
  const MOTOC = ['#c23b2a|#ecebe6', '#1d1f24|#c23b2a', '#2f5fa8|#ecebe6', '#e3a52b|#1d1f24', '#3c6e47|#e8c547', '#b3b8bf|#2f5fa8'];
  const VMAX = { van: 110, truck: 80, semi: 80, garbage: 35, tractor: 30 };
  const TAH = 3.05 - 1.0 + 6.8;                                 // střed návěsu za středem tahače
  const main = roads.map((r, i) => i);
  const weights = main.map((i) => (roads[i].v || 0) * roads[i].L), wsum = weights.reduce((a, b) => a + b, 0);
  const N = wsum ? Math.min(300, Math.round(wsum / 450 / 1000 * CAR_DENS)) : Math.min(110, Math.round(main.length / 6));
  const pickMain = (u) => { if (!wsum) return main[Math.floor(u * main.length)]; let x = u * wsum; for (let k = 0; k < main.length; k++) { x -= weights[k]; if (x <= 0) return main[k]; } return main[main.length - 1]; };
  const cars = [];
  for (let i = 0; i < N; i++) {
    const r_ = pickMain(rndI(i)), r = roads[r_];
    const c = { r: r_, dir: r.o || (rndI(i + 9) > 0.5 ? 1 : -1), s: rndI(i + 3) * r.L, f: 0.85 + rndI(i + 5) * 0.25, q: rndI(i + 7), pr: -1 };
    c.truck = rndI(i + 11) * 100 < (r.t || 0);
    const u = rndI(i + 13);
    c.t = c.truck ? (u < 0.55 && !MINOR.has(r.c) ? 'semi' : 'truck') : u < 0.1 ? 'van' : u < 0.11 ? 'garbage' : u < 0.116 ? 'tractor' : u < 0.216 ? 'moto' : 'car';
    const col = c.t === 'car' ? CARC[i % CARC.length] : c.t === 'van' ? VANC[i % VANC.length] : c.t === 'moto' ? MOTOC[i % MOTOC.length]
      : c.t === 'semi' ? `${CABC[i % CABC.length]}|${BOXC[(i >> 3) % BOXC.length]}` : c.t === 'truck' ? TRUCKC[i % TRUCKC.length]
      : c.t === 'garbage' ? '#ecebe6|#e8742a' : rndI(i + 17) < 0.7 ? '#3f7a2e|#2a2c31' : '#b52a1e|#2a2c31';
    [c.c1, c.c2 = '#2a2c31'] = col.split('|');
    if (c.dir < 0) c.s = r.L - c.s;
    cars.push(c);
  }

  // ---- modely (x dopředu, y doleva, z nahoru, metry) ----
  const SKLO = [0.2, 0.25, 0.3], CERNA = [0.1, 0.1, 0.11], PODVOZEK = [0.17, 0.17, 0.18];
  const PREDNI = [0.88, 0.88, 0.82], ZADNI = [0.55, 0.08, 0.06];
  const kola = (G, xs, y, r, w = 0.22) => { for (const x of xs) for (const s of [1, -1]) kvadr(G, x - r * 0.9, x + r * 0.9, s * y - w / 2, s * y + w / 2, 0, 2 * r, 0, CERNA); };
  const svetla = (G, xf, xb, y0, y1, z0, z1, kuzel = true) => {
    for (const s of [1, -1]) {
      kvadr(G, xf - 0.03, xf + 0.03, s * y0, s * y1, z0, z1, 5, PREDNI);
      kvadr(G, xb - 0.03, xb + 0.03, s * y0, s * y1, z0, z1, 6, ZADNI);
    }
    if (kuzel) kvadr(G, xf + 0.3, xf + 12.3, -2.2, 2.2, 0.06, 0.07, 7, [xf + 0.3, 12, 0]);   // aCol = začátek a délka kuželu

  };
  function osobni() {
    const G = stavba();
    kvadr(G, -2.1, 2.1, -0.88, 0.88, 0.3, 0.82, 1);
    kvadr(G, -1.35, 0.75, -0.8, 0.8, 0.82, 1.36, 0, SKLO);
    kvadr(G, -1.3, 0.65, -0.78, 0.78, 1.36, 1.46, 1);
    kola(G, [1.35, -1.35], 0.8, 0.32);
    svetla(G, 2.1, -2.1, 0.5, 0.8, 0.58, 0.72);
    return geometrie(G);
  }
  function dodavka() {
    const G = stavba();
    kvadr(G, -2.7, 1.7, -1.0, 1.0, 0.35, 2.3, 1);
    kvadr(G, 1.7, 2.7, -0.98, 0.98, 0.35, 1.15, 1);
    kvadr(G, 1.7, 2.25, -0.92, 0.92, 1.15, 2.05, 0, SKLO);
    kola(G, [1.85, -1.8], 0.88, 0.35);
    svetla(G, 2.7, -2.7, 0.55, 0.9, 0.75, 0.9);
    return geometrie(G);
  }
  function kabina(G, x0, x1, z1) {                               // kabina nákladního auta s čelním sklem
    kvadr(G, x0, x1, -1.22, 1.22, 0.55, z1, 1);
    kvadr(G, x1 - 0.05, x1 + 0.04, -1.1, 1.1, z1 - 1.25, z1 - 0.35, 0, SKLO);
  }
  function nakladni() {
    const G = stavba();
    kvadr(G, -4.5, 4.5, -1.1, 1.1, 0.5, 1.0, 0, PODVOZEK);
    kabina(G, 2.6, 4.5, 3.0);
    kvadr(G, -4.5, 2.45, -1.24, 1.24, 1.0, 3.7, 2);
    kola(G, [3.3, -2.5, -3.6], 1.05, 0.5, 0.4);
    svetla(G, 4.5, -4.5, 0.7, 1.1, 0.8, 0.98);
    return geometrie(G);
  }
  function tahac() {
    const G = stavba();
    kvadr(G, -3.05, 1.2, -1.1, 1.1, 0.5, 1.1, 0, PODVOZEK);
    kabina(G, 1.1, 3.05, 3.2);
    kola(G, [2.2, -1.6, -2.6], 1.05, 0.5, 0.4);
    svetla(G, 3.05, 3.0, 0.7, 1.1, 0.8, 0.98);
    return geometrie(G);
  }
  function naves() {
    const G = stavba();
    kvadr(G, -6.8, 6.8, -1.27, 1.27, 1.2, 4.0, 2);
    kvadr(G, -6.8, 6.8, -1.0, 1.0, 0.75, 1.2, 0, PODVOZEK);
    kola(G, [-4.4, -5.4, -6.3], 1.05, 0.5, 0.4);
    for (const s of [1, -1]) kvadr(G, -6.83, -6.77, s * 0.75, s * 1.15, 0.85, 1.05, 6, ZADNI);
    return geometrie(G);
  }
  function popelari() {
    const G = stavba();
    kvadr(G, -4.6, 4.6, -1.1, 1.1, 0.5, 1.0, 0, PODVOZEK);
    kabina(G, 2.7, 4.6, 2.9);
    kvadr(G, -4.6, 2.55, -1.24, 1.24, 1.0, 3.3, 1);
    kvadr(G, -4.62, 2.57, -1.27, 1.27, 1.65, 1.95, 2);
    kola(G, [3.4, -2.6, -3.7], 1.05, 0.5, 0.4);
    svetla(G, 4.6, -4.6, 0.7, 1.1, 0.8, 0.98);
    return geometrie(G);
  }
  function traktor() {
    const G = stavba();
    kvadr(G, -1.4, 2.1, -0.55, 0.55, 0.6, 1.45, 1);
    kvadr(G, -1.6, -0.2, -0.75, 0.75, 1.45, 2.55, 0, SKLO);
    kvadr(G, -1.65, -0.15, -0.8, 0.8, 2.55, 2.68, 1);
    kola(G, [-1.0], 0.95, 0.78, 0.45); kola(G, [1.45], 0.85, 0.45, 0.3);
    svetla(G, 2.1, -1.65, 0.3, 0.5, 1.2, 1.35);
    return geometrie(G);
  }
  function motorka() {
    const G = stavba();
    kola(G, [0.75, -0.75], 0, 0.31, 0.12);
    kvadr(G, -0.6, 0.65, -0.18, 0.18, 0.45, 0.85, 1);
    kvadr(G, -0.4, 0.15, -0.22, 0.22, 0.6, 0.95, 0, [0.15, 0.16, 0.2]);   // nohy a sedlo
    kvadr(G, -0.35, 0.05, -0.24, 0.24, 0.95, 1.5, 0, [0.16, 0.17, 0.19]); // bunda
    kvadr(G, -0.28, 0.02, -0.15, 0.15, 1.5, 1.8, 2);                     // helma
    kvadr(G, 0.66, 0.72, -0.08, 0.08, 0.75, 0.88, 5, PREDNI);
    kvadr(G, -0.66, -0.6, -0.07, 0.07, 0.75, 0.85, 6, ZADNI);
    kvadr(G, 0.9, 8.9, -1.5, 1.5, 0.06, 0.07, 7, [0.9, 8, 0]);
    return geometrie(G);
  }
  const STAVITEL = { car: osobni, van: dodavka, truck: nakladni, semi: tahac, garbage: popelari, tractor: traktor, moto: motorka };

  // ---- materiál: ve dne jako budovy, v průchodu světel svítí jen světla a kužel ----
  const VERT_A = /* glsl */`
    attribute float aKind; attribute vec3 aCol, aTop, aLegs;
    varying vec3 vC, vN, vW, vL; varying float vK;
    void main(){
      mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.0);
      vW = w.xyz; vN = normalize(mat3(m) * normal); vK = aKind; vL = position;
      vC = aKind > 0.5 && aKind < 1.5 ? aTop : aKind > 1.5 && aKind < 2.5 ? aLegs : aCol;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const FRAG_A = /* glsl */`
    varying vec3 vC, vN, vW, vL; varying float vK;
    void main(){
      if (uLights > 0.5) {
        if (vK > 6.5) {                                          // kužel: od světel se rozšiřuje a do dálky slábne
          float t = clamp((vL.x - vC.x) / vC.y, 0.0, 1.0), sirka = 0.75 + t * 1.45;
          float a = pow(1.0 - t, 1.6) * smoothstep(sirka, sirka * 0.55, abs(vL.z)) * smoothstep(0.0, 0.08, t);
          gl_FragColor = vec4(vec3(1.0, 0.86, 0.6) * 0.42 * a, 1.0); return;
        }
        vec3 c = vK > 5.5 ? vec3(1.0, 0.12, 0.08) : vK > 4.5 ? vec3(1.0, 0.94, 0.78) : vec3(0.0);
        gl_FragColor = vec4(c, 1.0); return;
      }
      if (vK > 6.5) discard;                                     // světelný kužel jen v noci
      gl_FragColor = vec4(shade(vC, fn(normalize(vN)), vW), 1.0);
    }`;
  const material = mat(FRAG_A);
  material.vertexShader = VERT_A;

  // kužel světla zvlášť: přičítá se ke světlu lamp a nic nezakrývá (jinak by na silnici udělal tmavý obdélník)
  const materialK = mat(FRAG_A);
  materialK.vertexShader = VERT_A;
  Object.assign(materialK, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });

  const SKRYT = new THREE.Matrix4().makeScale(0, 0, 0);
  const druhy = {};
  function rozdel(g) {                                          // trojúhelníky kuželu (aKind 7) do vlastní geometrie
    const k = g.attributes.aKind.array, vys = [{ p: [], n: [], k: [], c: [] }, { p: [], n: [], k: [], c: [] }];
    for (let v = 0; v < k.length; v++) {
      const G = vys[k[v] > 6.5 ? 1 : 0];
      for (const [a, d] of [['position', 'p', 3], ['normal', 'n', 3], ['aCol', 'c', 3]].map(([a, d]) => [g.attributes[a].array, d])) G[d].push(...a.slice(v * 3, v * 3 + 3));
      G.k.push(k[v]);
    }
    return vys.map((G) => (G.k.length ? geometrie(G) : null));
  }
  function druh(klic, stavitel, n) {
    const [g, gk] = rozdel(stavitel()), barvy = {};
    for (const a of ['aTop', 'aLegs']) { barvy[a] = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); g.setAttribute(a, barvy[a]); gk?.setAttribute(a, barvy[a]); }
    const sit = (geo, mt) => {
      const m = new THREE.InstancedMesh(geo, mt, n);
      m.instanceMatrix = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16).setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < n; i++) m.setMatrixAt(i, SKRYT);
      m.frustumCulled = false; m.layers.set(1); world.add(m);
      return m;
    };
    const m = sit(g, material), mk = gk && sit(gk, materialK);
    if (mk) mk.instanceMatrix = m.instanceMatrix;                // kužel jede s autem (sdílené matice)
    return (druhy[klic] = { m, barvy, n: 0 });
  }
  const pocet = {}; for (const c of cars) pocet[c.t] = (pocet[c.t] || 0) + 1;
  for (const [t, n] of Object.entries(pocet)) druh(t, STAVITEL[t], n);
  if (pocet.semi) druh('naves', naves, pocet.semi);
  for (const c of cars) {
    const D = druhy[c.t]; c.slot = D.n++;
    D.barvy.aTop.setXYZ(c.slot, ...hex(c.c1)); D.barvy.aLegs.setXYZ(c.slot, ...hex(c.c2));
    if (c.t === 'semi') druhy.naves.barvy.aLegs.setXYZ(c.slot, ...hex(c.c2));
  }

  // ---- jízda ----
  const CLASS_KMH = { motorway: 110, trunk: 90, primary: 50, secondary: 50, tertiary: 50, unclassified: 40, residential: 30, living_street: 20 };
  const roadSpeed = (r) => (r.x ? Math.min(r.l || 50, 50) : r.l || CLASS_KMH[r.c] || 40) / 3.6;
  const carSpeed = (c, r) => Math.min(c.truck ? Math.min(roadSpeed(r), 22) * 0.85 : roadSpeed(r), (VMAX[c.t] || 999) / 3.6) * c.f;
  const DAY_SHARE = [.08, .05, .04, .04, .08, .25, .6, 1, .85, .65, .6, .65, .7, .7, .8, .95, 1, .9, .7, .5, .35, .25, .18, .12];
  function pickExit(all, c) {
    const big = c.truck ? all.filter(([i]) => roads[i].t) : c.t === 'garbage' || c.t === 'tractor' ? all.filter(([i]) => MINOR.has(roads[i].c)) : all, opts = big.length ? big : all;
    const sum = opts.reduce((a, [i]) => a + (roads[i].v || 0), 0);
    if (!sum) return opts[Math.floor(Math.random() * opts.length)];
    let x = Math.random() * sum;
    for (const o of opts) { x -= roads[o[0]].v || 0; if (x <= 0) return o; }
    return opts[opts.length - 1];
  }
  function prijed(c) {                                          // nové auto z okraje výřezu
    if (!vjezdy.length) { c.dir *= -1; return; }
    const [i, dir] = vjezdy[Math.floor(Math.random() * vjezdy.length)];
    c.r = i; c.dir = dir; c.s = dir > 0 ? 0 : roads[i].L; c.pr = -1; c.px = null; if (c.n) c.n.px = null;
  }
  function stepCar(c, dt) {
    const r = roads[c.r];
    c.s += carSpeed(c, r) * dt * c.dir;
    if (c.s >= 0 && c.s <= r.L) return;
    const endPt = c.s < 0 ? r.w[0] : r.w[r.w.length - 1];
    c.pr = c.r; c.pdir = c.dir;
    const vse = (ends.get(ek(endPt)) || []).filter(([i]) => i !== c.r);
    const opts = vse.filter(([i, dir]) => !roads[i].o || roads[i].o === dir);
    if (opts.length || (r.o && vse.length)) {
      const [i, dir] = pickExit(opts.length ? opts : vse, c);
      c.r = i; c.dir = dir; c.s = dir > 0 ? 0 : roads[i].L;
    } else if (naOkraji(endPt) || r.o) prijed(c);              // odjel z výřezu (nebo konec jednosměrky): přijede jiné
    else { c.dir *= -1; c.s = Math.max(0, Math.min(r.L, c.s)); c.pr = -1; }   // slepá ulice: otočit
  }
  // bod v pravém pruhu: na obousměrné silnici vpravo od osy, na hlavní o něco dál; sklon z výšky 2 m před a za
  function vPruhu(r, s, dir) {
    const o = along(r, s), L = Math.hypot(o.dx, o.dy) || 1, hx = o.dx / L * dir, hy = o.dy / L * dir;
    const pruh = r.o ? 0 : MINOR.has(r.c) ? 1.35 : 1.75;
    const z1 = along(r, Math.min(r.L, Math.max(0, s + 2 * dir))).z, z0 = along(r, Math.min(r.L, Math.max(0, s - 2 * dir))).z;
    return { x: o.x + hy * pruh, y: o.y - hx * pruh, z: o.z, uhel: Math.atan2(hy, hx), sklon: Math.atan2(z1 - z0, 4) };
  }
  function navesPos(c) {                                        // návěs TAH m za tahačem, po předchozí silnici, když tahač odbočil
    const r = roads[c.r], hotovo = c.dir > 0 ? c.s : r.L - c.s;
    if (hotovo >= TAH || c.pr < 0) return vPruhu(r, Math.max(0, Math.min(r.L, c.s - TAH * c.dir)), c.dir);
    const q = roads[c.pr], zbyva = Math.min(q.L, TAH - hotovo);
    return vPruhu(q, c.pdir > 0 ? q.L - zbyva : zbyva, c.pdir);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qs = new THREE.Quaternion(), pos = new THREE.Vector3(), JEDNA = new THREE.Vector3(1, 1, 1);
  const OSA_Y = new THREE.Vector3(0, 1, 0), OSA_Z = new THREE.Vector3(0, 0, 1);
  const uhelK = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  function plynule(stav, cil, k) {                              // vyhlazení skoku v pruhu na křižovatce a ostré otočky
    if (stav.px == null) { Object.assign(stav, { px: cil.x, py: cil.y, pz: cil.z, pu: cil.uhel, ps: cil.sklon }); return; }
    stav.px += (cil.x - stav.px) * k; stav.py += (cil.y - stav.py) * k; stav.pz += (cil.z - stav.pz) * k;
    stav.pu += uhelK(stav.pu, cil.uhel) * k; stav.ps += (cil.sklon - stav.ps) * k;
  }
  const dej = (D, slot, st) => {
    q.setFromAxisAngle(OSA_Y, st.pu).multiply(qs.setFromAxisAngle(OSA_Z, st.ps));
    D.m.setMatrixAt(slot, m4.compose(pos.set(st.px, st.pz + 0.02, -st.py), q, JEDNA));
  };
  let minule = null;
  function krok(st) {
    const dt = minule == null ? 0 : Math.min(0.1, Math.max(0, st.cas - minule)); minule = st.cas;
    const podil = DAY_SHARE[Math.floor(((st.hodina % 24) + 24) % 24)];
    const sucho = SEASON !== 'winter' && st.pocasi !== 'dest' && st.pocasi !== 'snih';
    const k = 1 - Math.exp(-dt * 9);
    for (const c of cars) {
      stepCar(c, dt);
      const D = druhy[c.t];
      const jede = st.zapnuto && c.q <= podil && (c.t !== 'garbage' || !st.nocni) && (c.t !== 'moto' || sucho);
      if (!jede) { D.m.setMatrixAt(c.slot, SKRYT); if (c.t === 'semi') druhy.naves.m.setMatrixAt(c.slot, SKRYT); c.px = null; if (c.n) c.n.px = null; continue; }
      plynule(c, vPruhu(roads[c.r], c.s, c.dir), k);
      dej(D, c.slot, c);
      if (c.t === 'semi') { c.n = c.n || {}; plynule(c.n, navesPos(c), k); dej(druhy.naves, c.slot, c.n); }
    }
    for (const D of Object.values(druhy)) D.m.instanceMatrix.needsUpdate = true;
  }
  return { krok, cars, roads, model: { kola, svetla, rozdel, material, materialK, SKLO }, pocty: () => ({ silnic: roads.length, vjezdu: vjezdy.length, aut: cars.length, druhy: pocet }) };
})();
