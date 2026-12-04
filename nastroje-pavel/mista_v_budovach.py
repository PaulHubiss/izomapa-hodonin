"""Která místa (veřejná, podniky, příběhy, památky) prohlížeč přiřadí k budově: podle obrysu na obrazovce (hull, do 2026-12-04)
a podle půdorysu na zemi s tolerancí (fb, od 2026-12-04, web/js/40-karta.js vBudove_). Vypíše rozdíly.
Spouštět z kořene repa po overlay.py:  .venv/bin/python nastroje-pavel/mista_v_budovach.py [tolerance_px=10]
"""
import glob, json, math, sys
from shapely.geometry import Point, Polygon

TOL = float(sys.argv[1]) if len(sys.argv) > 1 else 10.0
O = json.load(open('site/overlay.json', encoding='utf-8'))
B = [b for f in glob.glob('site/overlay/*.json') for b in json.load(open(f, encoding='utf-8'))['buildings']]


def geoM(b, p):
    return math.hypot(b['lat'] - p['lat'], (b['lon'] - p['lon']) * math.cos(math.radians(p['lat']))) * 111320


def adr(s):
    return (s or '').split('/')[0].strip().lower()


def budova(p, podle):
    """hull: jak to bylo (obrys, nejbližší střed do 35 m); fb: jako klicMista v 40-karta.js
    (stejná adresa do 5 m od zdi, pak v půdorysu, pak do 2 m od zdi)"""
    pt, best, bd = Point(p['xy']), None, float('inf')
    for b in B:
        d = geoM(b, p)
        if d >= 35: continue
        a = podle == 'fb' and bool(adr(p.get('adresa'))) and any(adr(x) == adr(p.get('adresa')) for x in b.get('addr') or [])
        if podle == 'hull': v = 0 if Polygon(b['hull']).contains(pt) else None
        elif any(Polygon(r).contains(pt) for r in b['fb']): v = 0
        else: v = 1 if any(Polygon(r).exterior.distance(pt) < (25 if a else TOL) for r in b['fb']) else None
        if v is not None and a: v = -1
        if v is not None and v * 1000 + d < bd: best, bd = b, v * 1000 + d
    return best


def jm_b(b):
    return (b.get('addr') or [b['cls']])[0]


def od_zdi(p, b):                                          # m od půdorysu (0 = uvnitř), 1 px = 0,2 m
    pt = Point(p['xy'])
    return round(min(0 if Polygon(r).contains(pt) else Polygon(r).exterior.distance(pt) for r in b['fb']) * 0.2, 1)


def main():
    ztracene, nove, jine = [], [], []
    for k in ('verejna', 'podniky', 'places', 'pamatky'):
        for p in O.get(k, []):
            if p.get('lat') is None: continue
            a, c = budova(p, 'hull'), budova(p, 'fb')
            jm = p.get('nazev') or p.get('name')
            if a and not c: ztracene.append((k, jm, jm_b(a), f'{od_zdi(p, a)} m od zdi'))
            elif c and not a: nove.append((k, jm, jm_b(c), f'{od_zdi(p, c)} m od zdi'))
            elif a and c and a['id'] != c['id']: jine.append((k, jm, f'dřív {jm_b(a)} ({od_zdi(p, a)} m)', f'teď {jm_b(c)} ({od_zdi(p, c)} m)'))
    print(f'tolerance {TOL:g} px ({TOL * 0.2:g} m)')
    for nadpis, s in (('odpojeno od budovy (v obrysu na obrazovce, ne v půdorysu)', ztracene),
                      ('nově přiřazeno (bod těsně u zdi, dřív pod obrysem)', nove), ('jiná budova', jine)):
        print(f'{nadpis}: {len(s)}')
        for r in s: print('  ', *r, sep=' | ')


if __name__ == '__main__':                                 # import (chatgpt-modely/mista_bez_modelu.py) bez výpisu
    main()
