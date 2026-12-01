"""Balíček výřezu pro živou 3D zkoušku: z hotové scény čtverce (prep.py) vyřízne čtverec kolem bodu, aby telefon
stahoval a stavěl jen to, co ukazuje (2026-12-01: celý čtverec = ~3 s procesoru a 13 MB ve ~250 souborech).

  .venv/bin/python nastroje-pavel/zive3d/vyrez.py namesti 325 675 [--dir build/c0_-1] [--r 300]
  → build/zive3d/vyrez/<název>/: scene.json, ground_<období>.png (plné rozlišení jen výřezu), lightmap.png, pamatky.json
  → stránka: http://127.0.0.1:8793/zive3d.html?dir=build/zive3d/vyrez/namesti

Souřadnice zůstávají souřadnicemi čtverce (budovy, stromy, modely beze změny), mřížka výšek taky celá (čte ji render.html
na mnoha místech). Výřez popisuje scene["vyrez"]: terén se kreslí jen v něm, s řezem zeminou po obvodu (sestav.py upraví
render.html). Výřez musí ležet uvnitř čtverce, protože povrch terénu je obrázek jen přes čtverec: skript ho k okraji posune.
"""
import argparse
import json
import pathlib
import sys

from PIL import Image

KOREN = pathlib.Path(__file__).resolve().parents[2]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("nazev")
    ap.add_argument("x", type=float, help="střed výřezu, metry na východ od středu čtverce")
    ap.add_argument("y", type=float, help="střed výřezu, metry na sever od středu čtverce")
    ap.add_argument("--dir", default="build/c0_-1")
    ap.add_argument("--r", type=float, default=300, help="půl strany výřezu v metrech")
    a = ap.parse_args()

    src = KOREN / a.dir
    s = json.loads((src / "scene.json").read_text(encoding="utf-8"))
    HALF, STEP, N = s["half"], s["step"], s["n"]
    k = round(a.r / STEP)                                  # půl strany v políčkách mřížky
    if 2 * k >= N - 1:
        sys.exit("výřez je větší než čtverec")
    c = round((a.x + HALF) / STEP)                        # střed na uzlu mřížky, celý výřez uvnitř čtverce
    r = round((HALF - a.y) / STEP)
    c = min(max(c, k), N - 1 - k)
    r = min(max(r, k), N - 1 - k)
    c0, c1, r0, r1 = c - k, c + k, r - k, r + k
    x0, x1 = -HALF + c0 * STEP, -HALF + c1 * STEP
    y1, y0 = HALF - r0 * STEP, HALF - r1 * STEP
    if (x0 + x1) / 2 != a.x or (y0 + y1) / 2 != a.y:
        print(f"ℹ️ střed posunut na {(x0 + x1) / 2:.0f}, {(y0 + y1) / 2:.0f} (mřížka {STEP:g} m, výřez uvnitř čtverce)")

    uvnitr = lambda x, y, o=0.0: x0 - o <= x <= x1 + o and y0 - o <= y <= y1 + o

    def bodove(L):                                         # seznamy bodů [x, y, …]
        return [p for p in L if isinstance(p, list) and len(p) >= 2 and uvnitr(p[0], p[1])]

    def cary(L):                                           # lomené čáry: jen úseky uvnitř
        out = []
        for ln in L:
            kus = []
            for p in ln:
                if uvnitr(p[0], p[1]):
                    kus.append(p)
                else:
                    if len(kus) > 1:
                        out.append(kus)
                    kus = []
            if len(kus) > 1:
                out.append(kus)
        return out

    pocty = {}
    pred = len(s["buildings"])
    s["buildings"] = [b for b in s["buildings"] if all(uvnitr(x, y, 0.5) for x, y in b["p"])]
    pocty["budovy"] = (pred, len(s["buildings"]))
    pred = len(s["trees"])
    s["trees"] = bodove(s["trees"])
    pocty["stromy"] = (pred, len(s["trees"]))
    s["lines"] = {kl: cary(v) for kl, v in s["lines"].items()}
    s["props"] = {kp: bodove(v) for kp, v in s["props"].items()}
    for kl in ("cars", "buses", "portals", "herds", "xmas", "rinks", "stalls", "podia", "play"):
        if isinstance(s.get(kl), list):
            s[kl] = bodove(s[kl])
    s["bridges"] = [b for b in s.get("bridges", []) if any(uvnitr(p[0], p[1]) for p in b["p"])]
    s["nb"] = []                                           # žádný neviditelný terén sousedů
    s["ms"] = 0                                            # ani jeho rozšířená mřížka výšek (~0,9 MB)
    s.pop("hext", None)
    s["skirt"] = "nsew"                                    # řez zeminou po celém obvodu výřezu = diorama

    cil = KOREN / "build" / "zive3d" / "vyrez" / a.nazev
    cil.mkdir(parents=True, exist_ok=True)

    # povrch a světelná mapa: jen výřez, plné rozlišení. UV terénu počítá render s přesnými metry ořezu (uv).
    uv = None
    for jm in sorted(p.name for p in src.glob("ground_*.png")) + ["lightmap.png"]:
        im = Image.open(src / jm)
        W, H = im.size
        sx, sy = W / (2 * HALF), H / (2 * HALF)
        px0, px1 = round((x0 + HALF) * sx), round((x1 + HALF) * sx)
        py0, py1 = round((HALF - y1) * sy), round((HALF - y0) * sy)
        im.crop((px0, py0, px1, py1)).save(cil / jm, optimize=True)
        if jm.startswith("ground_") and uv is None:
            uv = [px0 / sx - HALF, px1 / sx - HALF, HALF - py1 / sy, HALF - py0 / sy]   # x0, x1, y0, y1 v metrech
    s["vyrez"] = {"r0": r0, "r1": r1, "c0": c0, "c1": c1, "x0": x0, "x1": x1, "y0": y0, "y1": y1, "uv": uv}
    (cil / "scene.json").write_text(json.dumps(s, separators=(",", ":")), encoding="utf-8")

    # modely památek: jen schválené, jejichž bod leží ve výřezu (+40 m), popisy všech v jednom souboru
    ox, oy = s.get("center") or [0, 0]
    pam = {}
    for slug in json.loads((KOREN / "pamatky" / "schvalene.json").read_text(encoding="utf-8")):
        f = KOREN / "pamatky" / f"{slug}.json"
        if not f.exists():
            continue
        d = json.loads(f.read_text(encoding="utf-8"))
        if d.get("bod") and uvnitr(d["bod"][0] - ox, d["bod"][1] - oy, 40):
            pam[slug] = d
    (cil / "pamatky.json").write_text(json.dumps(pam, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    kb = sum(p.stat().st_size for p in cil.iterdir()) // 1024
    print(f"✅ {cil.relative_to(KOREN)}: výřez {x1 - x0:.0f} × {y1 - y0:.0f} m, "
          + ", ".join(f"{kk} {b}/{p}" for kk, (p, b) in pocty.items()) + f", modelů {len(pam)}, celkem {kb} kB")
    print(f"   http://127.0.0.1:8793/zive3d.html?dir={cil.relative_to(KOREN)}")


if __name__ == "__main__":
    main()
