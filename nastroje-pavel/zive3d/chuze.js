// ---------- procházka z ulice a společné překážky (nastroje-pavel/zive3d/chuze.js) ----------
// sestav.py ho vloží před zive.js. PREKAZKY = kolize a výška pod nohama / koly (procházka i auto v ridic.js).
// CHUZE(kamera, plátno, překážky) = řízení procházky, zapíná ho zive.js volbou Kamera → Pěšky. Řízení se tváří jako
// OrbitControls (enabled, target, update), aby smyčka v zive.js nepoznala rozdíl.
// Klávesnice: W / ↑ dopředu, S / ↓ dozadu, A / D úkrok, ← / → otočení, Shift běh. Myš: tah = rozhlížení.
// Dotyk: joystick vlevo dole = chůze, tah jinde = rozhlížení.

// Kolize: půdorysy budov (scene.buildings), kmeny stromů (0,4 m), zaparkovaná auta (scene.cars), voda z masky voda.png (kromě mostů), okraj výřezu.
// Výška: terén, na mostě mostovka (scene.bridges). Souřadnice výřezu: x na východ, y na sever.
function PREKAZKY(vyskaTerenu) {
  const BUN = 10, mriz = new Map();
  const kl = (i, j) => i + ',' + j;
  const vloz = (x0, y0, x1, y1, o) => {
    for (let i = Math.floor(x0 / BUN); i <= Math.floor(x1 / BUN); i++) for (let j = Math.floor(y0 / BUN); j <= Math.floor(y1 / BUN); j++) {
      if (!mriz.has(kl(i, j))) mriz.set(kl(i, j), []); mriz.get(kl(i, j)).push(o);
    }
  };
  for (const b of scene.buildings || []) {
    const p = b.p; if (!p || p.length < 3) continue;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [x, y] of p) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    vloz(x0 - 3, y0 - 3, x1 + 3, y1 + 3, { p });
  }
  for (const t of scene.trees || []) if (t[5] !== 1 && t[5] !== 2) vloz(t[0] - 3, t[1] - 3, t[0] + 3, t[1] + 3, { k: [t[0], t[1], 0.4] });
  // zaparkovaná auta (render.html: délka 4,2 m podél úhlu) = dva kruhy; ne na střeše parkovacího domu
  for (const [x, y, z, a] of scene.cars || []) {
    if (z > vyskaTerenu(x, -y) + 3) continue;
    for (const s of [1.15, -1.15]) { const cx = x + Math.cos(a) * s, cy = y + Math.sin(a) * s; vloz(cx - 3, cy - 3, cx + 3, cy + 3, { k: [cx, cy, 0.9] }); }
  }
  function vPolygonu(x, y, p) {
    let v = false;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [xi, yi] = p[i], [xj, yj] = p[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) v = !v;
    }
    return v;
  }
  function kHrane(x, y, p) {                                     // vzdálenost od obrysu
    let d = 1e9;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [ax, ay] = p[j], [bx, by] = p[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
      d = Math.min(d, Math.hypot(ax + dx * t - x, ay + dy * t - y));
    }
    return d;
  }
  const MOSTY = (scene.bridges || []).filter((b) => b.p?.length > 1).map((b) => ({ p: b.p, w: (b.w || 4) / 2 + 0.3 }));
  function mostovka(x, y) {
    let z = null;
    for (const m of MOSTY) for (let i = 1; i < m.p.length; i++) {
      const a = m.p[i - 1], b = m.p[i], dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l2));
      if (Math.hypot(a[0] + dx * t - x, a[1] + dy * t - y) < m.w) { const h = a[2] + (b[2] - a[2]) * t; z = z == null ? h : Math.max(z, h); }
    }
    return z;
  }
  let voda = null;                                               // maska vody (R kanál, 0,25 m/px, sever nahoře)
  if (VYR?.voda) {
    const img = new Image(); img.src = `${DIR}/voda.png`;
    img.onload = () => {
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      voda = { d: x.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
    };
  }
  function vVode(x, y) {
    if (!voda) return false;
    const u = (x - VYR.x0) / (VYR.x1 - VYR.x0), v = (y - VYR.y0) / (VYR.x1 - VYR.x0);
    const i = Math.floor(u * voda.w), j = Math.floor((1 - v) * voda.h);
    if (i < 0 || j < 0 || i >= voda.w || j >= voda.h) return false;
    return voda.d[(j * voda.w + i) * 4] > 128;
  }
  // volno pro kruh o poloměru r (procházka 0,35 m, auto dva kruhy po ~1 m)
  function volno(x, y, r = 0.35) {
    if (VYR && (x < VYR.x0 + 2 || x > VYR.x1 - 2 || y < VYR.y0 + 2 || y > VYR.y1 - 2)) return false;
    for (const o of mriz.get(kl(Math.floor(x / BUN), Math.floor(y / BUN))) || []) {
      if (o.k) { if (Math.hypot(o.k[0] - x, o.k[1] - y) < o.k[2] + r) return false; }
      else if (vPolygonu(x, y, o.p) || kHrane(x, y, o.p) < r) return false;
    }
    if (vVode(x, y) && mostovka(x, y) == null) return false;
    return true;
  }
  const zem = (x, y) => { const t = vyskaTerenu(x, -y), m = mostovka(x, y); return m == null ? t : Math.max(t, m); };
  return { volno, zem, mostovka, vVode };
}

