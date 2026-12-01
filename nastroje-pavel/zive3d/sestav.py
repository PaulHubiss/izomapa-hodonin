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


def nahrad(text, co, cim):
    assert co and text.count(co) == 1, f"render.html: čekal jsem právě jeden výskyt {co[:60]!r}"
    return text.replace(co, cim)


def main():
    t = (KOREN / "render.html").read_text(encoding="utf-8")
    zive = (TU / "zive.js").read_text(encoding="utf-8")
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
