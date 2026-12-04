#!/bin/sh
# Podklady pro všechny stavby výběru (po vyber.py --zapis a popis_hromadne.py): ortofoto, laser, podklad.md (2026-12-04, 17. výběr)
#   sh nastroje-pavel/chatgpt-modely/podklady_vyberu.sh nastroje-pavel/chatgpt-modely/vybery/17.json
set -e
cd "$(dirname "$0")/../.."
SLUGY=$(.venv/bin/python -c 'import json, sys
V = json.load(open(sys.argv[1], encoding="utf-8"))
S = {k["nazev"]: k["slug"] for k in json.load(open("pamatky/kandidati.json", encoding="utf-8"))}
print(" ".join(S[n] for d in V["davky"].values() for n in d))' "$1")
.venv/bin/python pamatky/podklady_orto.py $SLUGY
.venv/bin/python pamatky/podklady_laser.py $SLUGY
.venv/bin/python pamatky/podklady_md.py $SLUGY
echo "✅ podklady hotové"
