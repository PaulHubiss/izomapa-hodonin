"""Domy s místem z menu „Místa“ (veřejná místa, podniky, příběhy, památky), které ještě nemají vlastní model.
Spárování místa s domem stejně jako prohlížeč od 2026-12-04 (web/js/40-karta.js klicMista: v půdorysu, jinak do 2 m
od zdi; nastroje-pavel/mista_v_budovach.py). Pavel 2026-12-04: „další sadu modelů pro GPT, prioritně ty, co máme v Místech“.
  .venv/bin/python nastroje-pavel/chatgpt-modely/mista_bez_modelu.py      (po overlay.py)
Výpis: oid (8 znaků), výška, půdorys m², adresa, místa v domě; seřazeno podle počtu míst a objemu.
"""
import glob, json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.chdir(ROOT); sys.path.insert(0, ROOT); sys.path.insert(0, os.path.join(ROOT, 'nastroje-pavel'))
sys.argv = sys.argv[:1]
import geo
from shapely.geometry import Polygon
import mista_v_budovach as MV                              # budova(p, 'fb') = párování jako v prohlížeči

MIMO = {'kandidati', 'navic', 'rozhodnuti', 'schvalene', 'seznam', 'vrsky'}
ma = set()
for f in glob.glob('pamatky/*.json'):
    if os.path.basename(f)[:-5] in MIMO: continue
    ma |= {b['oid'][:8] for b in json.load(open(f, encoding='utf-8')).get('budovy') or []}
# výška a půdorys ze scén (stejně jako kandidati_vyber.py)
S = {}
for C in sorted(geo.CHUNKS):
    cx, cy = geo.chunk_center(C)
    for b in json.load(open(f'{geo.chunk_dir(C)}/info_src.json', encoding='utf-8'))['buildings']:
        e = S.setdefault(b['oid'][:8], {'pl': 0.0, 'h': 0.0})
        e['pl'] = max(e['pl'], Polygon([(x + cx, y + cy) for x, y in b['ring']]).buffer(0).area); e['h'] = max(e['h'], b['top'] - b['base'])
dum = {}
for k in ('verejna', 'podniky', 'places', 'pamatky'):
    for p in MV.O.get(k, []):
        if p.get('lat') is None: continue
        b = MV.budova(p, 'fb')
        if not b or not b.get('oid'): continue
        o = b['oid'][:8]
        if o in ma: continue
        d = dum.setdefault(o, {'oid': o, 'adresa': (b.get('addr') or [b['cls']])[0], 'cls': b['cls'], 'mista': []})
        jm = p.get('nazev') or p.get('name')
        if jm not in d['mista']: d['mista'].append(jm)
out = sorted(dum.values(), key=lambda d: (-len(d['mista']), -S.get(d['oid'], {}).get('pl', 0) * S.get(d['oid'], {}).get('h', 0)))
print(f'domů s místem bez modelu: {len(out)}')
for d in out:
    s = S.get(d['oid'], {'pl': 0, 'h': 0})
    print(f"{d['oid']}  {s['h']:5.1f} m  {s['pl']:6.0f} m²  {d['adresa'][:32]:32}  {' · '.join(d['mista'])[:90]}")
json.dump(out, open('build/mista_bez_modelu.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
