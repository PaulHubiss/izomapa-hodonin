"""Živá 3D zkouška: z autorova render.html udělá stránku, která scénu čtverce kreslí živě s otáčecí kamerou.

render.html se NEMĚNÍ: skript ho přečte, nahradí pár míst a konec (kreslení dlaždic) vymění za nastroje-pavel/zive3d/zive.js.
Když autor render.html upraví, stačí skript pustit znovu. Když se změní místo, které se nahrazuje, skript skončí chybou.

  .venv/bin/python nastroje-pavel/zive3d/sestav.py      → build/zive3d/index.html
  .venv/bin/python nastroje-pavel/zive3d/server.py      → http://127.0.0.1:8793/?dir=build/c0_-1&fx=325&fy=675

Podrobnosti a plán: napady/3D-MAPA.md
"""
import pathlib

KOREN = pathlib.Path(__file__).resolve().parents[2]
TU = pathlib.Path(__file__).resolve().parent


# Před modulem: (1) na dotykovém zařízení bez vlastního nastavení menší povrch a stínová mapa (iPhone má málo paměti
# pro WebGL; 2026-12-01 na iPhonu jen černá stránka), (2) chyby a průběh rovnou na stránku (konzoli iPhonu nevidíme).
HLAVA = """
<script>
(function () {
  var q = new URLSearchParams(location.search);
  if ((navigator.maxTouchPoints > 0 || 'ontouchstart' in window) && !q.has('povrch') && !q.has('stin')) {
    if (!/zive3d\\/vyrez\\//.test(q.get('dir') || '')) q.set('povrch', '4096');   // balíček výřezu má povrch malý sám
    q.set('stin', '2048'); location.replace(location.pathname + '?' + q); return;
  }
  var box;
  window.ZIVE_STAV = function (t, chyba) {
    if (!box) { box = document.createElement('div'); box.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:9;padding:8px 10px;font:13px/1.4 -apple-system,system-ui,sans-serif;color:#fff;background:rgba(0,0,0,.7);border-radius:6px;white-space:pre-wrap'; (document.body || document.documentElement).appendChild(box); }
    if (chyba) box.style.background = 'rgba(160,20,20,.9)';
    box.textContent = t; if (t === '') box.remove(), box = null;
  };
  addEventListener('error', function (e) { ZIVE_STAV('❌ ' + (e.message || 'chyba načítání') + (e.filename ? '\\n' + e.filename + ':' + e.lineno : ''), true); }, true);
  addEventListener('unhandledrejection', function (e) { ZIVE_STAV('❌ ' + (e.reason && (e.reason.message || e.reason)), true); });
  addEventListener('DOMContentLoaded', function () { if (!window.READY) ZIVE_STAV('⏳ Načítám scénu… (' + (q.get('povrch') ? 'povrch ' + q.get('povrch') + ' px, stín ' + q.get('stin') : 'plné rozlišení') + ')'); });
})();
</script>"""


