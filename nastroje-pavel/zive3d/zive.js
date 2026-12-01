// ---------- živá 3D zkouška (nastroje-pavel/zive3d, napady/3D-MAPA.md) ----------
// Připojuje se ZA scénu z render.html místo kreslení dlaždic (sestav.py). Používá jeho proměnné:
// world, cam, camDir, renderer, rt, post, postScene, postCam, CLIP, BG, ALPHA, PARAMS, pamVyska, EL, allMats, SEASON, VYR,
// SUN, shadowRT, FLOOR, HE, scene.
// Parametry adresy: fx, fy = střed výřezu v místních souřadnicích čtverce (m), r = poloměr výřezu (m),
// pix = kolik pixelů obrazovky na jeden pixel scény (pixelace), stin = velikost stínové mapy (v sestav.py), season.
// Panel Vzhled: kamera (volná, dron, z ulice), pixel, obrysy, stínování koutů, kreslené barvy, maketa, film, barvy,
// den/noc, slunce, počasí, mlha, roční období, uložení obrázku. Efekty jsou v jednom dokončovacím průchodu (POST), aby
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
const KLIC = `zive3d:${PARAMS.dir || ''}`;
const ULOZENO = (() => { try { return JSON.parse(sessionStorage.getItem(KLIC) || 'null'); } catch { return null; } })();
const VZ = Object.assign({
  kamera: 'volna', pix: Math.max(1, Math.min(4, Math.round(parseFloat(PARAMS.pix ?? '2')))), obrysy: 1, kouty: 0, kreslene: 0,
  maketa: 0, film: 0, barvy: 'prirozene', noc: 0, slunce: 'puvodni', pocasi: 'jasno', mlha: 0,
}, ULOZENO?.vz || {});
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
controls.minZoom = 0.4; controls.maxZoom = 12;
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
let aktivni = cam, actl = controls;
function nastavKameru() {
  const ulice = VZ.kamera === 'ulice';
  if (ulice && aktivni !== pcam) {                               // z ulice: nad bodem, kam se dívá svrchní kamera
    const t = controls.target.clone(); t.y = vyskaTerenu(t.x, t.z) + 2;
    const az = Math.atan2(camDir.x, camDir.z);
    pctl.target.copy(t);
    pcam.position.set(t.x + Math.sin(az) * 70 * Math.cos(0.2), t.y + 70 * Math.sin(0.2), t.z + Math.cos(az) * 70 * Math.cos(0.2));
    pctl.update();
  }
  if (!ulice && aktivni === pcam) {                              // zpět nahoru nad bod, kam se díval chodec
    const d = cam.position.clone().sub(controls.target);
    controls.target.copy(pctl.target); cam.position.copy(pctl.target).add(d);
  }
  aktivni = ulice ? pcam : cam; actl = ulice ? pctl : controls;
  controls.enabled = !ulice; pctl.enabled = ulice;
  for (const c of [controls, pctl]) { c.autoRotate = VZ.kamera === 'dron' && c === controls; c.autoRotateSpeed = 0.7; }
}

