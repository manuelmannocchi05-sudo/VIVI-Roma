#!/usr/bin/env python3
"""VIVI Roma — foto da Unsplash (licenza Unsplash: uso commerciale ammesso, attribuzione facoltativa ma sempre mostrata).
Elenco in unsplash.json. Sostituisce le voci corrispondenti in js/data/photos.js e i file in img/places. Uso: python3 tools/photos/unsplash.py"""
import io, json, os, re, urllib.request
from PIL import Image
D = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(D))
P = os.path.join(ROOT, "js", "data", "photos.js")
WIDTHS, RMAX, RMIN = [480, 800, 1280], 1.6, 0.8

def run():
    src = open(P, encoding="utf-8").read(); i = src.index("export const PHOTOS=") + 20
    head, data = src[:i], json.loads(src[i:].rstrip().rstrip(";"))
    for e in json.load(open(os.path.join(D, "unsplash.json"), encoding="utf-8")):
        k = e["key"]; name = k + "-u" + e["id"][-5:]      # nome nuovo a ogni cambio: chi ha già la vecchia foto salvata riceve la nuova
        im = Image.open(io.BytesIO(urllib.request.urlopen(f"https://images.unsplash.com/photo-{e['id']}?w=1920&q=85&fm=jpg", timeout=60).read())).convert("RGB")
        r = im.width / im.height; fx, fy = e.get("focus", [.5, .5])
        if r > RMAX:
            nw = int(im.height * RMAX); x = min(max(int(fx * im.width - nw / 2), 0), im.width - nw); im = im.crop((x, 0, x + nw, im.height))
        elif r < RMIN:
            nh = int(im.width / RMIN); y = min(max(int(fy * im.height - nh / 2), 0), im.height - nh); im = im.crop((0, y, im.width, y + nh))
        for f in os.listdir(os.path.join(ROOT, "img", "places")):
            if re.fullmatch(re.escape(k) + r"(-u\w+)?-\d+\.webp", f): os.remove(os.path.join(ROOT, "img", "places", f))
        for w in WIDTHS:
            q = 80 if w <= 480 else 76 if w <= 800 else 70; limit = (90 if w <= 480 else 250 if w <= 800 else 410) * 1024
            im2 = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
            while True:
                b = io.BytesIO(); im2.save(b, "WEBP", quality=q, method=6)
                if b.tell() <= limit or q < 40: break
                q -= 6
            open(os.path.join(ROOT, "img", "places", f"{name}-{w}.webp"), "wb").write(b.getvalue())
        data[k] = {"author": e["author"], "base": f"img/places/{name}", "color": "#%02x%02x%02x" % im.resize((1, 1), Image.BOX).getpixel((0, 0)),
                   "file": "photo-" + e["id"], "kind": "place", "license": "Unsplash License", "licenseUrl": "https://unsplash.com/license",
                   "ratio": round(im.width / im.height, 4), "source": "https://unsplash.com/photos/" + e["page"], "w": WIDTHS}
        if "portrait" in e:      # ritaglio verticale 2:3 per copertine a tutto schermo sul telefono
            big = Image.open(io.BytesIO(urllib.request.urlopen(f"https://images.unsplash.com/photo-{e['id']}?w=2700&q=88&fm=jpg", timeout=90).read())).convert("RGB")
            nw = int(big.height * 2 / 3); x = min(max(int(e["portrait"] * big.width - nw / 2), 0), big.width - nw); big = big.crop((x, 0, x + nw, big.height))
            pw = [w for w in (720, 1080) if w <= big.width * 1.05]
            for w in pw:
                q = 74 if w == 720 else 66; im2 = big.resize((w, round(w * 1.5)), Image.LANCZOS)
                while True:
                    b = io.BytesIO(); im2.save(b, "WEBP", quality=q, method=6)
                    if b.tell() <= (190 if w == 720 else 300) * 1024 or q < 36: break
                    q -= 5
                open(os.path.join(ROOT, "img", "places", f"{name}p-{w}.webp"), "wb").write(b.getvalue())
            data[k]["p"] = {"base": f"img/places/{name}p", "w": pw, "ratio": 0.6667}
        print("ok", k, round(r, 2))
    open(P, "w", encoding="utf-8").write(head.replace("Fotografie da Wikimedia Commons, con licenza verificata", "Fotografie da Wikimedia Commons (e, dove indicato, Unsplash: tools/photos/unsplash.py), con licenza verificata")
                                         + json.dumps(data, ensure_ascii=False, indent=0, sort_keys=True) + ";\n")

if __name__ == "__main__": run()
