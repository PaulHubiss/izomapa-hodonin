// ---------- hra: řízení auta po výřezu (nastroje-pavel/zive3d/ridic.js) ----------
// Blok 1 hry (napady/HRA.md): auto, kamera za ním, náraz do domů a stromů. sestav.py ho vloží za chuze.js (PREKAZKY)
// a auta.js (model: kola, světla, materiály). zive.js ho zapíná volbou Kamera → Za volantem.
// Řízení se tváří jako OrbitControls (enabled, target, update) jako procházka.
// Klávesnice: W / ↑ plyn, S / ↓ brzda a couvání, A D / ← → zatáčení, mezerník ruční brzda (smyk), Enter = zpět na silnici.
// Dotyk: vlevo ◀ ▶, vpravo plyn a brzda, nad nimi ruční brzda.
// Fyzika (arkádová, vymyšlená tak, aby se to dobře řídilo): rychlost dopředu a do boku zvlášť; boční rychlost mizí
// podle přilnavosti (ruční brzda a tráva ji sníží → smyk), zatáčení podle rozvoru 2,6 m, rejd se s rychlostí zmenšuje.
// Tráva a sníh mimo silnici (podle barvy povrchu) brzdí. Náraz: auto = dva kruhy 1 m, při nárazu klouže a odrazí se.
function RIDIC(kam, el, P) {
  const S = { enabled: false, target: new THREE.Vector3(), poz: new THREE.Vector2(), h: 0, vx: 0, vy: 0, rejd: 0, z: null, sklon: 0, naklon: 0, otres: 0 };
  const VMAX = 30, VMAX_ZPET = 7, ROZVOR = 2.6, R_AUTA = 1.0;

  // ---- model: červené sportovní auto s bílými pruhy a spoilerem (stavebnice z auta.js) ----
  const M = AUTA.model, G = stavba();
  kvadr(G, -2.15, 2.15, -0.92, 0.92, 0.28, 0.78, 1);
  kvadr(G, -1.1, 0.7, -0.8, 0.8, 0.78, 1.2, 0, M.SKLO);
  kvadr(G, -1.0, 0.55, -0.78, 0.78, 1.2, 1.28, 1);
  for (const s of [1, -1]) {
    kvadr(G, -2.16, 2.16, s * 0.12, s * 0.3, 0.78, 0.8, 2);              // pruhy přes kapotu
    kvadr(G, -1.0, 0.55, s * 0.12, s * 0.3, 1.28, 1.3, 2);               // a střechu
    kvadr(G, -1.98, -1.88, s * 0.55, s * 0.65, 0.78, 1.0, 0, [0.12, 0.12, 0.13]);
  }
  kvadr(G, -2.25, -1.8, -0.92, 0.92, 1.0, 1.06, 1);                     // spoiler
  M.kola(G, [1.35, -1.35], 0.85, 0.34, 0.26);
  M.svetla(G, 2.15, -2.15, 0.55, 0.85, 0.55, 0.68);
  const [g, gk] = M.rozdel(geometrie(G));
  const auto = [];
  for (const [geo, mt] of [[g, M.material], [gk, M.materialK]]) {
    geo.setAttribute('aTop', new THREE.InstancedBufferAttribute(new Float32Array([0.82, 0.13, 0.12]), 3));
    geo.setAttribute('aLegs', new THREE.InstancedBufferAttribute(new Float32Array([0.95, 0.95, 0.92]), 3));
    const m = new THREE.InstancedMesh(geo, mt, 1);
    m.frustumCulled = false; m.layers.set(1); m.visible = false; world.add(m); auto.push(m);
  }

  // ---- povrch: tráva / sníh mimo silnici podle barvy (ground_<období>.png výřezu) ----
  let povrch = null;
  if (VYR?.uv) {
    const img = new Image(); img.src = `${DIR}/ground_${SEASON}.png`;
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
      povrch = { d: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
    };
  }
  function mekke(x, y) {
    if (!povrch) return false;
    const [u0, u1, v0, v1] = VYR.uv, i = Math.floor((x - u0) / (u1 - u0) * povrch.w), j = Math.floor((1 - (y - v0) / (v1 - v0)) * povrch.h);
    if (i < 0 || j < 0 || i >= povrch.w || j >= povrch.h) return false;
    const k = (j * povrch.w + i) * 4, r = povrch.d[k], gg = povrch.d[k + 1], b = povrch.d[k + 2];
    return (gg > r + 10 && gg > b) || (r + gg + b > 640);         // zelená tráva, nebo sníh
  }

  // ---- ovládání ----
  const drzi = new Set();
  const KL = { KeyW: 'plyn', ArrowUp: 'plyn', KeyS: 'brzda', ArrowDown: 'brzda', KeyA: 'vlevo', ArrowLeft: 'vlevo', KeyD: 'vpravo', ArrowRight: 'vpravo', Space: 'rucni' };
  addEventListener('keydown', (e) => {
    if (!S.enabled || e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey) return;
    if (KL[e.code]) { drzi.add(KL[e.code]); e.preventDefault(); }
    if (e.code === 'Enter') { naSilnici(S.poz.x, S.poz.y); e.preventDefault(); }
  });
  addEventListener('keyup', (e) => { if (KL[e.code]) drzi.delete(KL[e.code]); });
  addEventListener('blur', () => drzi.clear());
  // dotyková tlačítka
  const ovl = document.createElement('div');
  ovl.style.cssText = 'position:fixed;inset:auto 0 24px 0;display:none;justify-content:space-between;padding:0 18px 0 100px;pointer-events:none;z-index:5';   // vlevo lišta menu (66 px + okraje)
  const tl = (txt, co) => {
    const b = document.createElement('button'); b.textContent = txt;
    b.style.cssText = 'pointer-events:auto;width:72px;height:72px;margin:0 6px;border-radius:18px;border:2px solid rgba(255,255,255,.55);background:rgba(20,24,30,.45);color:#fff;font:600 15px system-ui;touch-action:none';
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); drzi.add(co); b.setPointerCapture(e.pointerId); });
    for (const ev of ['pointerup', 'pointercancel']) b.addEventListener(ev, () => drzi.delete(co));
    return b;
  };
  const sk = (...b) => { const d = document.createElement('div'); d.style.cssText = 'display:flex;align-items:flex-end'; d.append(...b); return d; };
  const rucni = tl('Ruční', 'rucni'); rucni.style.height = '48px';
  const prave = sk(tl('Brzda', 'brzda'), tl('Plyn', 'plyn'));
  const praveSl = document.createElement('div'); praveSl.style.cssText = 'display:flex;flex-direction:column;align-items:flex-end;gap:10px';
  praveSl.append(rucni, prave);
  ovl.append(sk(tl('◀', 'vlevo'), tl('▶', 'vpravo')), praveSl);
  document.body.appendChild(ovl);
  // rychloměr, hra a pruh kláves kreslí menu (menu.js, ukazatele za volantem)

  // ---- start: nejbližší bod silnice v pravém pruhu, ve směru silnice ----
  function naSilnici(x, y) {
    let best = null, bd = 1e18;
    for (const r of AUTA?.roads || []) for (let i = 1; i < r.w.length; i++) {
      const a = r.w[i - 1], b = r.w[i], d = (a[0] - x) ** 2 + (a[1] - y) ** 2;
      if (d < bd && P.volno(a[0], a[1], R_AUTA)) { bd = d; best = [a, b, r]; }
    }
    if (!best) return;
    const [a, b, r] = best, h = Math.atan2(b[1] - a[1], b[0] - a[0]), pruh = r.o ? 0 : 1.5;
    const px = a[0] + Math.sin(h) * pruh, py = a[1] - Math.cos(h) * pruh;
    Object.assign(S, { h, vx: 0, vy: 0, rejd: 0, z: null, kh: h, kp: null });
    S.poz.set(...(P.volno(px, py, R_AUTA) ? [px, py] : [a[0], a[1]]));
  }

  const kruhy = (x, y, h) => [[x + Math.cos(h) * 1.3, y + Math.sin(h) * 1.3], [x - Math.cos(h) * 1.3, y - Math.sin(h) * 1.3]];
  const volnoAuto = (x, y, h) => kruhy(x, y, h).every(([qx, qy]) => P.volno(qx, qy, R_AUTA));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(0, 0, 0, 'YZX'), pos = new THREE.Vector3(), JEDNA = new THREE.Vector3(1, 1, 1);
  let minule = performance.now();
  function update() {
    const ted = performance.now(), dt = Math.min(0.05, (ted - minule) / 1000); minule = ted;
    if (!S.enabled) return;
    const fx = Math.cos(S.h), fy = Math.sin(S.h), rx = Math.sin(S.h), ry = -Math.cos(S.h);
    let vF = S.vx * fx + S.vy * fy, vR = S.vx * rx + S.vy * ry;
    const trava = mekke(S.poz.x, S.poz.y), ruc = drzi.has('rucni');
    // plyn, brzda, couvání, odpor
    if (drzi.has('plyn')) vF += (vF < 0 ? 14 : 7.5 * Math.max(0.15, 1 - vF / VMAX)) * dt;
    else if (drzi.has('brzda')) vF -= (vF > 0.5 ? 14 : 5 * Math.max(0, 1 + vF / VMAX_ZPET)) * dt;
    else vF -= Math.sign(vF) * Math.min(Math.abs(vF), 1.8 * dt);
    if (ruc) vF -= Math.sign(vF) * Math.min(Math.abs(vF), 5 * dt);
    vF -= vF * (0.06 + (trava ? 1.1 : 0)) * dt;
    // zatáčení: rejd se s rychlostí zmenšuje; přilnavost do boku (ruční brzda a tráva = smyk)
    const chce = (drzi.has('vlevo') ? 1 : 0) - (drzi.has('vpravo') ? 1 : 0), maxRejd = 0.62 / (1 + Math.abs(vF) / 11);
    S.rejd += (chce * maxRejd - S.rejd) * Math.min(1, dt * 6);
    const hDriv = S.h, uvizl = !volnoAuto(S.poz.x, S.poz.y, S.h);   // uvízlé (start, Enter) se smí volně vymotat
    S.h += vF / ROZVOR * Math.tan(S.rejd) * (ruc ? 1.45 : 1) * dt;
    if (!uvizl && !volnoAuto(S.poz.x, S.poz.y, S.h)) S.h = hDriv;   // nenatočit se do zdi
    vR *= Math.exp(-(ruc ? 1.1 : trava ? 3.5 : 9) * dt);
    const nfx = Math.cos(S.h), nfy = Math.sin(S.h), nrx = Math.sin(S.h), nry = -Math.cos(S.h);
    S.vx = nfx * vF + nrx * vR; S.vy = nfy * vF + nry * vR;
    // pohyb a náraz (klouže podél zdi, složka do zdi se odrazí)
    const dx = S.vx * dt, dy = S.vy * dt, x = S.poz.x, y = S.poz.y;
    const pred = Math.hypot(S.vx, S.vy);
    if (uvizl || volnoAuto(x + dx, y + dy, S.h)) S.poz.set(x + dx, y + dy);
    else if (volnoAuto(x + dx, y, S.h)) { S.poz.x += dx; S.vy *= -0.25; }
    else if (volnoAuto(x, y + dy, S.h)) { S.poz.y += dy; S.vx *= -0.25; }
    else { S.vx *= -0.25; S.vy *= -0.25; }
    const ztrata = pred - Math.hypot(S.vx, S.vy);
    if (ztrata > 3) S.otres = Math.min(1, ztrata / 15);
    S.otres *= Math.exp(-dt * 5);
    // výška, sklon a náklon podle terénu pod koly
    const [[ax, ay], [bx, by]] = kruhy(S.poz.x, S.poz.y, S.h);
    const zp = P.zem(ax, ay), zz = P.zem(bx, by), zl = P.zem(S.poz.x - nrx * 0.85, S.poz.y - nry * 0.85), zpr = P.zem(S.poz.x + nrx * 0.85, S.poz.y + nry * 0.85);
    const zc = (zp + zz) / 2;
    S.z = S.z == null ? zc : S.z + (zc - S.z) * Math.min(1, dt * 12);
    S.sklon += (Math.atan2(zp - zz, 2.6) - S.sklon) * Math.min(1, dt * 10);
    S.naklon += (Math.atan2(zl - zpr, 1.7) + S.rejd * vF * 0.004 - S.naklon) * Math.min(1, dt * 8);
    e3.set(S.naklon, S.h, S.sklon);
    for (const m of auto) { m.setMatrixAt(0, m4.compose(pos.set(S.poz.x, S.z + 0.02, -S.poz.y), q.setFromEuler(e3), JEDNA)); m.instanceMatrix.needsUpdate = true; }
    // kamera za autem: zpožděný směr, ve smyku a ve vyšší rychlosti dál a širší záběr
    const v = Math.hypot(S.vx, S.vy);
    if (S.kh == null) S.kh = S.h;
    let dh = S.h - S.kh; while (dh > Math.PI) dh -= 2 * Math.PI; while (dh < -Math.PI) dh += 2 * Math.PI;
    S.kh += dh * Math.min(1, dt * 3.2);
    const vzd = 8 + v * 0.12, cx0 = S.poz.x - Math.cos(S.kh) * vzd, cy0 = S.poz.y - Math.sin(S.kh) * vzd;
    let cx = cx0, cy = cy0;
    for (let k = 1; k <= 8 && !P.volno(cx, cy, 0.4); k++) { cx = S.poz.x + (cx0 - S.poz.x) * (1 - k / 9); cy = S.poz.y + (cy0 - S.poz.y) * (1 - k / 9); }   // ne do zdi
    const cz = Math.max(S.z + 3.1, P.zem(cx, cy) + 1.5);
    if (S.kp == null) S.kp = new THREE.Vector3(cx, cz, -cy);
    S.kp.lerp(pos.set(cx, cz, -cy), Math.min(1, dt * 7));
    const tres = S.otres * 0.25;
    kam.position.set(S.kp.x + (Math.random() - 0.5) * tres, S.kp.y + (Math.random() - 0.5) * tres, S.kp.z);
    S.target.set(S.poz.x + Math.cos(S.h) * 3, S.z + 1.2, -(S.poz.y + Math.sin(S.h) * 3));
    kam.lookAt(S.target);
    const fov = 62 + Math.min(16, v * 0.5);
    if (Math.abs(kam.fov - fov) > 0.2) { kam.fov = fov; kam.updateProjectionMatrix(); }
  }
  return Object.assign(S, {
    update, zacni: naSilnici,
    ukaz(ano) {
      S.enabled = ano; for (const m of auto) m.visible = ano;
      ovl.style.display = ano && navigator.maxTouchPoints > 0 ? 'flex' : 'none';
      if (!ano) drzi.clear();
    },
    drzi,
  });
}
