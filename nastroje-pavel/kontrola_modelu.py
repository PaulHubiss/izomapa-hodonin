"""Kontrola, že schválené vlastní modely (pamatky/schvalene.json) ve scénách opravdu sedí na svých budovách.

Render (render.html, blok „vlastní modely památek“) páruje model s budovou podle půdorysu: vnitřní bod budovy scény
leží v některém z prstenců `budovy[].ring` v pamatky/<slug>.json. Když se po přestavbě (posun mřížky, nová data Overture,
skryté budovy) půdorysy rozejdou, model se tiše nevykreslí nebo schová cizí dům. Tahle kontrola to najde.

Spuštění (po prep.py, scény v build/): .venv/bin/python nastroje-pavel/kontrola_modelu.py
Hlásí: chybějící .js/.json · model bez budovy ve scéně (nevykreslí se) · budovu, kterou chytají dva modely ·
budovu z `oids` modelu, kterou model nechytil · ID budovy z `oids`, které už v datech není.
"""
import json, os, sys
import numpy as np, shapely
from shapely.geometry import Point, Polygon

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
sys.path.insert(0, '.')
import geo

SCH = json.load(open('pamatky/schvalene.json'))
SKRYT = set((json.load(open('assets/upresneni.json')) if os.path.exists('assets/upresneni.json') else {}).get('skryt_budovy', []))
chyby = {k: [] for k in ('soubor', 'bez_budovy', 'dva_modely', 'nechyceno', 'neni_v_datech')}
M = {}
for s in SCH:
    if not (os.path.exists(f'pamatky/{s}.json') and os.path.exists(f'pamatky/{s}.js')): chyby['soubor'].append(s); continue
    d = json.load(open(f'pamatky/{s}.json'))
    M[s] = dict(d=d, rings=[Polygon(q['ring']) for q in d.get('budovy') or [] if len(q['ring']) >= 3])

# všechny budovy všech scén (svět = místní + střed čtverce), jen z vlastního čtverce (bez pásu souseda)
B = {}
for c in geo.MESTO['ctverce']:
    c = tuple(c); f = os.path.join(geo.chunk_dir(c), 'scene.json')
    S = json.load(open(f)); CX, CY = geo.chunk_center(c)
    for b in S['buildings']:
        if not b.get('p') or len(b['p']) < 3: continue
        P = Polygon([(x + CX, y + CY) for x, y in b['p']])
        if not P.is_valid: P = P.buffer(0)
        q = P.representative_point()
        if geo.chunk_of(q.x, q.y) != c: continue
        B[(c, b['id'])] = (P, q)
klic = list(B); tr = shapely.STRtree([B[k][1] for k in klic])
# ID budov v datech mapy (Overture, scéna je neukládá) + ručně doplněné (custom_bld, dopln_budovy.py)
import glob, pyarrow.parquet as pq
ids_dat = set()
for f in glob.glob('data*/building.parquet'): ids_dat |= set(pq.read_table(f, columns=['id']).column('id').to_pylist())
_up = json.load(open('assets/upresneni.json')) if os.path.exists('assets/upresneni.json') else {}
ids_dat |= {str(x.get('id')) for x in _up.get('custom_bld', [])}

chyceno = {}
for s, m in M.items():
    if not m['rings']: continue                                     # samostatná stavba (sloup, socha) bez budovy
    n = 0
    for R, q in zip(m['rings'], [q for q in m['d'].get('budovy') or [] if len(q['ring']) >= 3]):
        hit = list(tr.query(R, predicate='contains'))
        for i in hit: chyceno.setdefault(klic[i], []).append(s)
        n += len(hit); o = str(q.get('oid', ''))
        if not hit: chyby['nechyceno'].append(f'{s}: {o[:8]}')          # dům modelu ve scéně chybí nebo se posunul
        uuid = len(o) >= 8 and all(ch in '0123456789abcdef-' for ch in o)   # Mariánský sloup má místo ID text
        if uuid and o not in SKRYT and not any(i.startswith(o) for i in ids_dat): chyby['neni_v_datech'].append(f'{s}: {o[:8]}')
    if not n: chyby['bez_budovy'].append(s)
for k, v in chyceno.items():
    if len(set(v)) > 1: chyby['dva_modely'].append(f'{k[0]}:{k[1]} ({", ".join(sorted(set(v)))})')

POPIS = {'soubor': 'chybí pamatky/<slug>.js nebo .json', 'bez_budovy': 'model nechytil žádnou budovu ve scéně (nevykreslí se)',
         'dva_modely': 'budovu chytají dva modely', 'nechyceno': 'dům modelu nechytil žádnou budovu scény (chybí nebo se posunul)',
         'neni_v_datech': 'ID budovy z modelu už v datech mapy není'}
print(f'schválených modelů {len(SCH)}, budov ve scénách {len(B)}, budov s modelem {len(chyceno)}')
for k, v in chyby.items():
    print(f'{"✅" if not v else "❌"} {POPIS[k]}: {len(v)}')
    for x in sorted(set(v))[:40]: print('    ', x)
sys.exit(1 if any(chyby.values()) else 0)
