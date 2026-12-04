"""Kolik dalších míst (obchody, služby, kanceláře…) by šlo přidat do mapy z OSM a Overture, bez těch, co už v mapě jsou.
Pavel 2026-12-04: „Zkus mi zjistit, kolik míst by se dalo přidat.“ Jen počítá, do mapy nic nezapisuje.
  .venv/bin/python nastroje-pavel/pocet_mist.py [--jistota 0.6] [--vypis skupina]
Výstup: tabulka po skupinách (OSM, Overture, dohromady bez duplicit) a build/pocet_mist.json se seznamem.
"""
import collections, json, math, os, re, sys, unicodedata
sys.path.insert(0, os.getcwd())
import geo
import pyarrow.parquet as pq
from nastroje.overpass import dotaz

JISTOTA = float(sys.argv[sys.argv.index('--jistota') + 1]) if '--jistota' in sys.argv else 0.6
VYPIS = sys.argv[sys.argv.index('--vypis') + 1] if '--vypis' in sys.argv else None
X0, X1, Y0, Y1 = geo.bbox_lonlat(0)

# ---------- skupiny (česky, pro Pavla) ----------
SKUPINY = ['Obchody', 'Služby pro lidi', 'Auto a moto', 'Řemesla a stavby', 'Kanceláře a firmy', 'Peníze a pojištění',
           'Zdraví', 'Sport a volný čas', 'Jídlo a pití', 'Ubytování', 'Vzdělávání a kultura', 'Ostatní']


def skupina_osm(t):
    a, s = t.get('amenity'), t.get('shop')
    if s in ('car', 'car_repair', 'car_parts', 'tyres', 'motorcycle'): return 'Auto a moto'
    if s in ('hairdresser', 'beauty', 'cosmetics', 'massage', 'tattoo', 'laundry', 'dry_cleaning', 'optician'): return 'Služby pro lidi'
    if s: return 'Obchody'
    if t.get('craft'): return 'Řemesla a stavby'
    if t.get('office'): return 'Kanceláře a firmy'
    if t.get('healthcare') or a in ('pharmacy', 'doctors', 'dentist', 'clinic', 'hospital', 'veterinary'): return 'Zdraví'
    if a in ('bank', 'atm', 'bureau_de_change'): return 'Peníze a pojištění'
    if a in ('fuel', 'car_wash', 'car_rental', 'vehicle_inspection'): return 'Auto a moto'
    if a in ('restaurant', 'cafe', 'pub', 'bar', 'fast_food', 'ice_cream', 'biergarten'): return 'Jídlo a pití'
    if t.get('tourism') in ('hotel', 'guest_house', 'hostel', 'motel', 'apartment', 'camp_site'): return 'Ubytování'
    if t.get('leisure') in ('fitness_centre', 'sports_centre', 'swimming_pool', 'bowling_alley') or a in ('cinema', 'theatre', 'nightclub'): return 'Sport a volný čas'
    if a in ('school', 'kindergarten', 'college', 'university', 'library', 'driving_school', 'language_school', 'music_school', 'arts_centre', 'community_centre'): return 'Vzdělávání a kultura'
    if a in ('post_office', 'townhall', 'police', 'courthouse'): return 'Ostatní'
    return None                                            # lavičky, koše, parkoviště… nejsou „místo“


def skupina_ov(k):
    if not k: return None
    for slova_, s in ((('dental', 'diagnostic', 'medicine', 'outpatient', 'senior_living'), 'Zdraví'),
                      (('sport', 'fitness', 'stadium', 'dance', 'casino', 'music_venue'), 'Sport a volný čas'),
                      (('bank', 'credit'), 'Peníze a pojištění'), (('vehicle', 'ev_charging'), 'Auto a moto'),
                      (('brewery', 'winery'), 'Jídlo a pití'), (('animal', 'pet', 'event_or_party', 'rental'), 'Služby pro lidi'),
                      (('office', 'b2b', 'media', 'technical', 'manufacturer', 'wholesaler', 'shipping', 'public_utility'), 'Kanceláře a firmy'),
                      (('worship', 'religious', 'historic', 'gallery', 'learning', 'social', 'community', 'family'), 'Vzdělávání a kultura')):
        if any(w in k for w in slova_): return s
    if k in ('restaurant', 'bar', 'casual_eatery', 'coffee_shop', 'cafe', 'pub', 'fast_food_restaurant', 'bakery', 'pizzeria') or k.endswith('_restaurant'): return 'Jídlo a pití'
    if 'automotive' in k or k in ('gas_station', 'car_dealer', 'car_wash', 'auto_repair'): return 'Auto a moto'
    if k.endswith('_store') or k in ('shopping', 'shopping_center', 'supermarket', 'market', 'pharmacy_store'): return 'Obchody'
    if k in ('personal_or_beauty_service', 'wellness_service', 'beauty_salon', 'hair_salon', 'laundry_service'): return 'Služby pro lidi'
    if k in ('home_service', 'building_or_construction_service', 'contractor', 'printing_service'): return 'Řemesla a stavby'
    if k in ('professional_service', 'real_estate_service', 'travel_service', 'business_service', 'legal_service', 'it_service', 'storage_facility'): return 'Kanceláře a firmy'
    if k in ('financial_service', 'bank', 'atm', 'insurance_agency'): return 'Peníze a pojištění'
    if 'health' in k or 'medical' in k or k in ('doctor', 'dentist', 'pharmacy', 'hospital', 'clinic', 'veterinarian', 'physical_therapy'): return 'Zdraví'
    if k in ('gym', 'sports_club', 'sports_and_recreation_venue', 'swimming_pool', 'cinema', 'theatre', 'night_club', 'park', 'playground'): return 'Sport a volný čas'
    if k in ('hotel', 'lodging', 'guest_house', 'campground', 'accommodation'): return 'Ubytování'
    if 'school' in k or k in ('library', 'museum', 'education', 'kindergarten', 'college_university', 'arts_and_entertainment'): return 'Vzdělávání a kultura'
    return 'Ostatní'