# Rozvrh jednoho okna (hh = jeho stálé náhodné číslo 0–1). Asi 30 % oken je prázdných nebo zatažených. Ostatní:
# večer se rozsvítí mezi 15:48 a 18:24, zhasnou mezi 21:18 a 1:00; asi 6 % „nočních sov“ svítí do 3–5:30; polovina
# ráno vstává (5:12–6:30 rozsvítit, 6:36–7:48 zhasnout); pětina svítících občas zhasne a rozsvítí (přecházení po bytě,
# po 25–70 s); část oken mezi 18:30 a 23:30 modravě problikává (televize). Barva od teple oranžové po bílou.
OKNA_GLSL = """uniform float uHodina, uCas;
bool vRozmezi(float h, float a, float b){ a = mod(a, 24.0); b = mod(b, 24.0); return a <= b ? (h >= a && h < b) : (h >= a || h < b); }
vec3 okno(float hh){
  float r2 = fract(hh * 91.7 + 0.13), r3 = fract(hh * 37.3 + 0.71), r4 = fract(hh * 17.9 + 0.37), h = uHodina;
  if (hh < 0.30) return vec3(0.0);
  bool sviti = vRozmezi(h, 15.8 + r2 * 2.6, 21.3 + r3 * 3.7);
  if (r2 > 0.94) sviti = vRozmezi(h, 16.5 + r3, r4 < 0.5 ? 5.0 + r4 * 2.0 : 3.0 + r4 * 2.5);   // sovy (u televize do 5–6 h)
  if (r3 < 0.5 && vRozmezi(h, 5.2 + r4 * 1.3, 6.6 + r2 * 1.2)) sviti = true;
  if (sviti && r4 > 0.8) sviti = hash(vec2(floor(uCas / (25.0 + r3 * 45.0)), hh * 13.0)) > 0.35;
  if (!sviti) return vec3(0.0);
  bool sovaTV = r2 > 0.94 && r4 < 0.5 && vRozmezi(h, 22.0, 6.0);       // noční sova usnula u televize
  if (sovaTV || (r2 > 0.62 && r2 < 0.80 && vRozmezi(h, 18.5, 23.5))) {
    float f = hash(vec2(floor(uCas * (3.0 + r3 * 4.0)), hh * 7.0));
    return vec3(0.55, 0.68, 1.0) * (0.36 + 0.32 * f);
  }
  return mix(vec3(1.0, 0.80, 0.46), vec3(1.0, 0.90, 0.70), r3) * (0.7 + 0.3 * r4);
}
// mihotání pouličního osvětlení: id = číslo lampy; jemné chvění 3–7 % a asi každá šedesátá lampa „vadná“ (občas zhasne)
uniform sampler2D uLampy; uniform vec4 uLampyR;
float mihot(vec2 id){
  float a = hash(id + 0.37), t = uCas;
  float f = 0.94 + 0.035 * sin(t * (6.0 + a * 5.0) + a * 40.0) + 0.025 * sin(t * (17.0 + a * 9.0) + a * 13.0);
  if (a > 0.983 || uLampyR.w > 0.5) {                  // ?vadne=1: všechny lampy vadné (zkouška)
    float k = hash(vec2(floor(t * 7.0), a * 91.0)), z = hash(vec2(floor(t * 0.4), a * 17.0));
    if (z > 0.6) f *= k > 0.5 ? 1.0 : 0.12;
  }
  return f;
}
// chvění v místě w (svět three): podle nejbližší lampy z mapy LAMPY (1 m na texel); bez lampy do 25 m nic
float mihotZde(vec3 w){
  vec2 uv = (vec2(w.x, -w.z) - uLampyR.xy) / uLampyR.z;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 1.0;
  float k = floor(texture2D(uLampy, uv).r * 255.0 + 0.5);
  return k < 0.5 ? 1.0 : mihot(vec2(k, 7.0));
}"""

# Mapa nejbližších lamp pro mihotání (JS, běží při načtení stránky): mřížka 1 m přes výřez (nebo čtverec s pásem sousedů),
# v každém metru do 25 m od lampy číslo nejbližší lampy (1–254), jinak 0. Lampy z scene.props.lamp = [x, y, z, natočení].
LAMPY_JS = """const LAMPY = (() => {   // zive3d: mapa nejbližších lamp (mihotání celého světelného kruhu s lampou)
  const L = (scene.props && scene.props.lamp) || [], R = 25;
  const x0 = VYR ? VYR.x0 : -HE, y0 = VYR ? VYR.y0 : -HE, N = Math.ceil(VYR ? VYR.x1 - VYR.x0 : 2 * HE);
  const id = new Uint8Array(N * N), dist = new Float32Array(N * N).fill(1e9);
  L.forEach(([lx, ly], k) => {
    const cx = lx - x0, cy = ly - y0;
    for (let j = Math.max(0, Math.floor(cy - R)); j <= Math.min(N - 1, Math.ceil(cy + R)); j++)
      for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(N - 1, Math.ceil(cx + R)); i++) {
        const d = (i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2;
        if (d < R * R && d < dist[j * N + i]) { dist[j * N + i] = d; id[j * N + i] = 1 + (k % 254); }
      }
  });
  const tex = new THREE.DataTexture(id, N, N, THREE.RedFormat, THREE.UnsignedByteType);
  tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.unpackAlignment = 1; tex.needsUpdate = true;   // 1 B na texel, šířka nemusí být násobek 4
  return { tex: { value: tex }, r: { value: new THREE.Vector4(x0, y0, N, PARAMS.vadne ? 1 : 0) } };
})();"""


