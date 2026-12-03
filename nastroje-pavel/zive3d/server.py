"""Server pro živou 3D zkoušku (nastroje-pavel/zive3d). Pouští JEN soubory, které stránka potřebuje
(scéna čtverce, three.js, modely památek), nic jiného z projektu (žádné .dev.vars, data, git).

  .venv/bin/python nastroje-pavel/zive3d/server.py            jen tenhle Mac: http://127.0.0.1:8793/
  .venv/bin/python nastroje-pavel/zive3d/server.py --lan      i pro iPhone ve stejné Wi-Fi (adresu vypíše)
"""
import http.server
import json
import pathlib
import re
import socket
import sys

KOREN = pathlib.Path(__file__).resolve().parents[2]
PORT = 8793
POVOLENE = [
    r"/build/(c-?\d+_-?\d+/)?scene\.json",
    r"/build/(c-?\d+_-?\d+/)?(ground_[a-z]+|lightmap)\.png",   # povrch terénu podle období a světla
    r"/build/zive3d/vyrez/[a-z0-9-]+/(scene\.json|pamatky\.json|ground_[a-z]+\.png|lightmap\.png|voda\.png|zivot\.json)",   # balíčky výřezu (vyrez.py)
    r"/site/favicon\.svg",                                             # logo v liště menu (menu.js)
    r"/node_modules/three/build/three\.module\.js",
    r"/node_modules/three/build/three\.core\.js",
    r"/node_modules/three/examples/jsm/[A-Za-z0-9_/]+\.js",
    r"/assets/custom_models\.js",
    r"/pamatky/[a-z0-9_-]+\.(js|json)",
]
# Stránka se podává z kořene (/zive3d.html), ne z build/zive3d/: Safari u import() ignoruje <base> a modely
# památek (./pamatky/…) by hledal v build/zive3d/pamatky/ → 404 a kreslil obecné budovy (2026-12-01).
STRANKA = "/zive3d.html"
VYCHOZI = STRANKA + "?dir=build/zive3d/vyrez/namesti"   # balíček u radnice (vyrez.py namesti 325 675); celý čtverec: ?dir=build/c0_-1&fx=325&fy=675
# vlastní předvolby vzhledu (Pavel 2026-12-02: do souboru v projektu, v gitu → na M5 i M2)
PREDVOLBY = KOREN / "volby" / "predvolby3d.json"


def over_predvolby(seznam):
    """Jen seznam předvoleb: název (text do 40 znaků), hodnoty čísla nebo krátké texty, jemne = čísla. Vrátí chybu, nebo None."""
    if not isinstance(seznam, list) or len(seznam) > 200:
        return "čekám seznam předvoleb (nejvýš 200)"
    for p in seznam:
        if not isinstance(p, dict) or not isinstance(p.get("nazev"), str) or not 0 < len(p["nazev"]) <= 40:
            return "každá předvolba potřebuje název do 40 znaků"
        for k, v in p.items():
            if not re.fullmatch(r"[a-zA-Z]{1,20}", k):
                return f"neplatný klíč {k!r}"
            if k == "jemne":
                if not isinstance(v, dict) or not all(re.fullmatch(r"[a-zA-Z]{1,20}", a) and isinstance(b, (int, float)) for a, b in v.items()):
                    return "jemne musí být čísla"
            elif not (isinstance(v, (int, float)) or (isinstance(v, str) and len(v) <= 40)):
                return f"neplatná hodnota u {k!r}"
    return None


class Obsluha(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(KOREN), **k)

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self):
        cesta = self.path.split("?")[0]
        if cesta == "/":
            self.send_response(302)
            self.send_header("Location", VYCHOZI)
            self.end_headers()
            return
        if cesta == "/predvolby3d":
            data = PREDVOLBY.read_bytes() if PREDVOLBY.exists() else b"[]"
            return self.odpoved(200, data, "application/json")
        if cesta == STRANKA:
            self.path = "/build/zive3d/index.html"
            return super().do_GET()
        m = re.fullmatch(r"/zive3d-povrch/(build(?:~c-?\d+_-?\d+)?)/(ground_[a-z]+)_(\d{3,4})\.png", cesta)
        if m:
            return self.povrch(m.group(1).replace("~", "/"), m.group(2), int(m.group(3)))
        if ".." in cesta or not any(re.fullmatch(p, cesta) for p in POVOLENE):
            self.send_error(404)
            return
        super().do_GET()

    def do_POST(self):
        """Vlastní předvolby vzhledu z menu (menu.js, Uložit jako… / Přepsat / Smazat) → volby/predvolby3d.json.
        Zapisovat smí jen tenhle Mac (s --lan by jinak mohl kdokoli ve Wi-Fi)."""
        if self.path.split("?")[0] != "/predvolby3d":
            return self.send_error(404)
        if self.client_address[0] not in ("127.0.0.1", "::1"):
            return self.odpoved(403, "Ukládat jde jen na Macu, kde běží server.".encode(), "text/plain; charset=utf-8")
        delka = int(self.headers.get("Content-Length") or 0)
        if not 0 < delka <= 200_000:
            return self.odpoved(413, "Příliš velké.".encode(), "text/plain; charset=utf-8")
        try:
            seznam = json.loads(self.rfile.read(delka))
            chyba = over_predvolby(seznam)
        except ValueError as e:
            chyba = f"neplatný JSON ({e})"
        if chyba:
            return self.odpoved(400, chyba.encode(), "text/plain; charset=utf-8")
        PREDVOLBY.parent.mkdir(parents=True, exist_ok=True)
        docasny = PREDVOLBY.with_suffix(".tmp")
        docasny.write_text(json.dumps(seznam, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        docasny.replace(PREDVOLBY)
        self.odpoved(200, b'{"ok":true}', "application/json")

    def odpoved(self, kod, data, typ):
        self.send_response(kod)
        self.send_header("Content-Type", typ)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def povrch(self, slozka, jmeno, n):
        """Zmenšenina povrchu terénu pro slabší zařízení (původní 8000 × 8000 px), uložená do build/zive3d/povrch/."""
        zdroj = KOREN / slozka / f"{jmeno}.png"
        cil = KOREN / "build" / "zive3d" / "povrch" / slozka.replace("/", "~") / f"{jmeno}_{n}.png"
        if not zdroj.exists() or n > 8192:
            return self.send_error(404)
        if not cil.exists() or cil.stat().st_mtime < zdroj.stat().st_mtime:
            from PIL import Image
            Image.MAX_IMAGE_PIXELS = None
            cil.parent.mkdir(parents=True, exist_ok=True)
            Image.open(zdroj).convert("RGB").resize((n, n), Image.BOX).save(cil)
        data = cil.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "image/png")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def guess_type(self, path):
        return "text/javascript" if str(path).endswith(".js") else super().guess_type(path)

    def log_message(self, *a):
        pass


def main():
    lan = "--lan" in sys.argv
    adresa = "0.0.0.0" if lan else "127.0.0.1"
    srv = http.server.ThreadingHTTPServer((adresa, PORT), Obsluha)
    print(f"✅ http://127.0.0.1:{PORT}/", flush=True)
    if lan:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            s.connect(("10.255.255.255", 1))
            print(f"📱 iPhone (stejná Wi-Fi): http://{s.getsockname()[0]}:{PORT}/")
        except OSError:
            pass
        finally:
            s.close()
    srv.serve_forever()


if __name__ == "__main__":
    main()
