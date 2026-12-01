"""Nuova identità «blu petrolio»: ricolora le icone dell'app e gli accenti del riquadro «La tua Roma, su misura».

- Icone (img/icons/*.png): rosso #C8102E → blu petrolio #005064, il bianco resta bianco (bordi sfumati inclusi).
- Ritaglio «su misura» (img/home/su-misura-*.webp/avif): solo i rossi saturi (segnaposto, percorso tratteggiato, alone)
  passano al blu petrolio; il Colosseo (toni oro e arancio) non cambia.

Uso: python3 tools/brand/petrolio.py   (dalla cartella del progetto; serve Pillow con supporto AVIF)
"""
import colorsys, glob
from PIL import Image

PETROL = (0x00, 0x50, 0x64)
PETROL_HUE = colorsys.rgb_to_hsv(*[c / 255 for c in PETROL])[0]

def icon(path):
    im = Image.open(path).convert("RGBA")
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            t = max(0.0, min(1.0, (g - 16) / (255 - 16)))   # 0 = rosso pieno, 1 = bianco
            px[x, y] = tuple(round(PETROL[i] * (1 - t) + 255 * t) for i in range(3)) + (a,)
    im.save(path, optimize=True)

def accents(src):
    im = Image.open(src).convert("RGBA")
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            if not a:
                continue
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if s > 0.12 and (h > 0.9 or h < 0.02):
                # stessa luminosità relativa, tinta e saturazione del petrolio
                nr, ng, nb = colorsys.hsv_to_rgb(PETROL_HUE, min(1, s * 1.05), v * 0.5)
                px[x, y] = (round(nr * 255), round(ng * 255), round(nb * 255), a)
    return im

if __name__ == "__main__":
    for p in glob.glob("img/icons/*.png"):
        icon(p)
    for w in (600, 1200):
        im = accents(f"img/home/su-misura-{w}.webp")
        im.save(f"img/home/su-misura-{w}.webp", quality=86, method=6)
        im.save(f"img/home/su-misura-{w}.avif", quality=62)
