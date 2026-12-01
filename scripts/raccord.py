# Masque de raccord, pour une 2e passe comfy_retouche (force ~0.5) sur l'image déjà recollée :
# une bande fine de part et d'autre du bord des produits + les restes de mur clair collés aux produits,
# pour que le produit se fonde dans le nouveau fond (pas de liseré, pas de bout de mur blanc).
# Les contours « fixe » du spec (carte, mèches…) ne sont jamais touchés.
#   python raccord.py <masque.png> <photo d'origine> <spec.json> <raccord.png> [largeur=6]
# Python de ComfyUI : C:\Users\salzamora\Documents\ComfyUI\.venv\Scripts\python.exe -I raccord.py ...
import json, sys
import cv2
import numpy as np

masque, orig, spec, out = sys.argv[1:5]
lw = int(sys.argv[5]) if len(sys.argv) > 5 else 6
m = (cv2.imread(masque, cv2.IMREAD_GRAYSCALE) > 127).astype(np.uint8)
o = cv2.imread(orig)
h, w = m.shape
o = cv2.resize(o, (w, h))
spec = json.load(open(spec, encoding="utf-8"))
k = w / spec.get("echelle", w)
el = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))

bande = cv2.dilate(m, el(lw)) & (1 - cv2.erode(m, el(lw)))
# restes de mur : pixels clairs et peu colorés gardés, à moins de 6 bandes du fond
z = o.astype(int)
clair = ((z.min(axis=2) > 150) & ((z.max(axis=2) - z.min(axis=2)) < 35)).astype(np.uint8)
pres = cv2.dilate(m, el(6 * lw))
reste = clair & pres & (1 - m)
reste = cv2.morphologyEx(reste, cv2.MORPH_OPEN, el(2))
r = (bande | cv2.dilate(reste, el(2))).astype(np.uint8)
fixe = np.zeros((h, w), np.uint8)
for p in spec.get("fixe", []):
    cv2.fillPoly(fixe, [np.array([[round(x * k), round(y * k)] for x, y in p], np.int32)], 1)
r[fixe == 1] = 0
cv2.imwrite(out, cv2.cvtColor(r * 255, cv2.COLOR_GRAY2BGR))
print(round(float(r.mean()), 3))