ZABAL_KIT = """function zabalKit(make) {   // zive3d: číslo okna do aw.w skel z K.okna (render.html: blok vlastních modelů)
  return (H, M) => {
    const K = make(H, M), quad = K.quad, tri = K.tri, okna = K.okna;
    let vOknech = false, id = 0;
    const sklo = (B, aw) => vOknech && B === 'X' && Array.isArray(aw) && aw[1] === 1 && !aw[3];
    K.okna = (F, A, B_, o = {}) => { vOknech = (o.sviti ?? 0.35) > 0; try { okna(F, A, B_, o); } finally { vOknech = false; } };
    K.quad = (B, F, a, b, d, e, col, aw) => {
      if (sklo(B, aw)) {                                   // sklo okna: nové číslo podle polohy (záklenek pak dostane totéž)
        const s = Math.sin(F.x * 0.137 + F.y * 0.311 + (a[0] + b[0]) * 12.9898 + (a[1] + b[1]) * 78.233 + a[2] * 37.719) * 43758.5453;
        id = 0.001 + (s - Math.floor(s)) * 0.998;
        aw = [0.55, 1, aw[2] || 0, id];
      }
      return quad(B, F, a, b, d, e, col, aw);
    };
    K.tri = (B, F, a, b, d, col, aw) => tri(B, F, a, b, d, col, sklo(B, aw) ? [0.55, 1, aw[2] || 0, id] : aw);
    return K;
  };
}"""


# Vlnky na vodě (terén): maska voda.png z vyrez.py (R = voda, G = vzdálenost od břehu, ~0,5 u břehu → 1 uprostřed).
# Hladina = povrch terénu (barva vody z prep.py); přes ni pixelové vlnky po 0,1 m: dvě zkřížené vlny, které se pomalu
# převalují, světlé lesky na hřebenech, tmavší důlky, u samého břehu přerušovaný pulzující pruh (šplouchání).
# V noci se v nich lámou odlesky lamp (průchod světel). V zimě je voda zamrzlá (prep.py ji kreslí jako led) → bez vln.
VODA_GLSL = """uniform sampler2D uVoda; uniform vec4 uVodaR;
float vodaZde(vec3 w, out float breh){
  vec2 uv = (vec2(w.x, -w.z) - uVodaR.xy) / uVodaR.z;
  breh = 0.0;
  if (uVodaR.w < 0.5 || uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
  vec3 m = texture2D(uVoda, uv).rgb; breh = m.g; return winter() ? 0.0 : m.r;
}
vec2 vodaPix(vec3 w){ return floor(vec2(w.x, -w.z) / 0.1) * 0.1; }
float sum2(vec2 p){                                   // hodnotový šum 0–1
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// čeření od větru: hřebínky protažené napříč směrem větru (od JZ), dvě vrstvy šumu plují různě rychle → −1 až 1
float vlny(vec2 p){
  float t = uCas;
  vec2 q = vec2(p.x * 0.8 + p.y * 0.6, -p.x * 0.6 + p.y * 0.8) * vec2(1.6, 0.45);
  float n = sum2(q + vec2(t * 0.55, t * 0.10)) * 0.62 + sum2(q * 2.3 + vec2(-t * 0.35, t * 0.42)) * 0.38;
  return (n - 0.5) * 3.4;
}
vec3 hladina(vec3 col, vec3 w){
  float br, vm = vodaZde(w, br);
  if (vm < 0.5) return col;
  vec2 p = vodaPix(w);
  float v = vlny(p) + (hash(floor(p * 2.0)) - 0.5) * 0.12;
  if (v > 0.78) col = mix(col, vec3(0.86, 0.93, 1.0), 0.45);
  else if (v > 0.52) col = mix(col, vec3(0.74, 0.84, 0.95), 0.16);
  else if (v < -0.62) col *= 0.90;
  // úzký pruh přímo u břehu (~0,5 m) jemně pulzuje, přerušovaně (dřív souběžné linky podle masky: ta se mezi
  // blízkými plochami rozlévá i doprostřed řeky → bílé čáry přes vodu)
  if (br < 0.56 && sin(uCas * 1.4 + (p.x + p.y) * 0.9) > 0.2) col = mix(col, vec3(0.90, 0.95, 1.0), 0.22);
  return col;
}"""


