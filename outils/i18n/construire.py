# Construit le dictionnaire de traduction à partir de outils/i18n/dico.py :
#   public/i18n/<langue>.js      (navigateur : boutique, mentions, désinscription)
#   functions/_i18n-dico.js      (serveur : pour ne pas re-traduire par IA ce qui l'est déjà à la main)
# Les nombres deviennent des repères {0}, {1}… : « dès 30 € » sert aussi pour « dès 45 € ».
import json, re, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from dico import D
LANGS = ["en", "de", "it", "es"]
NUM = re.compile(r"\d+(?:[.,]\d+)?")
val = lambda s: float(s.replace(",", "."))
def cle(fr):
    nums = NUM.findall(fr); i = iter(range(99))
    return NUM.sub(lambda m: "{%d}" % next(i), " ".join(fr.split())), nums
out = {l: {} for l in LANGS}
for row in D:
    fr, tr = row[0], row[1:]
    assert len(tr) == 4, row
    k, nums = cle(fr)
    for l, t in zip(LANGS, tr):
        used = set()
        def rep(m):
            v = val(m.group())
            for j, n in enumerate(nums):
                if j not in used and val(n) == v: used.add(j); return "{%d}" % j
            for j, n in enumerate(nums):
                if val(n) == v: return "{%d}" % j
            return m.group()  # nombre propre à la traduction (rare) : laissé tel quel
        out[l][k] = NUM.sub(rep, " ".join(t.split()))
racine = os.path.join(os.path.dirname(__file__), "..", "..")
js = json.dumps(out, ensure_ascii=False, separators=(",", ":"))
entete = "// Généré par outils/i18n/construire.py à partir de outils/i18n/dico.py : ne pas modifier à la main.\n"
os.makedirs(os.path.join(racine, "public/i18n"), exist_ok=True)
for l in LANGS:  # un fichier par langue : un visiteur ne télécharge que la sienne
    open(os.path.join(racine, f"public/i18n/{l}.js"), "w").write(entete + "window.I18N_DICO=" + json.dumps(out[l], ensure_ascii=False, separators=(",", ":")) + ";\n")
open(os.path.join(racine, "functions/_i18n-dico.js"), "w").write(entete + "export const DICO=" + js + ";\n")
print(len(D), "entrées ×", len(LANGS), "langues")
