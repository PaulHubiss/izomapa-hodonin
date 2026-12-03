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
import math
import pathlib
import sys

from PIL import Image

KOREN = pathlib.Path(__file__).resolve().parents[2]


def zivot_vyrezu(s, src, x0, x1, y0, y1):
    """Podklady pro život ve výřezu (zivot.js): cesty chodců, plavební dráha loděk, místa kachen a labutí.

    Souřadnice čtverce (x, y) a výška z každého bodu předem (terén z mřížky výšek, na mostě mostovka), aby prohlížeč
    jen interpoloval. Chodci: site/chodci.json (nastroje-pavel/chodci.py, svět mapy → odečte se střed čtverce).
    Loďky: osa řeky z info_src.json (water.streams) mimo mosty, nejdelší kus ve výřezu. Ptáci: body na vodě aspoň 5 m
    od břehu.
    """
    import random
    import shapely
    from shapely.geometry import LineString, Point, Polygon, box

    HALF, STEP, N, HS = s["half"], s["step"], s["n"], s["heights"]

    def teren(x, y):
        fc, fr = (x + HALF) / STEP, (HALF - y) / STEP
        c0 = max(0, min(N - 2, int(fc // 1))); r0 = max(0, min(N - 2, int(fr // 1)))
        u, v = max(0.0, min(1.0, fc - c0)), max(0.0, min(1.0, fr - r0))
        h = lambda r, c: HS[r * N + c]
        return (h(r0, c0) * (1 - u) + h(r0, c0 + 1) * u) * (1 - v) + (h(r0 + 1, c0) * (1 - u) + h(r0 + 1, c0 + 1) * u) * v

    mosty = []                                             # (pás mostu, osa, výšky mostovky)
    for b in s.get("bridges", []):
        osa = LineString([(p[0], p[1]) for p in b["p"]])
        mosty.append((osa.buffer(float(b.get("w", 4)) / 2 + 0.3), osa, [p[2] for p in b["p"]]))

    def vyska(x, y):
        z = teren(x, y)
        for pas, osa, zz in mosty:
            if pas.contains(Point(x, y)):
                t = osa.project(Point(x, y)) / max(osa.length, 1e-6) * (len(zz) - 1)
                i = min(int(t), len(zz) - 2)
                z = max(z, zz[i] * (1 - (t - i)) + zz[i + 1] * (t - i))
        return z

    ramec = box(x0 + 1, y0 + 1, x1 - 1, y1 - 1)

    def kusy(g):
        g = g.intersection(ramec)
        return [g] if g.geom_type == "LineString" else [k for k in getattr(g, "geoms", []) if k.geom_type == "LineString"]

    def s_vyskou(ln, krok):
        ln = shapely.segmentize(ln, krok)
        return [round(v, 2) for x, y in ln.coords for v in (x, y, vyska(x, y))]

    out = {}
    ch = KOREN / "site" / "chodci.json"
    if ch.exists():
        ox, oy = s.get("center") or [0, 0]
        cesty = []
        for w, a in json.loads(ch.read_text(encoding="utf-8")).get("cesty", []):
            ln = LineString([(a[i] - ox, a[i + 1] - oy) for i in range(0, len(a) - 1, 2)])
            for k in kusy(ln):
                if k.length > 8:
                    cesty.append([w, s_vyskou(k, 2.5)])
        out["cesty"] = cesty

    # silnice pro auta (auta.js): kusy z klikací vrstvy čtverce (site/overlay/<čtverec>.json, overlay.py) bez obslužných
    # cest, oříznuté na výřez, body po 4 m s výškou; atributy jako ve 2D (třída c, jednosměrka o, intenzita v, nákladní t,
    # limit l, rampa x)
    ov = KOREN / "site" / "overlay" / f"{src.name}.json"
    if ov.exists():
        ox, oy = s.get("center") or [0, 0]
        silnice = []
        for r in json.loads(ov.read_text(encoding="utf-8")).get("roads", []):
            if r.get("c") == "service" or len(r.get("w", [])) < 2:
                continue
            ln = LineString([(p[0] - ox, p[1] - oy) for p in r["w"]])
            for k in kusy(ln):
                if k.length > 1:
                    silnice.append({"w": s_vyskou(k, 4), **{a: r[a] for a in ("c", "o", "v", "t", "l", "x") if a in r}})
        out["silnice"] = silnice

        # obrubníky (znacky.js, detaily zblízka blok 3, Pavel 2026-12-02): ve 2D je obrubník pás šířky 0,35 m kolem každé
        # silnice široké aspoň 3,5 m (prep.py: line(..., C['curb'], w + 0.7) pod silnicí). Tady osa toho pásu = hranice
        # sjednocení silnic rozšířených o w/2 + 0,175 m → na křižovatkách a vjezdech se obrubníky samy přeruší. Šířky jako
        # prep.py rwidth (RW; jednosměrný pás velké silnice 60 %, sjezd nejvýš 5 m). Na mostech ne (mostovka má vlastní boky).
        RW = {"motorway": 18, "trunk": 12, "primary": 10, "secondary": 9, "tertiary": 8, "residential": 6, "unclassified": 6,
              "living_street": 5, "service": 3.6, "pedestrian": 4, "track": 3}
        VELKE = {"motorway", "trunk", "primary", "secondary", "tertiary"}

        def sirka(r):
            w = RW.get(r.get("c"), 3)
            if r.get("c") in VELKE:
                if r.get("x"):
                    return min(w, 5.0)
                if r.get("o"):
                    return round(w * 0.6, 1)
            return w

        pasy, vozovka = [], []
        for r in json.loads(ov.read_text(encoding="utf-8")).get("roads", []):
            w = sirka(r)
            if w < 3.5 or len(r.get("w", [])) < 2:
                continue
            ln = LineString([(p[0] - ox, p[1] - oy) for p in r["w"]])
            pasy.append(ln.buffer(w / 2 + 0.175))
            vozovka.append(ln.buffer(w / 2))
        if pasy:
            hrana = shapely.union_all(pasy).boundary.intersection(box(x0 + 2, y0 + 2, x1 - 2, y1 - 2))
            if mosty:
                hrana = hrana.difference(shapely.union_all([pas.buffer(1.5) for pas, _, _ in mosty]))
            kusy_h = [hrana] if hrana.geom_type == "LineString" else [k for k in getattr(hrana, "geoms", []) if k.geom_type == "LineString"]
            if len(kusy_h) > 1:                                   # navazující kousky spojit (méně spojů v obrubníku)
                m = shapely.line_merge(shapely.MultiLineString(kusy_h))
                kusy_h = [m] if m.geom_type == "LineString" else list(m.geoms)
            # natočit tak, aby silnice byla vlevo (znacky.js posune kámen o kousek do silnice přes zuby 2D okraje)
            voz = shapely.union_all(vozovka)
            shapely.prepare(voz)

            def vlevo_silnice(k):
                hlasy = 0
                for f in (0.2, 0.5, 0.8):
                    d = k.length * f
                    a, b = k.interpolate(max(0, d - 0.5)), k.interpolate(min(k.length, d + 0.5))
                    dx, dy = b.x - a.x, b.y - a.y
                    l = math.hypot(dx, dy) or 1
                    s = k.interpolate(d)
                    hlasy += 1 if voz.contains(Point(s.x - dy / l * 0.6, s.y + dx / l * 0.6)) else -1
                return hlasy > 0

            kusy_h = [k if vlevo_silnice(k) else LineString(list(k.coords)[::-1]) for k in kusy_h if k.length > 1]
            out["obrubniky"] = [s_vyskou(k, 3) for k in kusy_h]

        # přechody a dopravní značky (znacky.js, detaily zblízka blok 4): stejná pravidla jako prep.py ve 2D.
        # Přechody: Overture infrastructure class crossing (data_<čtverec>/infrastructure.parquet), natočené podle
        # nejbližší silnice do 6 m → [x, y, z, úhel silnice, šířka]; pruhy 3 m × 0,5 m po 1 m jako ve 2D.
        # Značky: P4 Dej přednost na vedlejší silnici 3,5 m před uzlem, kde se potká aspoň 3 silnic a některá je
        # důležitější (2D tam kreslí stop čáru), vpravo u kraje; IP6 Přechod u každého přechodu z obou stran.
        # → [x, y, z, natočení (kam značka hledí, rad), druh]
        RANK = {"service": 0, "living_street": 1, "residential": 2, "unclassified": 2, "tertiary": 3, "secondary": 4,
                "primary": 5, "trunk": 6, "motorway": 7}
        jizdni = []
        for r in json.loads(ov.read_text(encoding="utf-8")).get("roads", []):
            if r.get("c") in RANK and len(r.get("w", [])) >= 2:
                jizdni.append((LineString([(p[0] - ox, p[1] - oy) for p in r["w"]]), sirka(r), r["c"]))
        znacky, prechody = [], []
        vnitrek = box(x0 + 2, y0 + 2, x1 - 2, y1 - 2)
        uzly = {}
        for ln, w, c in jizdni:
            for pt in (ln.coords[0], ln.coords[-1]):
                uzly.setdefault((round(pt[0]), round(pt[1])), []).append(RANK[c])
        for ln, w, c in jizdni:
            if ln.length < 10 or RANK[c] == 0:
                continue
            for konec in (0, 1):
                pt = ln.coords[-1] if konec else ln.coords[0]
                rk = uzly.get((round(pt[0]), round(pt[1])), [])
                if len(rk) < 3 or max(rk) <= RANK[c]:
                    continue
                d = ln.length - 3.5 if konec else 3.5
                q = ln.interpolate(d); a_ = ln.interpolate(max(0, d - 1)); b_ = ln.interpolate(min(ln.length, d + 1))
                tx, ty = b_.x - a_.x, b_.y - a_.y; tl = math.hypot(tx, ty) or 1; tx, ty = tx / tl, ty / tl
                if not konec:
                    tx, ty = -tx, -ty                              # směr jízdy ke křižovatce
                rx, ry = ty, -tx                                   # pravá strana
                x, y = q.x + rx * (w / 2 + 0.7), q.y + ry * (w / 2 + 0.7)
                if vnitrek.contains(Point(x, y)):
                    znacky.append([round(x, 2), round(y, 2), round(vyska(x, y), 2), round(math.atan2(-ty, -tx), 3), "p4"])
        data = KOREN / f"data_{src.name}" / "infrastructure.parquet"
        if data.exists() and jizdni:
            import pyarrow.parquet as pq
            sys.path.insert(0, str(KOREN))
            import geo
            strom = shapely.STRtree([ln for ln, _, _ in jizdni])
            cx, cy = s.get("center") or [0, 0]
            for cl, g in zip(*[pq.read_table(data, columns=["class", "geometry"]).column(k).to_pylist() for k in ("class", "geometry")]):
                if cl != "crossing":
                    continue
                pt = shapely.from_wkb(g)
                if pt.geom_type != "Point":
                    continue
                mx, my = geo.to_local(pt.x, pt.y)
                p = Point(mx - cx, my - cy)
                if not vnitrek.contains(p):
                    continue
                i = strom.nearest(p)
                ln, w, _c = jizdni[i]
                if ln.distance(p) > 6:
                    continue
                d = ln.project(p)
                q = ln.interpolate(d); a_ = ln.interpolate(max(0, d - 1)); b_ = ln.interpolate(min(ln.length, d + 1))
                ang = math.atan2(b_.y - a_.y, b_.x - a_.x)
                prechody.append([round(q.x, 2), round(q.y, 2), round(vyska(q.x, q.y), 2), round(ang, 3), w])
                ux, uy = math.cos(ang), math.sin(ang)
                for sm in (1, -1):                                 # značka vpravo pro každý směr, 1 m před přechodem
                    vx, vy = uy * sm, -ux * sm
                    x, y = q.x + vx * (w / 2 + 0.7) - ux * sm * 1.0, q.y + vy * (w / 2 + 0.7) - uy * sm * 1.0
                    if vnitrek.contains(Point(x, y)):
                        znacky.append([round(x, 2), round(y, 2), round(vyska(x, y), 2), round(math.atan2(-uy * sm, -ux * sm), 3), "ip6"])
        out["znacky"] = znacky
        out["prechody"] = prechody

    info = src / "info_src.json"
    if info.exists():
        voda = json.loads(info.read_text(encoding="utf-8")).get("water", {})
        plochy = [Polygon([(q[0], q[1]) for q in p]).buffer(0) for p in voda.get("ponds", []) if len(p) > 3]
        plochy = [p.intersection(ramec) for p in plochy if p.intersects(ramec)]
        voda_sjed = shapely.union_all(plochy) if plochy else None
        bez_mostu = shapely.union_all([pas.buffer(4) for pas, _, _ in mosty]) if mosty else None
        drahy = []
        for st in voda.get("streams", []):
            for k in kusy(LineString([(q[0], q[1]) for q in st])):
                if voda_sjed is not None:
                    k = k.intersection(voda_sjed.buffer(-3))
                if bez_mostu is not None:
                    k = k.difference(bez_mostu)
                drahy += [d for d in ([k] if k.geom_type == "LineString" else getattr(k, "geoms", [])) if d.geom_type == "LineString" and d.length > 40]
        if drahy:
            out["reka"] = [s_vyskou(d, 4) for d in sorted(drahy, key=lambda d: -d.length)[:2]]
        if voda_sjed is not None:
            vnitrek = voda_sjed.buffer(-5).difference(bez_mostu.buffer(6)) if bez_mostu is not None else voda_sjed.buffer(-5)
            rnd = random.Random(7)
            mx0, my0, mx1, my1 = vnitrek.bounds if not vnitrek.is_empty else (0, 0, 0, 0)
            body = []
            for _ in range(4000):
                if len(body) >= 9 or vnitrek.is_empty:
                    break
                x, y = rnd.uniform(mx0, mx1), rnd.uniform(my0, my1)
                if vnitrek.contains(Point(x, y)) and all(math.hypot(x - b[0], y - b[1]) > 35 for b in body):
                    body.append([round(x, 1), round(y, 1), round(teren(x, y), 2)])
            out["ptaci"] = body
    return out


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

    # maska vody pro vlnky (sestav.py, terén): vodní plochy z info_src.json (prep.py, water.ponds = obrysy řek, rybníků,
    # bazénů v souřadnicích čtverce), 0,25 m na pixel. R = voda, G = rozmazaná (blízko břehu < 1), sever nahoře.
    info = src / "info_src.json"
    if info.exists():
        from PIL import ImageDraw, ImageFilter, ImageChops
        VM = 0.25
        W = round((x1 - x0) / VM)
        m = Image.new("L", (W, W), 0)
        d = ImageDraw.Draw(m)
        ponds = json.loads(info.read_text(encoding="utf-8")).get("water", {}).get("ponds", [])
        n = 0
        for p in ponds:
            if any(uvnitr(q[0], q[1], 5) for q in p):
                d.polygon([((q[0] - x0) / VM, (y1 - q[1]) / VM) for q in p], fill=255)
                n += 1
        # zacelit škvíry mezi navazujícími plochami řeky (jinak u nich shader kreslí „břeh“ = bílé čáry přes řeku)
        m = m.filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5))
        g = ImageChops.multiply(m, m.filter(ImageFilter.GaussianBlur(12)))   # ~3 m od břehu klesá k 0,5
        Image.merge("RGB", (m, g, Image.new("L", (W, W), 0))).save(cil / "voda.png", optimize=True)
        s["vyrez"]["voda"] = n
    zivot = zivot_vyrezu(s, src, x0, x1, y0, y1)
    if zivot:
        (cil / "zivot.json").write_text(json.dumps(zivot, separators=(",", ":")), encoding="utf-8")
        s["vyrez"]["zivot"] = 1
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
