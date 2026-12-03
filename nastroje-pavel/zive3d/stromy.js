// ---------- stromy: obrázky bez zařezávání, stromy ve 3D, vítr, padající listí a sníh (nastroje-pavel/zive3d/stromy.js) ----------
// sestav.py ho vloží za zivot.js a před zive.js (sdílí proměnné render.html: THREE, scene, SEASON, mat, world, OFFX, OFFY).
// 1) Obrázky (autorovy pixelové kresby, billboardy): celý strom dostane hloubku svého kmene, takže je vždy celý před domem,
//    nebo celý za ním; dřív placka 19 × 26 m prošla zdí a zeď z ní ukrojila kus koruny. Koruna se houpe ve větru.
// 2) 3D: koruna z několika chomáčů (dvacetistěny), stínování v pěti odstínech palety jako kresby a zrno listí podle polohy
//    ve světě (buňky 0,3 m). Zima: řídká síť větviček s hlavními větvemi a sněhem nahoře. Stín vrhají dál neviditelná tělesa
//    z render.html (stínová mapa je statická); vlastní koruna se proto do stínové mapy dívá posunutá ke slunci, jinak by
//    se zastínila svým tělesem.
// 3) Částice: na podzim padá listí, v zimě se z korun občas sesype sníh; jen kolem místa, kam se kamera dívá.
// STROMY.krok(stav) volá zive.js před každým snímkem.
const STROMY = (() => {
  const bb = window.TREE_BB;
  if (!bb) return null;
  const T = scene.trees.filter((t) => t[5] !== 2);                      // stejné pořadí jako instance obrázků
  const VITR = { value: new THREE.Vector2(0.3, 0) };                     // síla, čas (s)
  const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const P = (...hs) => hs.map(hx);
  const hsh = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
  let seed = 777; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // houpání: posun koruny po větru, roste s druhou mocninou výšky nad kmenem, každý strom jinou fází
  const HOUPANI = /* glsl */`
    uniform vec2 uVitr;
    vec3 houpej(vec3 p, vec3 base, vec3 smer) {
      float k = max(p.y, 0.0) * max(p.y, 0.0) / 400.0;
      float f = base.x * 0.37 + base.z * 0.53;
      return p + smer * uVitr.x * k * (sin(uVitr.y * 1.6 + f) + 0.45 * sin(uVitr.y * 3.3 + f * 1.7));
    }`;

  // ---- 1) obrázky: hloubka podle kmene + houpání (vertex shader billboardu z render.html nahrazen) ----
  bb.material.uniforms.uVitr = VITR;
  bb.material.vertexShader = /* glsl */`
    attribute vec2 aTile; uniform vec2 uCell; varying vec2 vUv; varying vec3 vW;
    ${HOUPANI}
    void main(){
      mat4 mi = modelMatrix * instanceMatrix;
      vec4 base = mi * vec4(0.0, 0.0, 0.0, 1.0);                         // pata kmene
      vec4 w = mi * vec4(houpej(position, base.xyz, vec3(1.0, 0.0, 0.0)), 1.0);
      vW = w.xyz; vUv = aTile + uv * uCell;
      gl_Position = projectionMatrix * viewMatrix * w;
      vec4 vb = viewMatrix * base; vb.z += 1.5;                          // kmen o kousek ke kameře (ne do země)
      vec4 cb = projectionMatrix * vb;
      gl_Position.z = cb.z / cb.w * gl_Position.w;                       // celý obrázek v hloubce kmene
    }`;
  bb.material.needsUpdate = true;

  // ---- 2) stromy ve 3D ----
  const ZIMA = SEASON === 'winter';
  const G = {
    summer: [P('#1b3016', '#2b4f21', '#3c6c2d', '#548b3a', '#76a84d'), P('#1a2f19', '#284a26', '#376534', '#4c8043', '#6b9c55'), P('#203316', '#33561f', '#4a7a2a', '#65983a', '#8ab552')],
    spring: [P('#24401b', '#386526', '#518a32', '#6eaa42', '#98c862'), P('#22401f', '#355f2c', '#4c823a', '#68a14b', '#8fc066')],
    blossomW: P('#5d5357', '#a9999f', '#d9ccd1', '#f2e9ed', '#ffffff'),
    blossomP: P('#643646', '#ab5f76', '#d78ba2', '#efb8c8', '#ffe1ea'),
    autumn: [P('#2a3214', '#465a1e', '#62782a', '#7f923a', '#a3ae54'), P('#4a3a10', '#8a6a18', '#c49a28', '#e2c045', '#f4dd78'), P('#4a2410', '#8a4418', '#c46a24', '#e2903a', '#f4b860'), P('#3e1610', '#7a2a1a', '#a83e22', '#cc5a30', '#e88050'), P('#3a2c14', '#6a5226', '#92743a', '#b29452', '#d0b070')],
    conifer: [P('#0e2018', '#173826', '#214e33', '#2d6640', '#3f824d'), P('#10221a', '#1a3c2c', '#24543b', '#316e4a', '#45895a')],
    twig: P('#2c241f', '#4a3d34', '#66564a', '#857262', '#a08c7a'),
  };
  const listnate = ZIMA ? [G.twig] : SEASON === 'autumn' ? G.autumn : SEASON === 'spring' ? G.spring : G.summer;

  // stavebnice: díly do jedné geometrie; aPart 0 = kmen a větve, 1 = listí, 2 = zimní větvičky; aR = posun ke slunci pro stín
  const stavba = () => ({ p: [], n: [], k: [], r: [] });
  function pridej(S, g, m, part, r) {
    g = g.index ? g.toNonIndexed() : g;
    g.applyMatrix4(m); g.computeVertexNormals();                       // nesdílené vrcholy → ploché stěny (pixelový vzhled)
    const p = g.attributes.position.array, n = g.attributes.normal.array;
    for (let i = 0; i < p.length; i++) { S.p.push(p[i]); S.n.push(n[i]); }
    for (let i = 0; i < p.length / 3; i++) { S.k.push(part); S.r.push(r); }
  }
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), SC = new THREE.Vector3(), OSA = new THREE.Vector3(0, 1, 0);
  function hranol(S, a, b, w, part = 0) {                               // kmen nebo větev z bodu a do b (three)
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    Q.setFromUnitVectors(OSA, d.normalize());
    M.compose(V.copy(a).add(b).multiplyScalar(0.5), Q, SC.set(w, len, w));
    pridej(S, new THREE.CylinderGeometry(0.4, 0.5, 1, 5, 1), M, part, 0);
  }
  function chomac(S, x, y, z, rx, ry, part, r) {
    M.compose(V.set(x, y, z), Q.identity(), SC.set(rx, ry, rx));
    pridej(S, new THREE.IcosahedronGeometry(1, 1), M, part, r);
  }
  function geometrie(S) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(S.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(S.n, 3));
    g.setAttribute('aPart', new THREE.Float32BufferAttribute(S.k, 1));
    g.setAttribute('aR', new THREE.Float32BufferAttribute(S.r, 1));
    return g;
  }
  // listnáč výšky H: kmen do 0,45 H, koruna kolem 0,62 H (jako kresba a stínové těleso)
  function listnac(H) {
    const S = stavba(), cy = H * 0.6, part = ZIMA ? 2 : 1, R = H * 0.34;
    hranol(S, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, H * (ZIMA ? 0.62 : 0.5), 0), Math.max(0.35, H * 0.05));
    if (ZIMA) for (let i = 0; i < 5; i++) {                              // hlavní větve do koruny
      const a = (i / 5) * Math.PI * 2 + rnd(), d = H * (0.2 + rnd() * 0.08);
      hranol(S, new THREE.Vector3(0, H * 0.42, 0), new THREE.Vector3(Math.cos(a) * d, H * (0.72 + rnd() * 0.12), Math.sin(a) * d), H * 0.022);
    }
    chomac(S, 0, cy, 0, H * 0.26, H * 0.27, part, R);
    const n = 4 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.8, d = H * (0.13 + rnd() * 0.07), rr = H * (0.15 + rnd() * 0.05);
      chomac(S, Math.cos(a) * d, cy + H * (rnd() * 0.24 - 0.1), Math.sin(a) * d, rr, rr * 0.9, part, R);
    }
    chomac(S, (rnd() - 0.5) * H * 0.1, cy + H * 0.2, (rnd() - 0.5) * H * 0.1, H * 0.15, H * 0.13, part, R);
    return geometrie(S);
  }
  function jehlican(H) {                                                 // patra kuželů
    const S = stavba(), patra = 4;
    hranol(S, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, H * 0.3, 0), Math.max(0.3, H * 0.04));
    for (let i = 0; i < patra; i++) {
      const y0 = H * (0.12 + i * 0.2), v = H * (0.4 - i * 0.04), r = H * 0.2 * (1 - i * 0.2);
      M.compose(V.set(0, y0 + v / 2, 0), Q.setFromAxisAngle(OSA, i * 0.7), SC.set(r, v, r));
      pridej(S, new THREE.ConeGeometry(1, 1, 7, 1), M, 1, H * 0.22);
    }
    return geometrie(S);
  }
  function sloupovity(H) {                                               // túje, topol: protáhlý chomáč
    const S = stavba();
    hranol(S, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, H * 0.15, 0), 0.3);
    chomac(S, 0, H * 0.52, 0, Math.max(0.9, H * 0.12), H * 0.48, 1, Math.max(1, H * 0.13));
    return geometrie(S);
  }
  function ker(H) {
    const S = stavba();
    chomac(S, 0, H * 0.4, 0, 2.2, H * 0.42, ZIMA ? 2 : 1, 2.2);
    chomac(S, 1.1, H * 0.35, 0.6, 1.4, H * 0.32, ZIMA ? 2 : 1, 2.2);
    return geometrie(S);
  }

  const VERT_S = /* glsl */`
    attribute float aPart, aR; attribute vec3 aP1, aP2, aP3, aP4;
    varying vec3 vN, vW, vP1, vP2, vP3, vP4; varying float vPart, vR;
    ${HOUPANI}
    void main(){
      mat4 m = modelMatrix * instanceMatrix;
      vec4 base = m * vec4(0.0, 0.0, 0.0, 1.0);
      float s = length(instanceMatrix[0].xyz);
      vec4 w = m * vec4(position, 1.0);
      w.xyz = houpej(w.xyz - base.xyz, base.xyz, vec3(0.8, 0.0, 0.6)) + base.xyz;
      vW = w.xyz; vN = normalize(mat3(m) * normal);
      vPart = aPart; vR = aR * s; vP1 = aP1; vP2 = aP2; vP3 = aP3; vP4 = aP4;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const FRAG_S = /* glsl */`
    varying vec3 vN, vW, vP1, vP2, vP3, vP4; varying float vPart, vR;
    void main(){
      if (uLights > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
      vec3 n = fn(normalize(vN));
      if (vPart < 0.5) { gl_FragColor = vec4(shade(vec3(0.34, 0.24, 0.16), n, vW), 1.0); return; }
      vec3 c3 = floor(vW / 0.3);
      float h = hash(c3.xz + c3.y * 7.13);
      if (vPart > 1.5 && h < 0.7) discard;                               // zimní koruna: řídká síť větviček
      float d = max(dot(n, uSun), 0.0);
      float s = shadow(vW + uSun * vR, n);                               // ven z vlastního stínového tělesa
      float l = d * mix(0.3, 1.0, s) + (h - 0.5) * 0.3;
      vec3 c = l > 0.7 ? vP4 : l > 0.46 ? vP3 : l > 0.2 ? vP2 : vP1;
      if (winter() && n.y > (vPart > 1.5 ? 0.6 : 0.45) && hash(c3.xz * 1.7 + c3.y) < (vPart > 1.5 ? 0.35 : 0.6)) c = l > 0.25 ? SNOW : SNOW * 0.8;
      if (s < 0.5) c *= vec3(0.86, 0.9, 1.0);
      gl_FragColor = vec4(c, 1.0);
    }`;
  const material = mat(FRAG_S, { uVitr: VITR });
  material.vertexShader = VERT_S;

  // druhy a velikosti jako kresby (DEC_H, CON_H, COL_H, BUSH_H v render.html), listnáče ve třech tvarech
  const DEC_H = [8, 13, 19], CON_H = [9, 15, 22], COL_H = [5, 14], BUSH_H = 3;
  const tridy = [];
  DEC_H.forEach((H) => tridy.push({ H, geo: [listnac(H), listnac(H), listnac(H)], druh: 'dec' }));
  CON_H.forEach((H) => tridy.push({ H, geo: [jehlican(H)], druh: 'con' }));
  COL_H.forEach((H) => tridy.push({ H, geo: [sloupovity(H)], druh: 'col' }));
  tridy.push({ H: BUSH_H, geo: [ker(BUSH_H)], druh: 'bush' });
  const trida = (h, conif, kind) => kind === 1 ? tridy[8] : kind === 3 ? tridy[h < 8 ? 6 : 7]
    : conif ? tridy[h < 12 ? 3 : h < 18 ? 4 : 5] : tridy[h < 10.5 ? 0 : h < 16 ? 1 : 2];
  const skupiny = new Map();                                             // geometrie → stromy
  T.forEach((t, i) => {
    const [x, y, , h, conif, kind] = t;
    const r = hsh(Math.round((x + OFFX) * 100) / 100, Math.round((y + OFFY) * 100) / 100);
    const tr = trida(h, conif, kind), g = tr.geo[Math.floor(r * tr.geo.length)];
    if (!skupiny.has(g)) skupiny.set(g, { tr, stromy: [] });
    skupiny.get(g).stromy.push(i);
  });
  const meshe = [];
  for (const [g, { tr, stromy }] of skupiny) {
    const n = stromy.length, pal = ['aP1', 'aP2', 'aP3', 'aP4'].map(() => new Float32Array(n * 3));
    const mesh = new THREE.InstancedMesh(g, material, n);
    stromy.forEach((ti, k) => {
      const [x, y, z, h, conif] = T[ti];
      const r = hsh(Math.round((x + OFFX) * 100) / 100, Math.round((y + OFFY) * 100) / 100), r2 = hsh(x * 0.71, y * 1.37);
      let p = conif || tr.druh === 'col' ? G.conifer[Math.floor(r2 * 2)] : listnate[Math.floor(r2 * listnate.length)];
      if (SEASON === 'spring' && tr.druh === 'dec' && r2 > 0.9) p = r2 > 0.985 ? G.blossomP : G.blossomW;   // část stromů kvete
      for (let j = 0; j < 4; j++) pal[j].set(p[j + 1], k * 3);
      const s = Math.max(0.75, Math.min(1.3, h / tr.H));
      M.compose(V.set(x, z, -y), Q.setFromAxisAngle(OSA, r * Math.PI * 2), SC.set(s, s, s));
      mesh.setMatrixAt(k, M);
    });
    ['aP1', 'aP2', 'aP3', 'aP4'].forEach((a, j) => g.setAttribute(a, new THREE.InstancedBufferAttribute(pal[j], 3)));
    mesh.frustumCulled = false; mesh.layers.set(1); mesh.visible = false;
    world.add(mesh); meshe.push(mesh);
  }

  // ---- 3) padající listí a sníh z korun ----
  const NC = 260;
  const VERT_C = /* glsl */`
    attribute vec3 aC; varying vec3 vC, vN, vW;
    void main(){
      mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.0);
      vW = w.xyz; vN = normalize(mat3(m) * normal); vC = aC;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`;
  const FRAG_C = /* glsl */`
    varying vec3 vC, vN, vW;
    void main(){
      if (uLights > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
      gl_FragColor = vec4(shade(vC, fn(normalize(vN)), vW), 1.0);
    }`;
  const matC = mat(FRAG_C, {}, THREE.DoubleSide);
  matC.vertexShader = VERT_C;
  const geoC = new THREE.BoxGeometry(1, 1, 1);
  const barvyC = new THREE.InstancedBufferAttribute(new Float32Array(NC * 3), 3);
  geoC.setAttribute('aC', barvyC);
  const castice = new THREE.InstancedMesh(geoC, matC, NC);
  castice.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  castice.frustumCulled = false; castice.layers.set(1);
  world.add(castice);
  const SKRYT = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < NC; i++) castice.setMatrixAt(i, SKRYT);
  // stav částice: x, y (výška), z (three), vx, vy, vz, zem, stav (-1 volná, 0 letí, 1 leží), do (s), otočení, druh (0 list, 1 sníh)
  const C = Array.from({ length: NC }, () => ({ stav: -1 }));
  const LISTI = SEASON === 'autumn' ? G.autumn.map((p) => p[3]).concat(G.autumn.map((p) => p[2])) : null;
  const listnaceIdx = T.map((t, i) => i).filter((i) => !T[i][4] && T[i][5] !== 1 && T[i][5] !== 3);
  const vsechnyIdx = T.map((t, i) => i);
  const volna = () => C.findIndex((c) => c.stav < 0);
  function stromBlizko(seznam, stred, polomer) {                        // náhodný strom v zorném poli (projde všech ~700)
    polomer = Math.max(30, polomer);
    const blizko = seznam.filter((i) => Math.hypot(T[i][0] - stred.x, -T[i][1] - stred.z) < polomer);
    return blizko.length ? T[blizko[Math.floor(Math.random() * blizko.length)]] : null;
  }
  function list(t, cas, sila) {
    const i = volna(); if (i < 0) return;
    const [x, y, z, h] = t, a = Math.random() * Math.PI * 2, d = Math.random() * h * 0.28;
    Object.assign(C[i], {
      x: x + Math.cos(a) * d, y: z + h * (0.45 + Math.random() * 0.35), z: -y + Math.sin(a) * d, vx: 0, vy: -(0.7 + Math.random() * 0.5), vz: 0,
      zem: z + 0.05, stav: 0, do: 0, rot: Math.random() * 6, faze: Math.random() * 6, druh: 0, sila,
    });
    barvyC.setXYZ(i, ...LISTI[Math.floor(Math.random() * LISTI.length)]); barvyC.needsUpdate = true;
  }
  function snih(t) {
    const [x, y, z, h] = t, a0 = Math.random() * Math.PI * 2, d0 = h * 0.2 * Math.random();
    for (let k = 0; k < 16; k++) {
      const i = volna(); if (i < 0) return;
      Object.assign(C[i], {
        x: x + Math.cos(a0) * d0 + (Math.random() - 0.5) * 1.2, y: z + h * (0.75 + Math.random() * 0.15), z: -y + Math.sin(a0) * d0 + (Math.random() - 0.5) * 1.2,
        vx: (Math.random() - 0.5) * 0.4, vy: -Math.random() * 0.5, vz: (Math.random() - 0.5) * 0.4, zem: z + 0.05, stav: 0, do: 0, rot: 0, faze: 0, druh: 1,
      });
      const b = 0.92 + Math.random() * 0.06; barvyC.setXYZ(i, b, b + 0.01, b + 0.04);
    }
    barvyC.needsUpdate = true;
  }

  const SILA = { jasno: 0.25, mraky: 0.5, dest: 0.8, snih: 0.4 };
  let rezim = null, minule = 0, zasobaL = 0, zasobaS = 0;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), sc = new THREE.Vector3();
  function krok(st) {
    if (st.rezim !== rezim) {
      rezim = st.rezim;
      bb.visible = rezim !== '3d';
      for (const m of meshe) m.visible = rezim === '3d';
    }
    const sila = (SILA[st.pocasi] ?? 0.3) * (st.vitr ?? 1);              // vítr, listí a sníh: násobky z Podrobně (menu Město)
    VITR.value.set(sila, st.cas);
    const dt = Math.min(0.1, Math.max(0, st.cas - minule)); minule = st.cas;
    // nové částice: listí ~8 za sekundu v zorném poli (ve větru víc), sníh hrstka asi každé 1,5 s
    if (LISTI && listnaceIdx.length) {
      zasobaL += dt * 8 * (0.6 + sila) * (st.listi ?? 1);
      while (zasobaL >= 1) { zasobaL--; const t = stromBlizko(listnaceIdx, st.stred, st.polomer); if (t) list(t, st.cas, sila); }
    }
    if (ZIMA && vsechnyIdx.length) {
      zasobaS += dt / 1.5 * (st.snih ?? 1);
      while (zasobaS >= 1) { zasobaS--; const t = stromBlizko(vsechnyIdx, st.stred, st.polomer); if (t) snih(t); }
    }
    let zmena = false;
    for (let i = 0; i < NC; i++) {
      const c = C[i];
      if (c.stav < 0) continue;
      zmena = true;
      if (c.stav === 0) {
        if (c.druh === 0) {                                              // list: plachtí a kolébá se
          c.x += (sila * 0.9 + Math.sin(st.cas * 2.3 + c.faze) * 0.6) * 0.8 * dt;
          c.z += (sila * 0.6 + Math.cos(st.cas * 1.7 + c.faze) * 0.4) * 0.8 * dt;
          c.y += c.vy * dt; c.rot += dt * 3;
        } else {                                                         // sníh: zrychluje
          c.vy = Math.max(-4, c.vy - 6 * dt); c.x += c.vx * dt + sila * 0.4 * dt; c.z += c.vz * dt; c.y += c.vy * dt;
        }
        if (c.y <= c.zem) { c.y = c.zem; c.stav = 1; c.do = st.cas + (c.druh === 0 ? 10 : 1.2); }
      } else if (st.cas > c.do) { c.stav = -1; castice.setMatrixAt(i, SKRYT); continue; }
      const lezi = c.stav === 1;
      if (c.druh === 0) {
        e.set(lezi ? 0 : Math.sin(c.rot) * 0.9, c.faze, lezi ? 0 : Math.cos(c.rot * 0.7) * 0.6);
        m4.compose(pos.set(c.x, c.y, c.z), q.setFromEuler(e), sc.set(0.3, 0.05, 0.24));
      } else {
        const s = lezi ? 0.22 * Math.max(0, (c.do - st.cas) / 1.2) : 0.2;
        m4.compose(pos.set(c.x, c.y, c.z), q.identity(), sc.set(s, s, s));
      }
      castice.setMatrixAt(i, m4);
    }
    if (zmena) castice.instanceMatrix.needsUpdate = true;
  }
  return { krok, meshe, castice, pocty: () => ({ stromu: T.length, tvaru: meshe.length, castic: C.filter((c) => c.stav >= 0).length }) };
})();
