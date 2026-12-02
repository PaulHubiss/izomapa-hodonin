"""Server pro živou 3D zkoušku (nastroje-pavel/zive3d). Pouští JEN soubory, které stránka potřebuje
(scéna čtverce, three.js, modely památek), nic jiného z projektu (žádné .dev.vars, data, git).

  .venv/bin/python nastroje-pavel/zive3d/server.py            jen tenhle Mac: http://127.0.0.1:8793/
  .venv/bin/python nastroje-pavel/zive3d/server.py --lan      i pro iPhone ve stejné Wi-Fi (adresu vypíše)
"""
import http.server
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