// ---------- předlohy: den (rt z render.html) a světla v noci (rtL) ----------
const rtL = new THREE.WebGLRenderTarget(2, 2, { magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
const POST = new THREE.ShaderMaterial({
  uniforms: {
    tC: { value: rt.texture }, tD: { value: rt.depthTexture }, tL: { value: rtL.texture }, px: { value: new THREE.Vector2(1, 1) },
    range: { value: cam.far - cam.near }, uPersp: { value: 0 }, uNear: { value: 0.5 }, uFar: { value: 2500 },
    uInvPV: { value: new THREE.Matrix4() }, uTime: { value: 0 }, uDcil: { value: 1000 },
    uObrys: { value: 1 }, uAO: { value: 0 }, uPoster: { value: 0 }, uTilt: { value: 0 }, uFilm: { value: 0 }, uNoc: { value: 0 },
    uMraky: { value: 0 }, uDest: { value: 0 }, uSnih: { value: 0 }, uMlha: { value: 0 },
    uT: { value: new THREE.Vector3(1, 1, 1) }, uL: { value: new THREE.Vector3() }, uS: { value: 1 }, uC: { value: 1 }, uV: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tC, tD, tL; uniform vec2 px; uniform mat4 uInvPV;
    uniform float range, uPersp, uNear, uFar, uTime, uDcil, uObrys, uAO, uPoster, uTilt, uFilm, uNoc, uMraky, uDest, uSnih, uMlha, uS, uC, uV;
    uniform vec3 uT, uL;
    varying vec2 vUv;
    float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p){ return vn(p) * 0.55 + vn(p * 2.03 + 7.1) * 0.3 + vn(p * 4.11 + 3.7) * 0.15; }
    float lin(float z){ float n = uNear, f = uFar; return 2.0 * n * f / (f + n - (2.0 * z - 1.0) * (f - n)); }
    float D(vec2 o){ float z = texture2D(tD, vUv + o * px).r; return uPersp > 0.5 ? lin(z) : z * range; }
    vec3 barva(vec2 uv){                                     // film: barevné lemy k okrajům (jako levný objektiv)
      if (uFilm < 0.01) return texture2D(tC, uv).rgb;
      vec2 d = uv - 0.5; vec2 o = d * dot(d, d) * 0.03 * uFilm;
      return vec3(texture2D(tC, uv + o).r, texture2D(tC, uv).g, texture2D(tC, uv - o).b);
    }
    void main(){
      float zr = texture2D(tD, vUv).r;
      bool pozadi = zr > 0.99999;
      float d = D(vec2(0.0));
      vec3 c = barva(vUv);
      // maketa (tilt-shift): ostrý pás uprostřed, nahoře a dole rozmazání (12 vzorků na kružnici)
      float b = uTilt * smoothstep(0.12, 0.5, abs(vUv.y - 0.5));
      if (b > 0.01) {
        vec3 a = c; float r = b * 6.0;
        for (int i = 0; i < 12; i++) { float u = float(i) * 0.5236; a += barva(vUv + vec2(cos(u), sin(u)) * px * r * (0.5 + 0.5 * mod(float(i), 2.0))); }
        c = a / 13.0;
      }
      float prah = uPersp > 0.5 ? 0.6 + d * 0.03 : 1.6;           // skok hloubky = hrana (z ulice roste se vzdáleností)
      // pixel-artové obrysy jako v render.html: tmavá hrana u skoku hloubky, světlá nahoře (slábnou s rozmazáním)
      if (uObrys > 0.0 && !pozadi) {
        float up = D(vec2(0.0, 1.0));
        float m = max(max(D(vec2(1.0, 0.0)), D(vec2(-1.0, 0.0))), max(up, D(vec2(0.0, -1.0))));
        float k = uObrys * (1.0 - min(b, 1.0));
        if (m - d > prah) c = (up - d > prah) ? c * mix(1.0, 1.18, min(k, 1.0)) : c * mix(1.0, 0.5, min(k, 1.0)) * (k > 1.0 ? 0.75 : 1.0);
      }
      // stínování koutů: dvojice protilehlých vzorků bližších, než by odpovídalo rovině = kout (rovná plocha se vyruší)
      if (uAO > 0.0 && !pozadi) {
        float ao = 0.0, mez = uPersp > 0.5 ? 2.0 + d * 0.05 : 8.0, sk = uPersp > 0.5 ? 0.05 + d * 0.004 : 0.15;
        for (int i = 0; i < 8; i++) {
          float u = float(i) * 0.3927, r = i < 4 ? 2.5 : 6.0;
          vec2 o = vec2(cos(u), sin(u)) * r;
          float pa = D(o) - d, pb = D(-o) - d;
          if (abs(pa) < mez && abs(pb) < mez) ao += smoothstep(sk, sk * 10.0, -(pa + pb));
        }
        c *= 1.0 - ao / 8.0 * 0.55 * uAO;
      }
      // svět pod pixelem (pro stíny mraků): zpětná projekce z hloubky
      vec4 w = uInvPV * vec4(vUv * 2.0 - 1.0, zr * 2.0 - 1.0, 1.0); w.xyz /= w.w;
      if (uMraky > 0.0 && !pozadi) {
        float n = fbm(w.xz * 0.0045 + vec2(uTime * 0.018, uTime * 0.007));
        c *= 1.0 - smoothstep(0.48, 0.68, n) * 0.32 * uMraky;
      }
      if (uDest > 0.0) c *= 1.0 - 0.18 * uDest;                    // déšť: šerší světlo
      // kreslené barvy: plakátově odstupňované tóny
      if (uPoster > 0.0 && !pozadi) { float lv = 5.0; c = floor(c * lv + 0.5) / lv; }
      // mlha / opar do dálky (svrchní kamera: od roviny bodu, kam se dívá; z ulice: od kamery)
      if (uMlha > 0.0) {
        float f = uPersp > 0.5 ? smoothstep(40.0, 900.0 / uMlha, d) : smoothstep(uDcil - 150.0, uDcil + 700.0 / uMlha, d);
        if (pozadi) f = uPersp > 0.5 ? 1.0 : 0.0;
        vec3 mc = uNoc > 0.5 ? vec3(0.05, 0.06, 0.1) : vec3(0.78, 0.83, 0.88);
        c = mix(c, mc, f * min(0.45 * uMlha, 0.85));
      }
      // noc: ztmavit a zmodrat den, přičíst světla a jejich záři (8 vzorků okolí)
      if (uNoc > 0.5) {
        vec3 l = texture2D(tL, vUv).rgb, g = vec3(0.0);
        for (int i = 0; i < 8; i++) { float u = float(i) * 0.7854; g += texture2D(tL, vUv + vec2(cos(u), sin(u)) * px * 3.0).rgb; }
        c = c * vec3(0.20, 0.24, 0.40) + l * 1.1 + g / 8.0 * 0.55;
      }
      // barevné ladění
      c = c * uT + uL;
      float y = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(y), c, uS);
      c = (c - 0.5) * uC + 0.5;
      // film: studené stíny, teplé světlé tóny, měkká křivka kontrastu, zrno
      if (uFilm > 0.0) {
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c *= mix(vec3(0.93, 0.99, 1.07), vec3(1.07, 1.0, 0.9), smoothstep(0.15, 0.75, l)) * 0.5 * uFilm + (1.0 - 0.5 * uFilm);
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.3 * uFilm);
        c += (h2(floor(vUv / px) + fract(uTime * 5.3) * 73.1) - 0.5) * 0.07 * uFilm * (1.0 - l * 0.5);
      }
      // maketa: trochu sytější a světlejší (jako fotka modelu)
      c = mix(c, mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, 1.25) * 1.04, min(uTilt, 1.0) * 0.6);
      // déšť: šikmé čárky po pixelech; sníh: dvě vrstvy vloček
      vec2 res = 1.0 / px;
      if (uDest > 0.0) {
        vec2 rp = vec2(vUv.x * res.x / 3.0 + vUv.y * res.y * 0.06, vUv.y * res.y / 34.0 + uTime * 7.0);
        rp.y += h2(vec2(floor(rp.x), 3.0)) * 13.0;
        float kap = step(0.9, h2(floor(rp))) * step(fract(rp.x), 0.34) * smoothstep(0.0, 0.5, fract(rp.y));
        c = mix(c, vec3(0.78, 0.83, 0.92), kap * 0.45 * uDest);
      }
      if (uSnih > 0.0) {
        for (int k = 0; k < 2; k++) {
          float s = k == 0 ? 15.0 : 26.0;
          vec2 p = vUv * res / s; p.y += uTime * (k == 0 ? 0.5 : 0.8);
          p.x += sin(uTime * 0.9 + floor(p.y) * 1.7) * 0.25;
          vec2 ci = floor(p), f = fract(p) - 0.5 - (vec2(h2(ci + float(k)), h2(ci + 9.0)) - 0.5) * 0.6;
          float v = step(0.55, h2(ci * 1.3 + 7.0 + float(k))) * (1.0 - smoothstep(0.05, 0.1 + 0.04 * float(k), length(f)));
          c = mix(c, vec3(1.0), v * 0.9 * uSnih);
        }
      }
      vec2 q = vUv - 0.5; c *= 1.0 - (uV + uFilm * 0.3) * smoothstep(0.25, 0.75, length(q * vec2(1.0, 0.8)) * 1.2);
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
function nastavSlunce() {
  const h = SLUNCE[VZ.slunce];
  if (h == null) SUN.copy(SUN0);
  else {
    const az = THREE.MathUtils.degToRad(90 + (h - 6) * 15), el = THREE.MathUtils.degToRad(Math.max(7, 58 * Math.sin(Math.PI * (h - 6) / 12)));
    SUN.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
  }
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

function pouzij() {                                               // nastavení → uniformy, kamera, slunce
  const B = BARVY[VZ.barvy] || BARVY.prirozene;
  const U = POST.uniforms;
  U.uObrys.value = [0, 1, 1.8][VZ.obrysy]; U.uAO.value = VZ.kouty; U.uPoster.value = VZ.kreslene;
  U.uTilt.value = [0, 0.6, 1.0][VZ.maketa]; U.uFilm.value = [0, 0.6, 1.0][VZ.film]; U.uNoc.value = VZ.noc;
  U.uMraky.value = VZ.pocasi === 'jasno' ? 0 : 1; U.uDest.value = VZ.pocasi === 'dest' ? 1 : 0; U.uSnih.value = VZ.pocasi === 'snih' ? 1 : 0;
  U.uMlha.value = [0, 1, 2.2][VZ.mlha];
  U.uT.value.fromArray(B.t); U.uL.value.fromArray(B.l); U.uS.value = B.s; U.uC.value = B.c; U.uV.value = B.v;
  if (pouzij.slunce !== VZ.slunce) { pouzij.slunce = VZ.slunce; nastavSlunce(); }
  nastavKameru();
  velikost();
  try { sessionStorage.setItem(KLIC, JSON.stringify({ vz: VZ, kam: ULOZENO?.kam })); } catch { /* soukromé okno */ }
}
pouzij.slunce = 'puvodni';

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

// ---------- rozhraní: měřič, nápověda, panel Vzhled ----------
const CSS = document.createElement('style');
CSS.textContent = `
  .z-box{position:fixed;padding:6px 9px;font:12px/1.45 -apple-system,system-ui,sans-serif;color:#fff;background:rgba(14,18,28,.62);border-radius:8px;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
  #z-info{left:8px;top:8px;pointer-events:none;white-space:pre}
  #z-napoveda{left:8px;bottom:8px;pointer-events:none;max-width:calc(100vw - 32px)}
  #z-tlacitko{right:8px;top:8px;border:0;padding:8px 14px;font-weight:600;cursor:pointer}
  #z-panel{right:8px;top:48px;width:268px;max-width:calc(100vw - 16px);padding:10px 12px;display:none;max-height:calc(100vh - 110px);overflow:auto;-webkit-overflow-scrolling:touch}
  #z-panel.otevreny{display:block}
  #z-panel h4{margin:9px 0 5px;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;opacity:.7}
  #z-panel h4:first-child{margin-top:0}
  .z-seg{display:flex;flex-wrap:wrap;gap:4px}
  .z-seg button,.z-akce{flex:1 1 auto;min-height:32px;padding:4px 8px;border:1px solid rgba(255,255,255,.18);border-radius:6px;background:rgba(255,255,255,.06);color:#fff;font:12px -apple-system,system-ui,sans-serif;cursor:pointer}
  .z-seg button.vybrany{background:#e8b04a;border-color:#e8b04a;color:#1a1a1a;font-weight:600}
  .z-akce{width:100%;margin-top:12px;font-weight:600}
  .z-pozn{margin-top:4px;font-size:11px;opacity:.6}
  @media (max-width:600px){ body.z-panel-otevreny #z-info{display:none} }`;
document.head.appendChild(CSS);
const el = (tag, id, cls, text) => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; if (text) e.textContent = text; document.body.appendChild(e); return e; };
const info = el('div', 'z-info', 'z-box');
el('div', 'z-napoveda', 'z-box', DOTYK ? '1 prst: otáčení · 2 prsty: přiblížení a posun · dvě klepnutí: otáčet kolem místa'
  : 'Tah: otáčení · pravé tlačítko: posun · kolečko: přiblížení · dvojklik: otáčet kolem místa · P pixel · R zpět');
const tlacitko = el('button', 'z-tlacitko', 'z-box', 'Vzhled');
const panel = el('div', 'z-panel', 'z-box');
tlacitko.addEventListener('click', () => { panel.classList.toggle('otevreny'); document.body.classList.toggle('z-panel-otevreny', panel.classList.contains('otevreny')); });

const OBDOBI = { spring: 'Jaro', summer: 'Léto', autumn: 'Podzim', winter: 'Zima' };
const VYP = [[0, 'Vypnuto'], [1, 'Zapnuto']];
const SKUPINY = [
  ['Kamera', 'kamera', [['volna', 'Volná'], ['dron', 'Dron'], ['ulice', 'Z ulice']], 'Dron krouží sám. Z ulice: pohled zblízka a nízko.'],
  ['Pixel', 'pix', [[1, '1×'], [2, '2×'], [3, '3×'], [4, '4×']]],
  ['Obrysy', 'obrysy', [[0, 'Žádné'], [1, 'Jemné'], [2, 'Výrazné']]],
  ['Stínování koutů', 'kouty', VYP],
  ['Kreslené barvy', 'kreslene', VYP],
  ['Maketa (tilt-shift)', 'maketa', [[0, 'Vypnuto'], [1, 'Slabá'], [2, 'Silná']]],
  ['Film (objektiv a zrno)', 'film', [[0, 'Vypnuto'], [1, 'Jemný'], [2, 'Výrazný']]],
  ['Barvy', 'barvy', Object.entries(BARVY).map(([k, b]) => [k, b.nazev])],
  ['Denní doba', 'noc', [[0, 'Den'], [1, 'Noc']]],
  ['Slunce', 'slunce', [['puvodni', 'Jako v mapě'], ['rano', 'Ráno'], ['poledne', 'Poledne'], ['odpoledne', 'Odpoledne'], ['vecer', 'Večer']]],
  ['Počasí', 'pocasi', [['jasno', 'Jasno'], ['mraky', 'Mraky'], ['dest', 'Déšť'], ['snih', 'Sníh']]],
  ['Mlha', 'mlha', [[0, 'Žádná'], [1, 'Opar'], [2, 'Mlha']]],
  ['Roční období', 'sezona', Object.entries(OBDOBI), 'Období mění povrch a stromy, stránka se načte znovu.'],
];
const tlacitkaSkupin = {};
for (const [nadpis, klic, volby, pozn] of SKUPINY) {
  const h = document.createElement('h4'); h.textContent = nadpis; panel.appendChild(h);
  const seg = document.createElement('div'); seg.className = 'z-seg'; panel.appendChild(seg);
  tlacitkaSkupin[klic] = volby.map(([v, t]) => {
    const b = document.createElement('button'); b.textContent = t; seg.appendChild(b);
    b.addEventListener('click', () => {
      if (klic === 'sezona') return prepniObdobi(v);
      VZ[klic] = v; oznac(); pouzij();
    });
    return [v, b];
  });
  if (pozn) { const p = document.createElement('div'); p.className = 'z-pozn'; p.textContent = pozn; panel.appendChild(p); }
}
const ulozit = document.createElement('button'); ulozit.className = 'z-akce'; ulozit.textContent = 'Uložit obrázek'; panel.appendChild(ulozit);
ulozit.addEventListener('click', () => {
  kresli();                                                       // čerstvý snímek do plátna (preserveDrawingBuffer)
  renderer.domElement.toBlob((blob) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `hodonin-3d-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
});
function oznac() {
  for (const [klic, tl] of Object.entries(tlacitkaSkupin)) for (const [v, b] of tl) b.classList.toggle('vybrany', (klic === 'sezona' ? SEASON : VZ[klic]) === v);
}
function prepniObdobi(s) {
  if (s === SEASON) return;
  const k = { p: cam.position.toArray(), t: controls.target.toArray(), z: cam.zoom };   // z ulice se vrací svrchní kamera
  try { sessionStorage.setItem(KLIC, JSON.stringify({ vz: { ...VZ, kamera: VZ.kamera === 'ulice' ? 'volna' : VZ.kamera }, kam: k })); } catch { /* soukromé okno */ }
  const q = new URLSearchParams(location.search); q.set('season', s);
  location.replace(`${location.pathname}?${q}`);
}
oznac(); pouzij();

let snimku = 0, t0 = performance.now(), fps = 0, msMax = 0, last = performance.now();
const MERENI = [];                                              // pro zkoušku z prohlížeče (window.ZIVE)
addEventListener('keydown', (e) => {
  if (e.key === 'p' || e.key === 'P') { VZ.pix = VZ.pix >= 4 ? 1 : VZ.pix + 1; oznac(); pouzij(); }
  if (e.key === 'r' || e.key === 'R') { VZ.kamera = 'volna'; oznac(); pouzij(); controls.reset(); }
});

// ---------- smyčka ----------
const BGC = new THREE.Color(...BG), CERNA = new THREE.Color(0, 0, 0), NEBE = new THREE.Color(0.62, 0.74, 0.86);
const PV = new THREE.Matrix4();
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
  U.uTime.value = performance.now() / 1000;
  renderer.setClearColor(VZ.noc ? CERNA : ulice ? NEBE : BGC, ALPHA ? 0 : 1);
  renderer.setRenderTarget(rt); renderer.clear(); renderer.render(world, aktivni);
  tri = renderer.info.render.triangles; calls = renderer.info.render.calls;
  if (VZ.noc) {                                                   // druhý průchod jen se světly
    svetla(1);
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
    info.textContent = `${fps.toFixed(0)} snímků/s · nejdelší snímek ${msMax.toFixed(0)} ms\n` +
      `${(tri / 1000).toFixed(0)} tis. trojúhelníků · ${calls} kreslení\n` +
      `${VYR ? `diorama ${2 * RAD} × ${2 * RAD} m` : `výřez ${RAD} m`} · pohled ${az.toFixed(0)}° · načteno za ${(NACTENO / 1000).toFixed(1)} s`;
    snimku = 0; t0 = now; msMax = 0;
  }
  requestAnimationFrame(snimek);
}
requestAnimationFrame(snimek);
window.ZIVE = { MERENI, controls, pctl, cam, pcam, VZ, pouzij, oznac, zamer, get pix() { return VZ.pix; } };
renderer.domElement.addEventListener('webglcontextlost', () => window.ZIVE_STAV?.('❌ Prohlížeč zahodil 3D kreslení (nejspíš došla paměť grafiky). Zkus v adrese menší povrch=2048 a stin=1024.', true));
window.ZIVE_STAV?.('');
window.READY = true;
