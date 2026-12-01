# Masque pour comfy_retouche à partir de contours tracés à la main, affinés par GrabCut (OpenCV).
#   python masque-objets.py <photo> <masque.png> <spec.json>
# spec.json : {"echelle": 800,                       largeur de l'image sur laquelle on a relevé les points
#              "garder": [[[x,y],...], ...],          contours des produits à garder (larges, un peu de fond autour)
#              "zone": [[x,y],...] (facultatif)       zone à redessiner (ex. le mur au-dessus de la table) ; sinon toute la photo
#              "bande": 3                            (facultatif) épaisseur du bord incertain, en multiples de largeur/120
#              "fixe": [[[x,y],...], ...]             (facultatif) contours gardés tels quels, sans GrabCut (ex. une carte blanche sur un mur blanc)
#              "effacer": [[[x,y],...], ...]}         (facultatif) zones à redessiner même dans un produit (ex. un texte)
# Sortie : BLANC = à redessiner (zone moins les produits), NOIR = gardé. L'intérieur des contours est toujours gardé
# (les sachets transparents laissent voir le mur : on ne redessine pas à travers).
# Python de ComfyUI : C:\Users\salzamora\Documents\ComfyUI\.venv\Scripts\python.exe -I masque-objets.py ...
import json, sys
import cv2
import numpy as np

src, out, spec = sys.argv[1], sys.argv[2], json.load(open(sys.argv[3], encoding="utf-8"))
img = cv2.imread(src)
h, w = img.shape[:2]
k = w / spec.get("echelle", w)
poly = lambda pts: np.array([[round(x * k), round(y * k)] for x, y in pts], np.int32)

garder = np.zeros((h, w), np.uint8)
for p in spec["garder"]:
    cv2.fillPoly(garder, [poly(p)], 1)
r = max(3, round(w / 120))                                  # bande d'incertitude autour des contours
ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
interieur = cv2.erode(garder, ker)
autour = cv2.dilate(garder, ker)

# coeur du contour = produit sûr ; bord du contour (des deux côtés) = plutôt du fond, GrabCut tranche à la couleur
coeur = cv2.erode(garder, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * spec.get("bande", 3) * r + 1,) * 2))
gc = np.full((h, w), cv2.GC_BGD, np.uint8)
gc[autour == 1] = cv2.GC_PR_BGD
gc[interieur == 1] = cv2.GC_PR_FGD
gc[coeur == 1] = cv2.GC_FGD
bg, fg = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
cv2.grabCut(img, gc, None, bg, fg, 5, cv2.GC_INIT_WITH_MASK)
produit = ((gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD) | (coeur == 1)).astype(np.uint8)

# boucher les trous fermés du produit (fond vu à travers) : on ne garde comme fond que ce qui touche le bord
fond = (1 - produit).astype(np.uint8)
n, lab = cv2.connectedComponents(fond)
bordure = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
fond = np.isin(lab, [i for i in bordure if i != 0] or [-1]).astype(np.uint8)

zone = np.ones((h, w), np.uint8)
if spec.get("zone"):
    zone[:] = 0
    cv2.fillPoly(zone, [poly(spec["zone"])], 1)
masque = (fond & zone).astype(np.uint8)
masque = cv2.morphologyEx(masque, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
masque = cv2.dilate(masque, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))  # mord 3 px sur les bords : pas de halo
for p in spec.get("fixe", []):
    cv2.fillPoly(masque, [poly(p)], 0)
for p in spec.get("effacer", []):
    cv2.fillPoly(masque, [poly(p)], 1)
cv2.imwrite(out, cv2.cvtColor(masque * 255, cv2.COLOR_GRAY2BGR))
print(round(float(masque.mean()), 2))
