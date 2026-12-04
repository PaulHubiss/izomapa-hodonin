"""Stromy ve scénách, které nemají korunu na ortofotu a korunou sahají na dům (vylosované „vymyšlené“ stromy).

Proč: prep.py v obytné zóně pustí 30 % náhodných stromů i bez koruny na ortofotu a od budov drží odstup jen ~1,4 m
(maska budov rozšířená o 6 px). Takový strom pak může stát přímo před vchodem (Galerie Dům umění, 2026-12-04).

Spuštění: .venv/bin/python nastroje-pavel/stromy_u_domu.py [--odstup 0] [--vse]
  --odstup M  hlásí strom, když je od zdi blíž než poloměr koruny + M metrů (výchozí 0 = koruna se dotýká zdi)
  --vse       i stromy s korunou na ortofotu; po přestavbě scén zbudou jen stromy zakreslené v OSM a změřené (oblasti.json)
Výstup: přehled po čtvercích a build/stromy_u_domu.csv (lat, lon, čtverec, výška, vzdálenost od zdi, id budovy).
"""
import csv, json, os, sys
import numpy as np, shapely, shapely.ops
from PIL import Image
from shapely.geometry import Point, Polygon

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
sys.path.insert(0, '.')
import geo

odstup = float(sys.argv[sys.argv.index('--odstup') + 1]) if '--odstup' in sys.argv else 0.0
VSE = '--vse' in sys.argv          # i stromy s korunou na ortofotu (pravidlo v prep.py od 2026-12-04 hlídá všechny náhodné, odstup 0,5)

Image.MAX_IMAGE_PIXELS = None
LES = np.asarray(Image.open('build/les_maska.png')) > 0
MX0, MY1, MM = json.load(open('build/les_maska.json'))['x0y1m']


def koruna_na_ortofotu(X, Y, r=1.5):
    """je v okruhu r metrů kolem bodu (světové souřadnice) koruna na ortofotu?"""
    px, py, k = int((X - MX0) / MM), int((MY1 - Y) / MM), max(1, int(r / MM))
    if not (0 <= px < LES.shape[1] and 0 <= py < LES.shape[0]): return True     # mimo masku = nevíme, nehlásit
    return bool(LES[max(0, py - k):py + k + 1, max(0, px - k):px + k + 1].any())


nalezy, videno = [], set()
for c in geo.MESTO['ctverce']:
    c = tuple(c); f = os.path.join(geo.chunk_dir(c), 'scene.json')
    if not os.path.exists(f): print('chybí', f); continue
    S = json.load(open(f)); CX, CY = geo.chunk_center(c)
    B = [Polygon(b['p']) for b in S['buildings'] if len(b['p']) >= 3]
    ids = [b['id'] for b in S['buildings'] if len(b['p']) >= 3]
    tr = shapely.STRtree(B)
    for x, y, z, h, con, kind, *_ in S['trees']:          # 7. pole (od autora 2026-11): prostředí stromu
        if kind == 2: continue                                       # skrytý strom (oblasti.json "skryt")
        if geo.chunk_of(x + CX, y + CY) != c: continue               # strom z pásu souseda počítá jeho čtverec
        X, Y = round(x + CX, 1), round(y + CY, 1)
        if (X, Y) in videno: continue
        videno.add((X, Y))
        r = h * (0.2 if con else 0.33)
        P = Point(x, y); k = tr.nearest(P); d = B[k].distance(P)
        if d >= r + odstup or (not VSE and koruna_na_ortofotu(X, Y)): continue
        lon, lat = geo.to_lonlat(X, Y)
        q = shapely.ops.nearest_points(P, B[k])[1]
        pred = (q.x - x) + (q.y - y) > 0                             # kamera je na jihozápadě: dům na SV od stromu = strom před domem, je vidět
        nalezy.append(dict(lat=round(float(lat), 6), lon=round(float(lon), 6), ctverec=f'{c[0]},{c[1]}', z=z, vyska=h,
                           koruna=round(r, 1), od_zdi=round(d, 1), budova=ids[k], pred_domem=int(pred)))

nalezy.sort(key=lambda n: (-n['pred_domem'], n['od_zdi']))
with open('build/stromy_u_domu.csv', 'w', newline='', encoding='utf-8') as fh:
    w = csv.DictWriter(fh, fieldnames=list(nalezy[0]) if nalezy else ['lat']); w.writeheader(); w.writerows(nalezy)
po = {}
for n in nalezy: po[n['ctverec']] = po.get(n['ctverec'], 0) + 1
print(f'stromů {"(všech)" if VSE else "bez koruny na ortofotu"}, které korunou sahají na dům: {len(nalezy)} (odstup {odstup} m), '
      f'z toho před domem (vidět): {sum(n["pred_domem"] for n in nalezy)}')
for k in sorted(po): print(f'  čtverec {k}: {po[k]}')
print('od zdi (m):', np.histogram([n['od_zdi'] for n in nalezy], bins=[0, 1, 2, 3, 4, 5, 8])[0].tolist(), '→ build/stromy_u_domu.csv')