# ---------- porovnání jmen a poloh (stejně jako nastroje/podniky.py) ----------
VYPLN = {'hodonin', 'na', 'u', 'a', 'the', 's', 'r', 'o', 'sro', 'as', 'spol'}


def slova(n):
    n = unicodedata.normalize('NFD', (n or '').lower()); n = ''.join(c for c in n if unicodedata.category(c) != 'Mn')
    return {w for w in re.findall(r'[a-z0-9]+', n) if w not in VYPLN} or set(re.findall(r'[a-z0-9]+', n))


def m(a, b):
    return math.hypot((a['lat'] - b['lat']) * 111320, (a['lon'] - b['lon']) * 111320 * math.cos(math.radians(a['lat'])))


def stejny(a, b):
    d = m(a, b)
    if d < 8: return True
    sa, sb = slova(a['nazev']), slova(b['nazev'])
    return d < 150 and bool(sa & sb) and len(sa & sb) / min(len(sa), len(sb)) >= 0.5


# ---------- co už v mapě je ----------
O = json.load(open('site/overlay.json', encoding='utf-8'))
v_mape = [{'nazev': p.get('nazev') or p.get('name'), 'lat': p['lat'], 'lon': p['lon']}
          for k in ('verejna', 'podniky', 'pamatky', 'places') for p in O.get(k, []) if p.get('lat') is not None]

# ---------- OSM ----------
q = f"""[out:json][timeout:120];(
  nwr[shop][name]({Y0},{X0},{Y1},{X1}); nwr[office][name]({Y0},{X0},{Y1},{X1}); nwr[craft][name]({Y0},{X0},{Y1},{X1});
  nwr[healthcare][name]({Y0},{X0},{Y1},{X1}); nwr[amenity][name]({Y0},{X0},{Y1},{X1}); nwr[tourism][name]({Y0},{X0},{Y1},{X1});
  nwr[leisure~"fitness_centre|sports_centre|swimming_pool|bowling_alley"][name]({Y0},{X0},{Y1},{X1}););out center tags;"""
osm = []
for e in dotaz(q):
    t = e.get('tags', {}); s = skupina_osm(t)
    if not s: continue
    lat, lon = (e['lat'], e['lon']) if 'lat' in e else (e['center']['lat'], e['center']['lon'])
    osm.append({'nazev': t['name'], 'lat': lat, 'lon': lon, 'skupina': s, 'zdroj': 'osm',
                'druh': t.get('shop') or t.get('office') or t.get('craft') or t.get('amenity') or t.get('healthcare') or t.get('tourism') or t.get('leisure')})

# ---------- Overture ----------
ov = []
# podniky, které Pavel ve výběru (navrhy/podniky.html) zamítl nebo odložil k debatě, se nepočítají
ZAMITNUTE = {i for i, v in json.load(open('volby/podniky.json', encoding='utf-8'))['polozky'].items() if v.get('rozhodnuti') != 'pouzit'}
for r in pq.read_table('data/places.parquet').to_pylist():
    if r['id'] in ZAMITNUTE: continue
    if (r.get('confidence') or 0) < JISTOTA or r.get('operating_status') in ('permanently_closed', 'closed'): continue
    nazev = (r.get('names') or {}).get('primary'); s = skupina_ov(r.get('basic_category'))
    if not nazev or not s: continue
    g = r['bbox']
    ov.append({'nazev': nazev, 'lat': (g['ymin'] + g['ymax']) / 2, 'lon': (g['xmin'] + g['xmax']) / 2, 'skupina': s, 'zdroj': 'overture',
               'druh': r.get('basic_category'), 'web': bool(r.get('websites')), 'telefon': bool(r.get('phones'))})

# ---------- bez toho, co v mapě je, a bez duplicit ----------
nove_osm = [p for p in osm if not any(stejny(p, x) for x in v_mape)]
nove_ov = [p for p in ov if not any(stejny(p, x) for x in v_mape)]
spolecne = [p for p in nove_ov if any(stejny(p, x) for x in nove_osm)]
jen_ov = [p for p in nove_ov if p not in spolecne]
vse = nove_osm + jen_ov

c_osm = collections.Counter(p['skupina'] for p in nove_osm)
c_ov = collections.Counter(p['skupina'] for p in nove_ov)
c_vse = collections.Counter(p['skupina'] for p in vse)
print(f'v mapě už je {len(v_mape)} míst · OSM {len(osm)} míst ({len(nove_osm)} nových) · Overture s jistotou ≥ {JISTOTA}: {len(ov)} ({len(nove_ov)} nových, '
      f'z toho {len(spolecne)} i v OSM)')
print(f"\n{'skupina':22} {'OSM':>5} {'Overture':>9} {'dohromady':>10}")
for s in SKUPINY:
    if c_vse[s]: print(f'{s:22} {c_osm[s]:5} {c_ov[s]:9} {c_vse[s]:10}')
print(f"{'CELKEM':22} {len(nove_osm):5} {len(nove_ov):9} {len(vse):10}")
os.makedirs('build', exist_ok=True)
json.dump(sorted(vse, key=lambda p: (p['skupina'], p['nazev'])), open('build/pocet_mist.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
if VYPIS:
    for p in sorted((p for p in vse if p['skupina'] == VYPIS), key=lambda p: p['nazev']): print(f"  {p['zdroj']:8} {p['druh'] or '':28} {p['nazev']}")
