// ---------- srážky ve 3D: padající sníh a déšť (nastroje-pavel/zive3d/srazky.js) ----------
// Pavel 2026-12-02: sníh (a déšť) byl vrstva přilepená na obrazovku (dokončovací průchod v zive.js), při otáčení
// a posunu kamery se nehýbal s městem. Tady jsou vločky body a kapky krátké čárky ve vzduchu kolem místa, kam se kamera
// dívá. Polohu počítá grafická karta z náhodného bodu a času: pád, vítr (posuvník Vítr), u vloček kolébání. Prostor je
// opakující se kvádr ukotvený ve světě (mod velikosti kvádru), takže vločky při pohybu kamery stojí ve světě, za domy
// se schovají (hloubka) a z ulice padají kolem kamery. Hustota = posuvníky Déšť a Sněžení (0–2, část bodů).
// Velikost bodu v pixelech scény (pixel-art), nejméně 1 px. Do hloubky nezapisují (obrysy a stín v koutech je nevidí).
// V průchodu světel (noc) nesvítí. sestav.py ho vloží za stromy.js; krok() volá zive.js každý snímek.
const SRAZKY = (() => {
  const NS = 16000, ND = 12000;                                       // nejvíc vloček a kapek (body jsou levné)
  const rnd = (n, k) => { const a = new Float32Array(n * k); for (let i = 0; i < a.length; i++) a[i] = Math.random(); return a; };
  const U = {
    uCen: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3(300, 60, 300) }, uT: { value: 0 },
    uVitr: { value: new THREE.Vector2(1.2, 0.5) }, uPxM: { value: 10 }, uPersp: { value: 0 },
    // jen nad dioramatem (three x0, x1, z0, z1): shora by jinak vločky visely v prázdnu kolem výřezu
    uOk: { value: VYR ? new THREE.Vector4(VYR.x0, VYR.x1, -VYR.y1, -VYR.y0) : new THREE.Vector4(-1e9, 1e9, -1e9, 1e9) },
  };
  const VERT = /* glsl */`
    uniform vec3 uCen, uVel; uniform float uT, uPxM, uPersp; uniform vec2 uVitr; uniform vec4 uOk;
    bool mimo(vec3 w){ return w.x < uOk.x || w.x > uOk.y || w.z < uOk.z || w.z > uOk.w; }
    attribute vec3 aR; attribute float aKonec;
    varying vec3 vW; varying float vA;
    // poloha ve světě: náhodný bod v kvádru + pád a vítr, zabalené kolem středu (vločka stojí ve světě, i když se kvádr hýbe)
    vec3 poloha(float rych, float kolebani, float zpozdeni){
      float t = uT - zpozdeni;
      vec3 p = aR * uVel;
      p.y -= t * rych * (0.75 + 0.5 * aR.x);
      p.xz += uVitr * t * (0.6 + 0.8 * aR.z);
      p.x += sin(t * 1.3 + aR.y * 40.0) * kolebani; p.z += cos(t * 1.1 + aR.x * 40.0) * kolebani;
      vec3 o = vec3(uCen.x - uVel.x * 0.5, uCen.y, uCen.z - uVel.z * 0.5);
      return o + mod(p - o, uVel);
    }`;
  // sníh: body; velikost vločky ~8 cm, z dálky nejméně 1 px
  const snihMat = mat(/* glsl */`
    varying vec3 vW; varying float vA;
    void main(){
      if (uLights > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
      gl_FragColor = vec4(vec3(0.97, 0.98, 1.0) * (0.86 + 0.14 * vA), 1.0);
    }`, U);
  snihMat.vertexShader = VERT + /* glsl */`
    void main(){
      vec3 w = poloha(1.1, 0.35, 0.0);
      vW = w; vA = aR.y;
      vec4 mv = viewMatrix * vec4(w, 1.0);
      gl_Position = projectionMatrix * mv;
      float s = uPersp > 0.5 ? 0.08 * uPxM / max(1.0, -mv.z) : 0.08 * uPxM;
      gl_PointSize = clamp(floor(s + 0.5 + aR.z * 0.6), 1.0, 5.0);
      if (mimo(w)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);            // mimo výřez: mimo obraz
    }`;
  // déšť: krátké čárky ve směru pádu (konec o 0,05 s zpět), 1 px široké
  const destMat = mat(/* glsl */`
    varying vec3 vW; varying float vA;
    void main(){
      if (uLights > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
      gl_FragColor = vec4(mix(vec3(0.72, 0.77, 0.86), vec3(0.93, 0.95, 1.0), vA), 1.0);
    }`, U);
  destMat.vertexShader = VERT + /* glsl */`
    void main(){
      vec3 a = poloha(9.0, 0.0, 0.0), b = poloha(9.0, 0.0, 0.09);   // čárka = dráha za 0,09 s (~0,8 m)
      vec3 w = aKonec > 0.5 ? b : a;
      if (distance(a, b) > 3.0) w = a;                               // zabalení přes okraj kvádru: nekreslit čáru přes celý prostor
      vW = w; vA = aKonec;
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      if (mimo(a)) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    }`;
  for (const m of [snihMat, destMat]) Object.assign(m, { depthWrite: false, transparent: false });
  const gS = new THREE.BufferGeometry();
  gS.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NS * 3), 3));
  gS.setAttribute('aR', new THREE.Float32BufferAttribute(rnd(NS, 3), 3));
  gS.setAttribute('aKonec', new THREE.Float32BufferAttribute(new Float32Array(NS), 1));
  const gD = new THREE.BufferGeometry();
  const rD = rnd(ND, 3), r2 = new Float32Array(ND * 6), k2 = new Float32Array(ND * 2);
  for (let i = 0; i < ND; i++) { for (let j = 0; j < 3; j++) { r2[i * 6 + j] = rD[i * 3 + j]; r2[i * 6 + 3 + j] = rD[i * 3 + j]; } k2[i * 2 + 1] = 1; }
  gD.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(ND * 6), 3));
  gD.setAttribute('aR', new THREE.Float32BufferAttribute(r2, 3));
  gD.setAttribute('aKonec', new THREE.Float32BufferAttribute(k2, 1));
  const snih = new THREE.Points(gS, snihMat), dest = new THREE.LineSegments(gD, destMat);
  for (const o of [snih, dest]) { o.frustumCulled = false; o.visible = false; o.renderOrder = 5; world.add(o); }

  // velikost kvádru po skocích (~19 %): při plynulé změně by se každý snímek přeskládaly všechny vločky (perioda mod)
  const skok = (s) => Math.pow(2, Math.round(Math.log2(s) * 4) / 4);
  const C = new THREE.Vector3(), D = new THREE.Vector3();
  // st: kamera (aktivní), cil (kam se dívá: OrbitControls / procházka 8 m / auto 3 m před sebou), persp (z ulice, pěšky,
  // za volantem), ortho (svrchní kamera), snih a dest (0–2), vitr (násobek), cas (s), pxM (pixelů na metr)
  // Kvádr je vždy kolem toho, na co se kamera dívá (2026-12-02: dřív kolem kamery → z ulice se díváš 70 m daleko a tam
  // nesněžilo; shora čtverec podle šířky záběru, ale šikmý pohled sahá do hloubky ~2× dál → okraj bez sněhu).
  function krok(st) {
    const persp = st.persp;
    let S, H;
    if (persp) {                                                    // od kamery k cíli a kus za něj, kamera uvnitř
      D.copy(st.cil).sub(st.kamera.position); D.y = 0;
      const L = Math.max(8, D.length()); D.normalize();
      const A = Math.max(15, L * 0.55);
      S = skok(Math.max(60, L * 1.5 + 30)); H = Math.min(70, Math.max(25, S * 0.4));
      C.copy(st.kamera.position).addScaledVector(D, A);
    } else {                                                        // viditelná plocha země: šířka × hloubka (šikmo)
      const o = st.ortho, el = Math.max(0.3, Math.asin(Math.min(1, Math.abs(st.smer.y))));
      const W = (o.right - o.left) / o.zoom, Hz = (o.top - o.bottom) / o.zoom / Math.sin(el);
      S = skok(Math.min(900, Math.max(80, Math.max(W, Hz) * 1.15))); H = 70;
      C.copy(st.cil);
    }
    U.uVel.value.set(S, H, S);
    U.uCen.value.set(C.x, pamVyska(C.x, -C.z) - (persp ? 4 : 2), C.z);
    U.uT.value = st.cas; U.uPxM.value = st.pxM; U.uPersp.value = persp ? 1 : 0;
    const v = 0.9 * (st.vitr ?? 1);
    U.uVitr.value.set(v * 1.2, -v * 0.6);
    // hustota: z ulice stejná na metr krychlový (větší kvádr = víc vloček, nejvýš NS / ND), shora podle plochy záběru
    const f = persp ? Math.min(1, (S * S * H) / (60 * 60 * 25) * 0.45) : 0.35 + 0.65 * Math.min(1, (S * S) / (300 * 300));
    const ns = Math.round(NS * Math.min(1, st.snih / 2) * f);
    const nd = Math.round(ND * Math.min(1, st.dest / 2) * Math.min(1, f * (persp ? 1.1 : 1)));
    snih.visible = ns > 0; dest.visible = nd > 0;
    gS.setDrawRange(0, ns); gD.setDrawRange(0, nd * 2);
  }
  return { krok, snih, dest };
})();
