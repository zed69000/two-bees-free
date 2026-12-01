# Après comfy_retouche : recolle les pixels d'origine partout où le masque est NOIR (les produits), à la taille
# de la photo d'origine. Les produits, étiquettes et textes restent donc exactement ceux de la vraie photo ;
# seul le fond (BLANC dans le masque) vient de l'IA. Le raccord est adouci sur quelques pixels.
#   python recoller.py <photo d'origine> <image IA> <masque.png> <sortie.jpg>
# Python de ComfyUI : C:\Users\salzamora\Documents\ComfyUI\.venv\Scripts\python.exe -I recoller.py ...
import sys
import cv2
import numpy as np

orig, ia, masque, out = sys.argv[1:5]
o = cv2.imread(orig)
h, w = o.shape[:2]
a = cv2.resize(cv2.imread(ia), (w, h), interpolation=cv2.INTER_LANCZOS4)
m = cv2.resize(cv2.imread(masque, cv2.IMREAD_GRAYSCALE), (w, h), interpolation=cv2.INTER_LINEAR).astype(np.float32) / 255
m = cv2.GaussianBlur(m, (0, 0), max(1.0, w / 800))[..., None]   # bord doux
res = (a * m + o * (1 - m)).clip(0, 255).astype(np.uint8)
cv2.imwrite(out, res, [cv2.IMWRITE_JPEG_QUALITY, 90])
print(out)
