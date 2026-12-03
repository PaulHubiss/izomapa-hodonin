// ---------- vodorovné značení a obrubníky jako ostrý tvar (nastroje-pavel/zive3d/znacky.js) ----------
// Detaily zblízka, blok 2 (Pavel 2026-12-02). Povrch terénu má 0,21 m na pixel, takže 10cm středová čára z prep.py je
// z ulice rozmazaná nebo zmizí. Tady je ta samá čára jako tenké pásky 5 cm nad zemí: stejné pravidlo jako ve 2D
// (prep.py: třídy trunk–tertiary, přerušovaná 3 m čára, 6 m mezera), stejná barva (C['marking']), stínování jako terén
// (stín, v noci světlo lamp z lightmapy). Silnice: zivot.json → silnice (vyrez.py), body po 4 m s výškou (i mostovka).
// sestav.py ho vloží za auta.js; zive.js ho zapíná přepínačem Detaily zblízka (VZ.detaily).
const ZNACKY = (() => {
  const S = ZIV_DATA?.silnice;
  if (!S?.length || !VYR) return null;
  const HLAVNI = new Set(['trunk', 'primary', 'secondary', 'tertiary', 'motorway']);
  const SIR = 0.12, NAD = 0.05, CARA = 3, MEZERA = 6;
  const pos = [];
  const pasek = (a, b, sir = SIR) => {                              // jeden kus čáry a → b ([x, y, z] mapy)
    const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    if (l < 0.05) return;
    const nx = -dy / l * sir / 2, ny = dx / l * sir / 2;
    const v = (p, s) => [p[0] + nx * s, p[2] + NAD, -(p[1] + ny * s)];   // three: (x, výška, −y)
    const A1 = v(a, 1), A2 = v(a, -1), B1 = v(b, 1), B2 = v(b, -1);
    pos.push(...A1, ...A2, ...B1, ...B1, ...A2, ...B2);
  };
  let kusu = 0;
  for (const r of S) {
    if (!HLAVNI.has(r.c)) continue;
    const w = []; for (let i = 0; i < r.w.length; i += 3) w.push([r.w[i], r.w[i + 1], r.w[i + 2]]);
    const len = [0]; for (let i = 1; i < w.length; i++) len.push(len[i - 1] + Math.hypot(w[i][0] - w[i - 1][0], w[i][1] - w[i - 1][1]));
    const L = len[len.length - 1];
    const bod = (d) => {                                            // bod ve vzdálenosti d podél silnice
      let i = 1; while (i < len.length - 1 && len[i] < d) i++;
      const t = (d - len[i - 1]) / Math.max(1e-6, len[i] - len[i - 1]);
      return [0, 1, 2].map((k) => w[i - 1][k] + (w[i][k] - w[i - 1][k]) * t);
    };
    for (let d = 0; d < L - CARA; d += CARA + MEZERA) {             // čára přes zlom silnice: po kouscích mezi body
      const body = [d, ...len.filter((x) => x > d && x < d + CARA), d + CARA].map(bod);
      for (let i = 1; i < body.length; i++) pasek(body[i - 1], body[i]);
      kusu++;
    }
  }
  // přechody (blok 4): pruhy 3 m podél silnice × 0,5 m, po 1 m napříč jako ve 2D (prep.py), [x, y, z, úhel, šířka]
  const PR = ZIV_DATA?.prechody || [];
  for (const [x, y, z, ang, w] of PR) {
    const ux = Math.cos(ang), uy = Math.sin(ang), vx = -uy, vy = ux;
    for (let k = -w / 2 + 0.5; k < w / 2 - 0.3; k += 1) {
      const cx = x + vx * k, cy = y + vy * k;
      pasek([cx - ux * 1.5, cy - uy * 1.5, z], [cx + ux * 1.5, cy + uy * 1.5, z], 0.5);
    }
  }
  if (!pos.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  // osvětlení jako terén (render.html TERR_FRAG): pásma slunce, stín, v noci lightmapa lamp (stejné uv jako terén výřezu)
  let lmap = null; world.traverse((o) => { if (!lmap && o.material?.uniforms?.uLmap) lmap = o.material.uniforms.uLmap.value; });
  const FRAG_Z = /* glsl */`
    uniform sampler2D uLmap; uniform vec4 uUvR; varying vec3 vW;
    void main(){
      vec2 uv = (vec2(vW.x, -vW.z) - uUvR.xy) / uUvR.zw;
      if (uLights > 0.5) {
        float l = texture2D(uLmap, uv).r * mihotZde(vW);
        l = floor(l * 5.0 + hash(floor(gl_FragCoord.xy)) * 0.9) / 5.0;
        gl_FragColor = vec4(vec3(1.0, 0.76, 0.42) * l * 0.95, 1.0); return;
      }
      vec3 col = winter() ? vec3(0.745, 0.753, 0.769) : vec3(0.925, 0.91, 0.84);
      vec3 n = vec3(0.0, 1.0, 0.0);
      float d = max(dot(n, uSun), 0.0), s = shadow(vW, n);
      col *= (0.80 + 0.22 * floor(d * 6.0 + 0.5) / 6.0) * (s > 0.5 ? 1.0 : 0.74);
      if (s < 0.5) col *= vec3(0.92, 0.96, 1.08);
      gl_FragColor = vec4(col, 1.0);
    }`;
  const m = mat(FRAG_Z, { uLmap: { value: lmap }, uUvR: { value: new THREE.Vector4(VYR.uv[0], VYR.uv[2], VYR.uv[1] - VYR.uv[0], VYR.uv[3] - VYR.uv[2]) } }, THREE.DoubleSide);
  m.vertexShader = 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
  Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });   // nad zemí bez mihotání
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  world.add(mesh);

  // ---- obrubníky (blok 3): kámen 30 cm × 12 cm po ose 2D pásu obrubníku (zivot.json → obrubniky, vyrez.py) ----
  // Ve 2D je obrubník pás po 21 cm pixelech → zubatý okraj silnice; kámen ho překryje. Spoje v zatáčkách: posun bodu
  // podle průměru sousedních normál (bez klínových mezer). Barva jako 2D C['curb'], v zimě zasněžená horní plocha.
  // osa leží uprostřed 2D pásu (w/2 + 0,175 m), silnice je vlevo (vyrez.py): kámen sahá 0,275 m doleva (do silnice
  // přes zuby okraje, ten kolísá o ~10 cm) a 0,025 m doprava → 30 cm, líc obrubníku 10 cm uvnitř vozovky ve 2D
  const OB = ZIV_DATA?.obrubniky || [], OS = { 1: 0.275, '-1': 0.025 }, OV = 0.12;
  const P = [], N = [], T = [];                                     // T = 1 horní plocha, 0 bok
  const pridej = (a, b, c, n, t) => { P.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { N.push(...n); T.push(t); } };
  let metru = 0;
  for (const o of OB) {
    const w = []; for (let i = 0; i < o.length; i += 3) w.push([o[i], o[i + 1], o[i + 2]]);
    if (w.length < 2) continue;
    const nor = [];                                                  // normála v každém bodě (mapa x, y)
    for (let i = 0; i < w.length; i++) {
      let nx = 0, ny = 0;
      for (const [a, b] of [[i - 1, i], [i, i + 1]]) {
        if (a < 0 || b >= w.length) continue;
        const dx = w[b][0] - w[a][0], dy = w[b][1] - w[a][1], l = Math.hypot(dx, dy) || 1;
        nx += -dy / l; ny += dx / l;
      }
      const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      let k = 1;                                                     // pokos: v ostrém rohu delší, nejvýš 2×
      if (i > 0 && i < w.length - 1) {
        const dx = w[i + 1][0] - w[i][0], dy = w[i + 1][1] - w[i][1], ll = Math.hypot(dx, dy) || 1;
        k = Math.min(2, 1 / Math.max(0.5, nx * (-dy / ll) + ny * (dx / ll)));
      }
      nor.push([nx * k, ny * k]);
    }
    const T3 = (p, n, s, h) => [p[0] + n[0] * OS[s] * s, p[2] + h, -(p[1] + n[1] * OS[s] * s)];
    for (let i = 1; i < w.length; i++) {
      const a = w[i - 1], b = w[i], na = nor[i - 1], nb = nor[i];
      metru += Math.hypot(b[0] - a[0], b[1] - a[1]);
      const aL = T3(a, na, 1, OV), aR = T3(a, na, -1, OV), bL = T3(b, nb, 1, OV), bR = T3(b, nb, -1, OV);
      const aL0 = T3(a, na, 1, -0.05), aR0 = T3(a, na, -1, -0.05), bL0 = T3(b, nb, 1, -0.05), bR0 = T3(b, nb, -1, -0.05);
      pridej(aL, aR, bL, [0, 1, 0], 1); pridej(bL, aR, bR, [0, 1, 0], 1);
      const sn = [(na[0] + nb[0]) / 2, 0, -(na[1] + nb[1]) / 2];   // boky: normála ven z kamene (three: x, 0, −y)
      pridej(aL0, aL, bL0, sn, 0); pridej(bL0, aL, bL, sn, 0);
      pridej(aR, aR0, bR, [-sn[0], 0, -sn[2]], 0); pridej(bR, aR0, bR0, [-sn[0], 0, -sn[2]], 0);
    }
  }
  let obrubnik = null;
  if (P.length) {
    const go = new THREE.BufferGeometry();
    go.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    go.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    go.setAttribute('aTop', new THREE.Float32BufferAttribute(T, 1));
    const FRAG_O = /* glsl */`
      uniform sampler2D uLmap; uniform vec4 uUvR; varying vec3 vW, vN; varying float vTop;
      void main(){
        vec2 uv = (vec2(vW.x, -vW.z) - uUvR.xy) / uUvR.zw;
        if (uLights > 0.5) {
          float l = texture2D(uLmap, uv).r * mihotZde(vW) * (vTop > 0.5 ? 1.0 : 0.6);
          l = floor(l * 5.0 + hash(floor(gl_FragCoord.xy)) * 0.9) / 5.0;
          gl_FragColor = vec4(vec3(1.0, 0.76, 0.42) * l * 0.85, 1.0); return;
        }
        vec3 col = winter() && vTop > 0.5 ? vec3(0.886, 0.902, 0.925) : vec3(0.69, 0.675, 0.635) * (vTop > 0.5 ? 1.0 : 0.88);
        vec3 n = normalize(fn(vN));
        float d = max(dot(n, uSun), 0.0), s = shadow(vW, n);
        col *= (0.80 + 0.22 * floor(d * 6.0 + 0.5) / 6.0) * (s > 0.5 ? 1.0 : 0.74);
        if (s < 0.5) col *= vec3(0.92, 0.96, 1.08);
        gl_FragColor = vec4(col, 1.0);
      }`;
    const mo = mat(FRAG_O, { uLmap: { value: lmap }, uUvR: m.uniforms.uUvR }, THREE.DoubleSide);
    mo.vertexShader = 'attribute float aTop; varying vec3 vW, vN; varying float vTop; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normal; vTop = aTop; gl_Position = projectionMatrix * viewMatrix * w; }';
    obrubnik = new THREE.Mesh(go, mo);
    obrubnik.frustumCulled = false;
    world.add(obrubnik);
  }
  // ---- dopravní značky (blok 4): sloupek 7 cm, štít 2,0–2,8 m nad zemí, líc kreslený v shaderu po pixelech 1/16 ----
  // P4 Dej přednost v jízdě (obrácený trojúhelník 0,9 m, červený okraj, bílá plocha), IP6 Přechod pro chodce
  // (modrý čtverec 0,6 m, bílý trojúhelník, chodec na zebře). Zadní strana a sloupek šedé. Místa z vyrez.py.
  const ZN = ZIV_DATA?.znacky || [];
  const ZP = [], ZNr = [], ZU = [], ZD = [];                       // pozice, normála, uv, druh (0 kov, 1 P4, 2 IP6)
  const kvadr4 = (A, B, C, D, n, druh, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) => {   // A–D proti směru hodin při pohledu z n
    for (const i of [0, 1, 2, 0, 2, 3]) { ZP.push(...[A, B, C, D][i]); ZNr.push(...n); ZU.push(...uv[i]); ZD.push(druh); }
  };
  const krabice = (x, y, z0, z1, ux, uy, sx, sy, druh) => {        // hranol: osa u (šířka sx), v kolmo (hloubka sy)
    const vx = -uy, vy = ux, V = [];
    for (const h of [z0, z1]) for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) V.push([x + ux * a * sx / 2 + vx * b * sy / 2, h, -(y + uy * a * sx / 2 + vy * b * sy / 2)]);
    const st = [[0, 1, 5, 4, [vx * -1, 0, vy]], [1, 2, 6, 5, [ux, 0, -uy]], [2, 3, 7, 6, [vx, 0, -vy]], [3, 0, 4, 7, [-ux, 0, uy]], [4, 5, 6, 7, [0, 1, 0]]];
    for (const [a, b, c, d, n] of st) kvadr4(V[a], V[b], V[c], V[d], n, druh);
  };
  for (const [x, y, z, ang, druh] of ZN) {
    const fx = Math.cos(ang), fy = Math.sin(ang);                   // kam značka hledí (k řidiči)
    const ux = -fy, uy = fx;                                        // šířka štítu (kolmo na pohled)
    const ip6 = druh === 'ip6', S = ip6 ? 0.6 : 0.9, H = ip6 ? 0.6 : 0.78, z0 = z + 2.0;
    krabice(x, y, z - 0.1, z0 + H, 0, 1, 0.07, 0.07, 0);           // sloupek
    const sx = x + fx * 0.05, sy = y + fy * 0.05;                   // štít těsně před sloupkem: jedna plocha,
    const p = (a, h) => [sx + ux * a * S / 2, h, -(sy + uy * a * S / 2)];   // zepředu nákres, zezadu šedý plech
    kvadr4(p(1, z0), p(-1, z0), p(-1, z0 + H), p(1, z0 + H), [fx, 0, -fy], ip6 ? 2 : 1);
  }
  let znacky = null;
  if (ZP.length) {
    const gz = new THREE.BufferGeometry();
    gz.setAttribute('position', new THREE.Float32BufferAttribute(ZP, 3));
    gz.setAttribute('normal', new THREE.Float32BufferAttribute(ZNr, 3));
    gz.setAttribute('uv', new THREE.Float32BufferAttribute(ZU, 2));
    gz.setAttribute('aDruh', new THREE.Float32BufferAttribute(ZD, 1));
    const FRAG_ZN = /* glsl */`
      varying vec3 vW, vN; varying vec2 vU; varying float vD;
      vec3 lic(vec2 uv){                                             // -1 = mimo tvar značky (průhledné)
        vec2 q = (floor(uv * 16.0) + 0.5) / 16.0;                    // pixel-art: 16 × 16 bodů
        if (vD < 1.5) {                                              // P4: obrácený trojúhelník
          float t = min(q.y - abs(q.x - 0.5) * 1.84, 1.0 - q.y);
          if (t < 0.0) return vec3(-1.0);
          return t < 0.11 ? vec3(0.78, 0.1, 0.1) : vec3(0.95, 0.95, 0.93);
        }
        // IP6: modrý čtverec, bílý trojúhelník (špička nahoře), černý chodec, pod ním zebra
        vec3 c = vec3(0.1, 0.33, 0.72);
        if (q.y > 0.14 && q.y < 0.86 && abs(q.x - 0.5) < (0.86 - q.y) * 0.62) c = vec3(0.96);
        if (q.y > 0.18 && q.y < 0.3 && mod(floor(q.x * 16.0), 2.0) < 1.0 && abs(q.x - 0.5) < 0.32) c = vec3(0.12);   // zebra
        if (abs(q.x - 0.5) < 0.04 && q.y > 0.36 && q.y < 0.6) c = vec3(0.12);                                    // tělo
        if (length((q - vec2(0.5, 0.66)) * vec2(1.0, 1.0)) < 0.05) c = vec3(0.12);                               // hlava
        if (abs(q.y - 0.36 + abs(q.x - 0.5) * 0.9) < 0.035 && abs(q.x - 0.5) < 0.12) c = vec3(0.12);               // nohy
        return c;
      }
      void main(){
        if (uLights > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
        vec3 col = vec3(0.56, 0.58, 0.6);                            // pozinkovaný plech
        if (vD > 0.5) {
          vec3 l = lic(vU); if (l.x < 0.0) discard;
          if (dot(vN, cameraPosition - vW) > 0.0) col = l;             // zezadu zůstane plech (stejný tvar)
        }
        vec3 n = normalize(fn(vN));
        gl_FragColor = vec4(shade(col, n, vW), 1.0);
      }`;
    const mz = mat(FRAG_ZN, {}, THREE.FrontSide);
    mz.vertexShader = 'attribute float aDruh; varying vec3 vW, vN; varying vec2 vU; varying float vD; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normal; vU = uv; vD = aDruh; gl_Position = projectionMatrix * viewMatrix * w; }';
    mz.side = THREE.DoubleSide;
    znacky = new THREE.Mesh(gz, mz);
    znacky.frustumCulled = false;
    world.add(znacky);
  }
  return { mesh, obrubnik, znacky, kusu, metru: Math.round(metru), prechodu: PR.length, znacek: ZN.length, seznam: ZN,
    ukaz: (v) => { mesh.visible = !!v; if (obrubnik) obrubnik.visible = !!v; if (znacky) znacky.visible = !!v; } };
})();
