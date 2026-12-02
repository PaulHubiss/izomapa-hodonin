"""Hlídač nasazení mezi M5 a M2: nepustí na web starší stav, než jaký tam už je.
    .venv/bin/python nastroje-pavel/hlidac_nasazeni.py        kontrola + zapíše site/nasazeno.json (volá aktualizuj.sh nasad)
    .venv/bin/python nastroje-pavel/hlidac_nasazeni.py stav   jen ukáže, co je na webu

Proč (Pavel 2026-11-21: „hlídej, aby M2 a M5 nedělaly kolize, protože jsou různě aktivní a zapínají se různě“):
2026-11-20 nasadil M2 starý stav přes novější web z M5. automat.sh nasad už porovnává s GitHubem, ruční nasazení ne.
Pravidla (obejití: POVOL_NASAZENI=1):
  1. čistý pracovní strom (nasazený stav = commit, jinak se nedá zjistit, co na webu je),
  2. HEAD není pozadu za origin/main (druhý Mac mezitím něco poslal → nejdřív git pull a přestavět),
  3. HEAD je na GitHubu (jinak druhý Mac o nasazeném stavu neví a příště by ho přepsal) → nejdřív git push,
  4. commit, který je teď na webu (site/nasazeno.json na webu), je předkem HEAD – web není novější než tenhle Mac.
  5. v site/ není nic z 3D mapy (Pavel 2026-12-01: „zatím se nic z 3D mapy nemůže dostat do 2D izomapy, to prosím
     pohlídej“). Hledá soubory se jmény z nastroje-pavel/zive3d/ a značky 3D v textových souborech. Obejití jen
     POVOL_3D=1 (POVOL_NASAZENI ho nepřebije), až Pavel řekne, že 3D smí ven.
    .venv/bin/python nastroje-pavel/hlidac_nasazeni.py 3d [složka]   jen kontrola 3D (výchozí site/)
"""
import json, os, subprocess, sys, socket, urllib.request
from datetime import datetime

URL = 'https://hodonin.paulhubiss.cz/nasazeno.json'


def git(*a):
    return subprocess.run(['git', *a], capture_output=True, text=True)


def mac():
    jm = subprocess.run(['scutil', '--get', 'ComputerName'], capture_output=True, text=True).stdout.strip() or socket.gethostname()
    return 'M5' if 'M5' in jm else 'M2' if 'M2' in jm else jm


def na_webu():
    try:
        # bez vlastní hlavičky vrací Cloudflare výchozímu klientovi Pythonu 403
        rq = urllib.request.Request(f'{URL}?t={datetime.now().timestamp():.0f}', headers={'User-Agent': 'izomapa-hlidac/1.0'})
        with urllib.request.urlopen(rq, timeout=15) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 404: return None              # první nasazení s hlídačem
        raise
    # síť nedostupná → výjimka, nasazení stejně neprojde


ZIVE3D = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'zive3d')
ZNACKY = ('zive3d', 'ZIVE_STAV', 'window.ZIVE', 'PREKAZKY(', 'RIDIC(', 'CHUZE(', 'ZIV_DATA', 'Za volantem')


def tri_d(slozka='site'):
    """Soubory 3D mapy v nasazované složce: jména souborů ze zive3d/ (a zivot.json) a značky v textových souborech."""
    # jen jména typická pro 3D (sestav.py, server.py… má i 2D web), ostatní pozná značka v obsahu
    jmena = {f for f in os.listdir(ZIVE3D) if f.endswith('.js')} | {'zivot.json', 'voda.png'}
    nalez = []
    for koren, slozky, soubory in os.walk(slozka):
        slozky[:] = [s for s in slozky if s != 'tiles']            # dlaždice (~8 500 obrázků) 3D nést nemůžou
        for f in soubory:
            cesta = os.path.join(koren, f)
            if f in jmena or 'zive3d' in cesta: nalez.append(f'{cesta} (soubor 3D)'); continue
            if f.endswith(('.html', '.js', '.css', '.json')) and os.path.getsize(cesta) < 30_000_000:
                text = open(cesta, encoding='utf-8', errors='ignore').read()
                z = next((z for z in ZNACKY if z in text), None)
                if z: nalez.append(f'{cesta} (obsahuje „{z}“)')
    return nalez


if len(sys.argv) > 1 and sys.argv[1] == '3d':
    n = tri_d(sys.argv[2] if len(sys.argv) > 2 else 'site')
    print('\n'.join(['❌ 3D v nasazení:'] + ['   ' + x for x in n]) if n else '✅ bez 3D'); sys.exit(1 if n else 0)

web = na_webu()
if len(sys.argv) > 1 and sys.argv[1] == 'stav':
    print('na webu:', json.dumps(web, ensure_ascii=False) if web else 'bez záznamu (nasazeno před hlídačem)'); sys.exit(0)

chyby = []
if git('status', '--porcelain').stdout.strip(): chyby.append('necommitnuté změny – nejdřív commit')
git('fetch', '-q', 'origin')
head = git('rev-parse', 'HEAD').stdout.strip()
pozadu = git('rev-list', '--count', 'HEAD..origin/main').stdout.strip()
if pozadu not in ('', '0'): chyby.append(f'GitHub má o {pozadu} commitů víc (druhý Mac) – nejdřív git pull a přestavět')
if git('branch', '-r', '--contains', head).stdout.strip() == '': chyby.append('commit není na GitHubu – nejdřív git push')
if web and web.get('commit'):
    c = web['commit']
    if git('cat-file', '-e', c + '^{commit}').returncode:
        chyby.append(f'na webu je commit {c[:8]} z {web.get("mac")} ({web.get("cas")}), který tenhle Mac nezná – nejdřív git pull')
    elif git('merge-base', '--is-ancestor', c, head).returncode:
        chyby.append(f'na webu je novější stav z {web.get("mac")} ({web.get("cas")}, {c[:8]}) – tenhle Mac by ho přepsal')

tri = tri_d()
if tri:
    print('❌ nasazení zastaveno: v site/ je 3D mapa, ta smí ven, až Pavel řekne (PROJEKT.md, rozhodnutí 2026-12-01)')
    [print('   ' + x) for x in tri[:20]]
    if os.environ.get('POVOL_3D') != '1': sys.exit(1)
    print('⚠️ POVOL_3D=1 → 3D povolena')

print('na webu:', f'{web.get("commit", "")[:8]} z {web.get("mac")} ({web.get("cas")})' if web else 'bez záznamu')
if chyby:
    print('❌ nasazení zastaveno:'); [print('   ' + c) for c in chyby]
    if os.environ.get('POVOL_NASAZENI') != '1': sys.exit(1)
    print('⚠️ POVOL_NASAZENI=1 → nasazuji přesto')
z = {'commit': head, 'mac': mac(), 'cas': datetime.now().strftime('%Y-%m-%d %H:%M')}
json.dump(z, open('site/nasazeno.json', 'w'), ensure_ascii=False)
print(f'✅ nasazuji {head[:8]} z {z["mac"]}')
