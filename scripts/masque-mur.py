# Masque d'un fond uni (mur clair) pour comfy_retouche : BLANC = fond à redessiner, NOIR = produits gardés.
#   python masque-mur.py <photo> <masque.png> [seuil_clair=150] [ecart_couleur=38] [bord=7]
# Le fond = pixels clairs et peu colorés reliés au bord du haut de la photo ; il mord de quelques pixels sur
# le bord des produits (pas de halo) ; les petits trous fermés (reflets dans un produit) restent gardés.
# Python de ComfyUI (Pillow) : C:\Users\salzamora\Documents\ComfyUI\.venv\Scripts\python.exe -I masque-mur.py ...
import sys
from collections import deque
from PIL import Image, ImageFilter

src, out = sys.argv[1], sys.argv[2]
clair = int(sys.argv[3]) if len(sys.argv) > 3 else 150
ecart = int(sys.argv[4]) if len(sys.argv) > 4 else 38
bord = int(sys.argv[5]) if len(sys.argv) > 5 else 7

im = Image.open(src).convert("RGB")
w, h = im.size
px = im.load()
fond = bytearray(w * h)
for y in range(h):
    for x in range(w):
        r, g, b = px[x, y]
        if min(r, g, b) > clair and max(r, g, b) - min(r, g, b) < ecart:
            fond[y * w + x] = 1
# garder seulement ce qui touche le haut de la photo (le mur), pas les reflets clairs des produits
garde = bytearray(w * h)
q = deque((x, 0) for x in range(w) if fond[x])
for x, _ in q: garde[x] = 1
while q:
    x, y = q.popleft()
    for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
        if 0 <= nx < w and 0 <= ny < h and fond[ny * w + nx] and not garde[ny * w + nx]:
            garde[ny * w + nx] = 1
            q.append((nx, ny))
m = Image.frombytes("L", (w, h), bytes(255 if v else 0 for v in garde))
m = m.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))  # enlève les points isolés
if bord > 1: m = m.filter(ImageFilter.MaxFilter(bord))                    # mord sur le bord des produits
m.convert("RGB").save(out)
print(round(sum(garde) / (w * h), 2))