# Detaily zblízka, blok 1 (Pavel 2026-12-02): povrch terénu má 0,21 m na pixel, z ulice je rozmazaný. Shader terénu
# k němu přidá jemnou strukturu podle barvy povrchu (kostičky po 4–11 cm, pixel-art bez vyhlazení): tráva = stébla,
# asfalt = zrno a kamínky, světlá dlažba a beton = kostky 40 cm na vazbu se spárami, hlína a písek = zrno, sníh = jiskry.
# Ztrácí se sama podle velikosti pixelu (fwidth): kde pixel obrazovky pokryje víc než ~5 cm, struktura slábne, nad 13 cm
# zmizí → zdálky nebliká (při největším přiblížení shora je pixel na šikmé zemi ~8 cm, proto ne přísněji). Voda ne (má vlnky). uDetail = přepínač Detaily zblízka (zive.js).
DETAIL_GLSL = """uniform float uDetail;
vec3 detailZeme(vec3 col, vec3 w){
  vec2 p = vec2(w.x, -w.z);
  float k = (1.0 - smoothstep(0.05, 0.13, max(fwidth(p.x), fwidth(p.y)))) * uDetail;
  if (k < 0.01) return col;
  float br; if (vodaZde(w, br) > 0.5) return col;
  float mx = max(col.r, max(col.g, col.b)), mn = min(col.r, min(col.g, col.b)), sat = mx - mn;
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  vec3 o = col;
  if (winter() && l > 0.78 && sat < 0.1) {                                  // sníh: řídké jiskry
    o = col + step(0.985, hash(floor(p / 0.04))) * 0.07;
  } else if (col.g > col.r * 1.04 && col.g > col.b * 1.08 && sat > 0.05) {  // tráva: stébla 5 × 11 cm, řady posunuté
    float sx = floor(p.x / 0.05);
    float n = hash(vec2(sx, floor(p.y / 0.11 + hash(vec2(sx, 3.0)))));
    o = col * (0.80 + 0.40 * n) * (0.9 + 0.2 * sum2(p * 0.9));
  } else if (sat < 0.07 && l < 0.5) {                                       // asfalt: zrno a světlejší kamínky
    o = col * (0.90 + 0.16 * hash(floor(p / 0.05))) + step(0.97, hash(floor(p / 0.04) + 17.0)) * 0.08;
  } else if (sat < 0.1) {                                                    // dlažba a beton: kostky 40 cm na vazbu
    float row = floor(p.y / 0.4), sx = p.x + mod(row, 2.0) * 0.2;
    vec2 f = vec2(fract(sx / 0.4), fract(p.y / 0.4));
    o = col * (0.94 + 0.1 * hash(vec2(floor(sx / 0.4), row))) * (1.0 - step(min(f.x, f.y), 0.07) * 0.22);
  } else if (col.r > col.g && col.g > col.b) {                               // hlína, písek, pole
    o = col * (0.86 + 0.24 * hash(floor(p / 0.07)));
  }
  return mix(col, o, k);
}"""


def nahrad(text, co, cim):
    assert co and text.count(co) == 1, f"render.html: čekal jsem právě jeden výskyt {co[:60]!r}"
    return text.replace(co, cim)


