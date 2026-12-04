"""Podklady pro výběr navrhy/stromy.html: u každého stromu z build/stromy_u_domu.csv výřez našeho renderu (léto)
se značkou stromu a výřez ortofota (bbox; obrázek si stránka stáhne sama z WMS ČÚZK).

Spuštění (po nastroje-pavel/stromy_u_domu.py): .venv/bin/python nastroje-pavel/stromy_u_domu_vyrezy.py
Výstup: navrhy/obrazky/stromy/S<n>.jpg (přegeneruje se, v .gitignore) a navrhy/stromy-kandidati.json.
"""
import csv, json, math, os, sys
from PIL import Image, ImageDraw

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
sys.path.insert(0, '.')
import geo

S, VEN = 360, 260                      # výřez renderu (px po 0,1 m) a velikost na stránce
POL = 15.0                             # ortofoto: půl strany výřezu v metrech (30 × 30 m)
os.makedirs('navrhy/obrazky/stromy', exist_ok=True)
INFO = {}
K = []
for n, r in enumerate(csv.DictReader(open('build/stromy_u_domu.csv', encoding='utf-8'))):
    lat, lon = float(r['lat']), float(r['lon'])
    c = tuple(int(v) for v in r['ctverec'].split(','))
    d = os.path.join(geo.chunk_dir(c), 'tiles_summer')
    if d not in INFO: INFO[d] = json.load(open(os.path.join(d, 'info.json')))
    info, CX, CY = INFO[d], *geo.chunk_center(c)
    X, Y = geo.to_local(lon, lat)
    px, py, _ = geo.Image2D(info).px(X, Y, float(r['z']))     # info.json má souřadnice celé mapy; z = terén pod stromem ze scény
    px, py, T = float(px), float(py), info['tile']
    x0, y0 = int(px - S / 2), int(py - S * 0.62)
    img = Image.new('RGB', (S, S), (27, 31, 46))
    for tx in range(x0 // T, (x0 + S) // T + 1):
        for ty in range(y0 // T, (y0 + S) // T + 1):
            f = os.path.join(d, f'{tx}_{ty}.png')
            if os.path.exists(f):
                t = Image.open(f).convert('RGBA'); img.paste(t, (tx * T - x0, ty * T - y0), t)
    g = ImageDraw.Draw(img); bx, by = px - x0, py - y0            # pata kmene
    g.line([(bx - 9, by), (bx + 9, by)], fill=(255, 59, 48), width=3); g.line([(bx, by - 9), (bx, by + 9)], fill=(255, 59, 48), width=3)
    klic = f'S{n + 1}'
    img.resize((VEN, VEN), Image.LANCZOS).save(f'navrhy/obrazky/stromy/{klic}.jpg', quality=84)
    dla, dlo = POL / geo.KY, POL / geo.KX
    K.append(dict(id=klic, lat=lat, lon=lon, ctverec=r['ctverec'], vyska=float(r['vyska']), koruna=float(r['koruna']),
                  od_zdi=float(r['od_zdi']), pred_domem=int(r['pred_domem']), bbox=[round(lat - dla, 7), round(lon - dlo, 7), round(lat + dla, 7), round(lon + dlo, 7)]))
json.dump(K, open('navrhy/stromy-kandidati.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print(len(K), 'výřezů → navrhy/obrazky/stromy/, navrhy/stromy-kandidati.json')
