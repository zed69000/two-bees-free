# Découpe un produit d'une photo (contour tracé à la main, affiné par GrabCut) en PNG transparent, recadré.
#   python decouper.py <photo> <sortie.png> <spec.json>
# spec.json : {"echelle": 600, "garder": [[[x,y],...]], "fixe": [...] (facultatif, gardé tel quel)}
# Le bord est adouci sur ~1,5 px (pas d'escalier, pas de liseré du fond d'origine : on mord 1 px dans le produit).
# Python de ComfyUI : C:\Users\salzamora\Documents\ComfyUI\.venv\Scripts\python.exe -I decouper.py ...
import json, sys
import cv2
import numpy as np

src, out, spec = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3], encoding="utf-8"))
img = cv2.imread(src)
h, w = img.shape[:2]
k = w / spec.get("echelle", w)
poly = lambda pts: np.array([[round(x * k), round(y * k)] for x, y in pts], np.int32)
el = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
garder = np.zeros((h, w), np.uint8)
for p in spec["garder"]:
    cv2.fillPoly(garder, [poly(p)], 1)
r = max(3, round(w / 150))
gc = np.full((h, w), cv2.GC_BGD, np.uint8)
gc[cv2.dilate(garder, el(r)) == 1] = cv2.GC_PR_BGD
gc[garder == 1] = cv2.GC_PR_FGD
gc[cv2.erode(garder, el(3 * r)) == 1] = cv2.GC_FGD
bg, fg = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
cv2.grabCut(img, gc, None, bg, fg, 6, cv2.GC_INIT_WITH_MASK)
m = ((gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD)).astype(np.uint8)
for p in spec.get("fixe", []):
    cv2.fillPoly(m, [poly(p)], 1)
# une seule pièce (la plus grande), trous bouchés, bord lissé
n, lab, st, _ = cv2.connectedComponentsWithStats(m)
m = (lab == 1 + int(np.argmax(st[1:, 4]))).astype(np.uint8)
inv = 1 - m
n, lab = cv2.connectedComponents(inv)
bord = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
m = (~np.isin(lab, list(bord))).astype(np.uint8) | m
m = cv2.morphologyEx(m, cv2.MORPH_OPEN, el(2))
m = cv2.erode(m, el(1))
a = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 1.2)
ys, xs = np.where(m > 0)
y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
rgba = np.dstack([img, (a * 255).astype(np.uint8)])[y0:y1, x0:x1]
cv2.imwrite(out, rgba)
print(out, x1 - x0, y1 - y0)