function CHUZE(kam, el, P) {
  const OKO = 1.65, CHUZE_V = 1.6, BEH_V = 4.5;
  const S = { enabled: false, target: new THREE.Vector3(), poz: new THREE.Vector2(), yaw: 0, pitch: 0, y: null, krok: 0 };
  const volno = (x, y) => P.volno(x, y, 0.35);

  // ---- ovládání ----
  const drzi = new Set();
  const KL = { KeyW: 'v', ArrowUp: 'v', KeyS: 'z', ArrowDown: 'z', KeyA: 'l', KeyD: 'p', ArrowLeft: 'tl', ArrowRight: 'tp' };
  addEventListener('keydown', (e) => {
    if (!S.enabled || e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey) return;
    if (KL[e.code]) { drzi.add(KL[e.code]); e.preventDefault(); }
    if (e.key === 'Shift') drzi.add('beh');
  });
  addEventListener('keyup', (e) => { if (KL[e.code]) drzi.delete(KL[e.code]); if (e.key === 'Shift') drzi.delete('beh'); });
  addEventListener('blur', () => drzi.clear());

  // joystick (jen dotyk): kruh vlevo dole
  const joy = document.createElement('div'), knob = document.createElement('div');
  joy.style.cssText = 'position:fixed;left:104px;bottom:32px;width:120px;height:120px;border-radius:50%;background:rgba(20,24,30,.35);border:2px solid rgba(255,255,255,.5);display:none;touch-action:none;z-index:5';
  knob.style.cssText = 'position:absolute;left:38px;top:38px;width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.8)';
  joy.appendChild(knob); document.body.appendChild(joy);
  let jv = null;                                                // [dopředu, doprava] −1…1
  const joyPohyb = (e) => {
    const r = joy.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const d = Math.min(1, Math.hypot(dx, dy) / 48), a = Math.atan2(dy, dx);
    jv = [-Math.sin(a) * d, Math.cos(a) * d];
    knob.style.transform = `translate(${Math.cos(a) * d * 40}px,${Math.sin(a) * d * 40}px)`;
  };
  joy.addEventListener('pointerdown', (e) => { joy.setPointerCapture(e.pointerId); joyPohyb(e); });
  joy.addEventListener('pointermove', (e) => { if (jv) joyPohyb(e); });
  const joyKonec = () => { jv = null; knob.style.transform = ''; };
  joy.addEventListener('pointerup', joyKonec); joy.addEventListener('pointercancel', joyKonec);

  // rozhlížení tahem
  let tah = null;
  el.addEventListener('pointerdown', (e) => { if (S.enabled) { tah = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); } });
  el.addEventListener('pointermove', (e) => {
    if (!S.enabled || !tah) return;
    const cit = e.pointerType === 'touch' ? 0.006 : 0.004;
    S.yaw -= (e.clientX - tah[0]) * cit; S.pitch = Math.max(-1.2, Math.min(1.2, S.pitch - (e.clientY - tah[1]) * cit));
    tah = [e.clientX, e.clientY];
  });
  el.addEventListener('pointerup', () => { tah = null; });
  el.addEventListener('pointercancel', () => { tah = null; });

  // ---- start: nejbližší volné místo u bodu, kam se díval pohled shora ----
  function zacni(x, y, smer) {
    let nx = x, ny = y;
    if (!volno(x, y)) {
      hledej: for (let r = 2; r < 120; r += 2) for (let k = 0; k < 24; k++) {
        const a = k / 24 * Math.PI * 2, qx = x + Math.cos(a) * r, qy = y + Math.sin(a) * r;
        if (volno(qx, qy)) { nx = qx; ny = qy; break hledej; }
      }
    }
    S.poz.set(nx, ny); S.yaw = smer; S.pitch = -0.05; S.y = null;
  }

  let minule = performance.now();
  function update() {
    const ted = performance.now(), dt = Math.min(0.1, (ted - minule) / 1000); minule = ted;
    if (!S.enabled) return;
    let vpred = 0, vbok = 0;
    if (drzi.has('v')) vpred += 1; if (drzi.has('z')) vpred -= 1;
    if (drzi.has('p')) vbok += 1; if (drzi.has('l')) vbok -= 1;
    if (drzi.has('tl')) S.yaw += 1.6 * dt; if (drzi.has('tp')) S.yaw -= 1.6 * dt;
    if (jv) { vpred += jv[0]; vbok += jv[1]; }
    const d = Math.hypot(vpred, vbok);
    if (d > 0.01) {
      const v = (drzi.has('beh') || (jv && Math.hypot(...jv) > 0.95) ? BEH_V : CHUZE_V) * Math.min(1, d) * dt;
      const fx = Math.cos(S.yaw), fy = Math.sin(S.yaw);           // yaw od východu proti směru hodin (souřadnice výřezu)
      const mx = (fx * vpred + fy * vbok) / d * v, my = (fy * vpred - fx * vbok) / d * v;
      const x = S.poz.x, y = S.poz.y;
      if (volno(x + mx, y + my)) S.poz.set(x + mx, y + my);       // kolize: zkusit celý krok, pak klouzat po stěně
      else if (volno(x + mx, y)) S.poz.x += mx;
      else if (volno(x, y + my)) S.poz.y += my;
      S.krok += v;
    }
    const cil = P.zem(S.poz.x, S.poz.y) + OKO;
    S.y = S.y == null ? cil : S.y + (cil - S.y) * Math.min(1, dt * 10);   // schod / obrubník plynule
    const houp = Math.sin(S.krok * 3.6) * 0.035;
    kam.position.set(S.poz.x, S.y + houp, -S.poz.y);
    const cp = Math.cos(S.pitch);
    S.target.set(S.poz.x + Math.cos(S.yaw) * cp * 8, S.y + houp + Math.sin(S.pitch) * 8, -(S.poz.y + Math.sin(S.yaw) * cp * 8));
    kam.lookAt(S.target);
  }
  return Object.assign(S, {
    update, zacni, volno, zem: P.zem, mostovka: P.mostovka,
    ukaz(ano) { S.enabled = ano; joy.style.display = ano && (navigator.maxTouchPoints > 0) ? 'block' : 'none'; if (!ano) { drzi.clear(); joyKonec(); } },
  });
}