def main():
    t = (KOREN / "render.html").read_text(encoding="utf-8")
    zive = "\n".join((TU / f).read_text(encoding="utf-8") for f in ("zivot.js", "auta.js", "znacky.js", "stromy.js", "srazky.js", "chuze.js", "ridic.js", "zive.js"))   # život, auta, stromy, procházka a řízení před smyčkou
    assert zive.count("// @menu.js") == 1, "zive.js: chybí značka // @menu.js"
    zive = zive.replace("// @menu.js", (TU / "menu.js").read_text(encoding="utf-8"))   # levé menu uprostřed zive.js (potřebuje jeho proměnné)
    assert "</script" not in zive
    # stránka leží v build/zive3d/, ale cesty v render.html jsou od kořene projektu
    t = nahrad(t, "<head>", '<head><base href="/"><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">')
    t = nahrad(t, "<title>render</title>", "<title>Hodonín živě ve 3D (zkouška)</title>" + HLAVA)
    # povrch terénu je 8000 × 8000 px (256 MB po rozbalení): ?povrch=4096 vezme zmenšeninu, kterou vyrobí server.py
    t = nahrad(t, "await load(`${DIR}/ground_${SEASON}.png`)",
               "await load(PARAMS.povrch ? `zive3d-povrch/${DIR.replace(/\\//g, '~')}/ground_${SEASON}_${PARAMS.povrch}.png` : `${DIR}/ground_${SEASON}.png`)")
    t = nahrad(t, '{"imports":{"three":"./node_modules/three/build/three.module.js"}}',
               '{"imports":{"three":"./node_modules/three/build/three.module.js","three/addons/":"./node_modules/three/examples/jsm/"}}')
    # stínová mapa 8192² v plovoucí čárce má 256 MB: na telefonu ji jde zmenšit parametrem ?stin=2048
    t = nahrad(t, "new THREE.WebGLRenderTarget(8192, 8192, { depthTexture: new THREE.DepthTexture(8192, 8192, THREE.FloatType) })",
               "new THREE.WebGLRenderTarget(+(PARAMS.stin || 8192), +(PARAMS.stin || 8192), { depthTexture: new THREE.DepthTexture(+(PARAMS.stin || 8192), +(PARAMS.stin || 8192), THREE.FloatType) })")
    # ---- balíček výřezu (vyrez.py, scene.vyrez): terén jen ve výřezu, řez zeminou po jeho obvodu, stín na výřez ----
    t = nahrad(t, "const [OFFX, OFFY] = scene.center || [0, 0];",
               "const [OFFX, OFFY] = scene.center || [0, 0];\nconst VYR = scene.vyrez || null;   // zive3d: výřez (vyrez.py)")
    t = nahrad(t, "    uv.push((x + HALF) / (2 * HALF), (y + HALF) / (2 * HALF));",
               "    uv.push(VYR ? (x - VYR.uv[0]) / (VYR.uv[1] - VYR.uv[0]) : (x + HALF) / (2 * HALF), VYR ? (y - VYR.uv[2]) / (VYR.uv[3] - VYR.uv[2]) : (y + HALF) / (2 * HALF));")
    t = nahrad(t, "  for (let r = 0; r < N - 1; r++) for (let c = 0; c < N - 1; c++) {\n    const a = r * N + c, b = a + 1, d = a + N, e = d + 1;\n    idx.push(a, d, b, b, d, e);",
               "  for (let r = 0; r < N - 1; r++) for (let c = 0; c < N - 1; c++) {\n    if (VYR && (r < VYR.r0 || r >= VYR.r1 || c < VYR.c0 || c >= VYR.c1)) continue;\n    const a = r * N + c, b = a + 1, d = a + N, e = d + 1;\n    idx.push(a, d, b, b, d, e);")
    t = nahrad(t, "const edges = [[(i) => [0, i], [0, 0, -1], 'n'], [(i) => [N - 1, i], [0, 0, 1], 's'], [(i) => [i, 0], [-1, 0, 0], 'w'], [(i) => [i, N - 1], [1, 0, 0], 'e']]",
               "const edges = (VYR ? [[(i) => [VYR.r0, i], [0, 0, -1], 'n', VYR.c0, VYR.c1], [(i) => [VYR.r1, i], [0, 0, 1], 's', VYR.c0, VYR.c1], [(i) => [i, VYR.c0], [-1, 0, 0], 'w', VYR.r0, VYR.r1], [(i) => [i, VYR.c1], [1, 0, 0], 'e', VYR.r0, VYR.r1]]"
               " : [[(i) => [0, i], [0, 0, -1], 'n'], [(i) => [N - 1, i], [0, 0, 1], 's'], [(i) => [i, 0], [-1, 0, 0], 'w'], [(i) => [i, N - 1], [1, 0, 0], 'e']])")
    t = nahrad(t, "for (const [rc, nrm] of edges) for (let i = 0; i < N - 1; i++) {",
               "for (const [rc, nrm, , i0 = 0, i1 = N - 1] of edges) for (let i = i0; i < i1; i++) {")
    t = nahrad(t, "for (const x of [-HE, HE]) for (const z of [-HE, HE])",
               "for (const x of VYR ? [VYR.x0, VYR.x1] : [-HE, HE]) for (const z of VYR ? [-VYR.y1, -VYR.y0] : [-HE, HE])")
    # modely: ve výřezu jen ty z pamatky.json balíčku (popisy v jednom souboru místo stovek dotazů)
    t = nahrad(t, "fetch(vse ? 'pamatky/seznam.json' : 'pamatky/schvalene.json').then((r) => (r.ok ? r.json() : []))",
               "(VYR ? fetch(`${DIR}/pamatky.json`).then((r) => r.json()).then((b) => Object.keys(window.PAM_BALIK = b))"
               " : fetch(vse ? 'pamatky/seznam.json' : 'pamatky/schvalene.json').then((r) => (r.ok ? r.json() : [])))")
    t = nahrad(t, "d = await fetch(`pamatky/${s}.json?v=${V}`).then((r) => r.json());",
               "d = window.PAM_BALIK?.[s] ?? await fetch(`pamatky/${s}.json?v=${V}`).then((r) => r.json());")
    # ---- živá okna v noci (napady/OKNA-V-NOCI.md): každé okno má v shaderu stěn své náhodné číslo hh (render.html);
    # místo pevného „svítí / nesvítí“ z něj uděláme rozvrh domácnosti podle hodiny uHodina a času uCas (zive.js) ----
    t = nahrad(t, "const CLIP = { value: new THREE.Vector3(0, 0, 0) };",
               "const CLIP = { value: new THREE.Vector3(0, 0, 0) };\nconst HODINA = { value: 21 }, CAS = { value: 0 };   // zive3d: hodina a čas pro okna v noci")
    t = nahrad(t, "uClip: CLIP, ...extra,", "uClip: CLIP, uHodina: HODINA, uCas: CAS, ...extra,")
    t = nahrad(t, "const vec3 SNOW = vec3(0.92, 0.94, 0.98);`;", "const vec3 SNOW = vec3(0.92, 0.94, 0.98);\n" + OKNA_GLSL + "`;")
    t = nahrad(t, "      if (w) {\n        if (hh > 0.52) e = vec3(1.0, 0.80, 0.46) * (0.75 + 0.25 * hh);\n"
                  "        else if (hh > 0.44) e = vec3(0.62, 0.74, 1.0) * 0.55;     // televize / chladné světlo\n      }",
               "      if (w) e = okno(hh);   // zive3d: rozvrh domácnosti podle hodin")
    # okna modelů památek: stavebnice (pamatky/_kit.js, K.okna) při stavbě trvale rozsvítí ~35 % skel (aw.x = 0,55).
    # Obal stavebnice (jen tady, _kit.js beze změny) dá sklu každého okna jeho číslo do aw.w; shader pevných tvarů pak
    # svítí podle okno() jako ostatní okna. Dveře (K.dvere = K.okna se sviti: 0) se neoznačí.
    t = nahrad(t, "PAM_KIT = (await import(`./pamatky/_kit.js?v=${V}`)).makeKit;",
               "PAM_KIT = zabalKit((await import(`./pamatky/_kit.js?v=${V}`)).makeKit);")
    t = nahrad(t, "const HODINA = { value: 21 }, CAS = { value: 0 };   // zive3d: hodina a čas pro okna v noci",
               "const HODINA = { value: 21 }, CAS = { value: 0 };   // zive3d: hodina a čas pro okna v noci\n" + ZABAL_KIT)
    t = nahrad(t, "if (uLights > 0.5) { gl_FragColor = vec4(vA.x > 0.5 ? vec3(1.0, 0.86, 0.6) * vA.x : vec3(0.0), 1.0); return; }",
               "if (uLights > 0.5) { gl_FragColor = vec4(vA.w > 0.0005 ? okno(vA.w) * 0.85 : vA.x > 0.5 ? vec3(1.0, 0.86, 0.6) * vA.x * mihotZde(vW) : vec3(0.0), 1.0); return; }")
    # světelný kruh lampy na zemi (lightmapa terénu) se chvěje celý s lampou: každý metr země ví, ke které lampě patří
    # (mapa nejbližších lamp LAMPY, spočítaná při načtení). Dřív buňky 18 m → vadná lampa blikala useknutým čtvercem (Pavel).
    t = nahrad(t, "float l = texture2D(uLmap, vUv).r;", "float l = texture2D(uLmap, vUv).r * mihotZde(vW);")
    t = nahrad(t, "uHodina: HODINA, uCas: CAS,", "uHodina: HODINA, uCas: CAS, uLampy: LAMPY.tex, uLampyR: LAMPY.r,")
    t = nahrad(t, "const HODINA = { value: 21 }, CAS = { value: 0 };   // zive3d: hodina a čas pro okna v noci",
               "const HODINA = { value: 21 }, CAS = { value: 0 };   // zive3d: hodina a čas pro okna v noci\n" + LAMPY_JS)
    # vlnky na vodě (VODA_GLSL): maska z balíčku výřezu, bez ní (celý čtverec) prázdná a vlnky vypnuté
    t = nahrad(t, "  const lmap = await load(`${DIR}/lightmap.png`);",
               "  const lmap = await load(`${DIR}/lightmap.png`);\n"
               "  const VODA = VYR?.voda ? await load(`${DIR}/voda.png`) : Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1), { needsUpdate: true });   // zive3d\n"
               "  VODA.magFilter = VODA.minFilter = THREE.LinearFilter;")
    t = nahrad(t, "const m = mat(TERR_FRAG, { uTex: { value: tex }, uLmap: { value: lmap } });",
               "const m = mat(TERR_FRAG, { uTex: { value: tex }, uLmap: { value: lmap }, uVoda: { value: VODA },"
               " uVodaR: { value: new THREE.Vector4(VYR ? VYR.x0 : 0, VYR ? VYR.y0 : 0, VYR ? VYR.x1 - VYR.x0 : 1, VYR?.voda ? 1 : 0) }, uDetail: DETAIL });")
    t = nahrad(t, "    uniform sampler2D uTex, uLmap;\n", "    uniform sampler2D uTex, uLmap;\n" + VODA_GLSL + "\n" + DETAIL_GLSL + "\n")
    t = nahrad(t, "      vec3 col = texture2D(uTex, vUv).rgb;\n      vec3 n = normalize(vN);",
               "      vec3 col = detailZeme(hladina(texture2D(uTex, vUv).rgb, vW), vW);   // zive3d: vlnky a detaily zblízka\n      vec3 n = normalize(vN);")
    t = nahrad(t, "const HODINA = { value: 21 }, CAS = { value: 0 };   // zive3d: hodina a čas pro okna v noci\n",
               "const HODINA = { value: 21 }, CAS = { value: 0 };   // zive3d: hodina a čas pro okna v noci\n"
               "const DETAIL = { value: 1 };   // zive3d: detaily zblízka na terénu (přepínač v menu)\n")
    t = nahrad(t, "        l = floor(l * 5.0 + hash(floor(gl_FragCoord.xy)) * 0.9) / 5.0;",
               "        { float br; if (vodaZde(vW, br) > 0.5) l *= 0.45 + 1.1 * max(vlny(vodaPix(vW)), 0.0); }   // zive3d: lampy se lámou na hladině\n"
               "        l = floor(l * 5.0 + hash(floor(gl_FragCoord.xy)) * 0.9) / 5.0;")
    # konec: místo kreslení dlaždic živá smyčka
    rez = "const out = document.createElement('canvas');"
    i = t.find(rez)
    assert i > 0 and t.count(rez) == 1, "render.html: nenašel jsem začátek kreslení dlaždic"
    j = t.find("</script>", i)
    assert j > i
    t = t[:i] + zive + t[j:]
    cil = KOREN / "build" / "zive3d" / "index.html"
    cil.parent.mkdir(parents=True, exist_ok=True)
    cil.write_text(t, encoding="utf-8")
    print(f"✅ {cil.relative_to(KOREN)} ({len(t) // 1024} kB)")


if __name__ == "__main__":
    main()
