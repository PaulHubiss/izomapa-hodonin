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
const KLIC = `zive3d4:${PARAMS.dir || ''}`;                     // 2 = pixel 1×, 3 = 3D stromy, 4 = levé menu a hodina 0–24 (staré nastavení neplatí)
const ULOZENO = (() => { try { return JSON.parse(sessionStorage.getItem(KLIC) || 'null'); } catch { return null; } })();
const VZ = Object.assign({
  kamera: 'volna', pix: Math.max(1, Math.min(4, Math.round(parseFloat(PARAMS.pix ?? '1')))), obrysy: 1, kouty: 0, kreslene: 0,
  maketa: 0, film: 0, barvy: 'prirozene', noc: 0, hodina: 21, slunce: 'puvodni', pocasi: 'jasno', mlha: 0, zivot: 1, auta: 1, stromy: '3d', vlny: 1, realny: 0,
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
// předvolby: celá kombinace vzhledu jedním klepnutím (kameru nemění); sezona = přenačtení s jiným obdobím
const ZAKLAD = { pix: 1, obrysy: 1, kouty: 0, kreslene: 0, maketa: 0, film: 0, barvy: 'prirozene', noc: 0, hodina: 21, slunce: 'puvodni', pocasi: 'jasno', mlha: 0 };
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
};
const predvolbaVZ = (p) => { const { nazev, sezona, ...v } = PREDVOLBY[p]; return { ...ZAKLAD, ...v }; };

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
        vec3 mc = mix(vec3(0.78, 0.83, 0.88), vec3(0.05, 0.06, 0.1), uNoc);
        c = mix(c, mc, f * min(0.45 * uMlha, 0.85));
      }
      // noc: ztmavit a zmodrat den, přičíst světla a jejich záři (8 vzorků okolí); uNoc 0–1 = soumrak a rozednívání,
      // světla při rozednívání pohasínají rychleji, než se rozjasní (uNoc²)
      if (uNoc > 0.001) {
        vec3 l = texture2D(tL, vUv).rgb, g = vec3(0.0);
        for (int i = 0; i < 8; i++) { float u = float(i) * 0.7854; g += texture2D(tL, vUv + vec2(cos(u), sin(u)) * px * 3.0).rgb; }
        vec3 tma = c * mix(vec3(1.0), vec3(0.20, 0.24, 0.40), uNoc);
        if (pozadi) tma = mix(c, vec3(0.0), uNoc);
        c = tma + (l * 1.1 + g / 8.0 * 0.55) * uNoc * uNoc;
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
// směr slunce: hodina (číslo) → azimut od severu po směru hodin a výška nad obzorem; null = jako v mapě. Jen osvětlení,
// stínová mapa až v nastavSlunce (táhnutí hodiny v menu a Den za minutu mění směr hned, stín méně často)
function smerSlunce(h) {
  if (h == null) { SUN.copy(SUN0); return; }
  h = Math.min(18.6, Math.max(6.4, h));
  const az = THREE.MathUtils.degToRad(90 + (h - 6) * 15), el = THREE.MathUtils.degToRad(Math.max(7, 58 * Math.sin(Math.PI * (h - 6) / 12)));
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

function pouzij() {                                               // nastavení → uniformy, kamera, slunce
  const B = BARVY[VZ.barvy] || BARVY.prirozene;
  const U = POST.uniforms;
  U.uObrys.value = [0, 1, 1.8][VZ.obrysy]; U.uAO.value = VZ.kouty; U.uPoster.value = VZ.kreslene;
  U.uTilt.value = [0, 0.6, 1.0][VZ.maketa]; U.uFilm.value = [0, 0.6, 1.0][VZ.film];   // uNoc nastavuje kresli() podle hodiny
  U.uMraky.value = VZ.pocasi === 'jasno' ? 0 : 1; U.uDest.value = VZ.pocasi === 'dest' ? 1 : 0; U.uSnih.value = VZ.pocasi === 'snih' ? 1 : 0;
  U.uMlha.value = [0, 1, 2.2][VZ.mlha];
  U.uT.value.fromArray(B.t); U.uL.value.fromArray(B.l); U.uS.value = B.s; U.uC.value = B.c; U.uV.value = B.v;
  if (pouzij.slunce !== VZ.slunce && VZ.hodina !== 'plyne') { pouzij.slunce = VZ.slunce; nastavSlunce(); }
  for (const u of VODA_U) u.value.w = VZ.vlny && VYR?.voda ? 1 : 0;   // vlnky na vodě (menu Město)
  nastavKameru();
  velikost();
  try { sessionStorage.setItem(KLIC, JSON.stringify({ vz: VZ, kam: ULOZENO?.kam })); } catch { /* soukromé okno */ }
}
pouzij.slunce = 'puvodni';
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
  if (e.key === 'p' || e.key === 'P') { VZ.pix = VZ.pix >= 4 ? 1 : VZ.pix + 1; oznac(); pouzij(); }
  if (e.key === 'r' || e.key === 'R') { VZ.kamera = 'volna'; oznac(); pouzij(); controls.reset(); }
  if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && VZ.kamera !== 'chuze' && VZ.kamera !== 'auto' && e.target.tagName !== 'SELECT' && !e.metaKey && !e.ctrlKey && !e.altKey) {
    e.preventDefault(); listuj(e.key === 'ArrowRight' ? 1 : -1);
  }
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
  ZIVOT?.krok({ zapnuto: !!VZ.zivot, nocni: nocF > 0.3, hodina: h, pocasi: VZ.pocasi });
  menuKrok();
  AUTA?.krok({ zapnuto: !!VZ.auta, nocni: nocF > 0.3, hodina: VZ.noc ? h : SLUNCE[VZ.slunce] ?? 14, pocasi: VZ.pocasi, cas: U.uTime.value });
  STROMY?.krok({ rezim: VZ.stromy, cas: U.uTime.value, pocasi: VZ.pocasi, stred: actl.target,   // listí a sníh jen v zorném poli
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
window.ZIVE = { ZIVOT, AUTA, STROMY, chuze, ridic, world, MERENI, controls, pctl, cam, pcam, VZ, pouzij, oznac, zamer, listuj, nastavHodinu, MS: MENU_ST, PREDVOLBY, pouzijPredvolbu, jePredvolba, get pix() { return VZ.pix; } };
renderer.domElement.addEventListener('webglcontextlost', () => window.ZIVE_STAV?.('❌ Prohlížeč zahodil 3D kreslení (nejspíš došla paměť grafiky). Zkus v adrese menší povrch=2048 a stin=1024.', true));
window.ZIVE_STAV?.('');
window.READY = true;
