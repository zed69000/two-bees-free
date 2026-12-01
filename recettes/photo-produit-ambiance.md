# Recette : mettre un produit en ambiance (Noël, fêtes) sans effet « faux »

## Pourquoi l'ancienne méthode faisait faux
Découper le produit (GrabCut) puis redessiner le fond autour donne :
- des bords sales, surtout sur les sachets transparents : on voit l'ancien mur à travers et en liseré ;
- une lumière qui ne colle pas : le produit garde la lumière plate de la photo d'origine, le fond est chaud et doré ;
- pas d'ombre ni de reflet du décor sur le produit, donc il a l'air « posé dessus ».

## La méthode
```
photo d'origine ──► 1. recadrer + corriger (lumière, blancs)          tout reste vrai
                │
                └─► 2. comfy_generate sur TOUTE la photo              même lumière partout,
                       image_depart = photo, changement 0.30 à 0.40   plus de découpe
                       décor de Noël ajouté par la lumière
                │
                └─► 3. recoller.py avec un masque des ÉTIQUETTES      textes et logo exacts
                       seulement (pas du produit entier)
```

| Étape | Réglage | Raison |
|---|---|---|
| 2 | `changement` 0.30–0.40 | En dessous : rien ne change. Au-dessus : FLUX invente d'autres sachets, d'autres bonbons. |
| 2 | Prompt « same photo, same bags… » + l'ambiance | On demande un **éclairage** de Noël (guirlande floue derrière, lumière chaude latérale), pas un nouveau décor posé à côté. |
| 3 | Masque = étiquettes, logo, carte « Apiculteurs récoltants » | Le texte est ce que l'IA abîme le plus ; le reste du produit doit garder la lumière harmonisée. |
| — | 3 essais minimum, seeds différentes | On choisit, on ne prend pas le premier. |

Prompt type (bonbons) :
`same photo, same two cellophane bags of honey candies with purple honeycomb print and brown raffia ribbons, same small white card, on a rustic wooden table, cozy Christmas evening, soft warm golden light from the left wrapping the bags, out of focus fairy lights bokeh far behind, a few fir branches and a red bauble softly blurred at the edges, shallow depth of field, real amateur smartphone photo, natural, not studio`
Négatif : `cutout, sticker, pasted, halo, outline, extra bags, deformed text, oversaturated, plastic look, CGI`

## Variante libre (choix de Seb) : garder l'essence, pas les pixels
Seb accepte que l'IA réinvente la photo tant qu'on reconnaît le vrai produit.
- Avec la photo d'origine : `changement` 0.55 à 0.65, sans recollage (les étiquettes bougent trop pour être recollées).
- Sans photo : décrire précisément le produit (forme du sachet, motif alvéoles violet, fleurs orange, ruban raphia, couleur ambre des bonbons).
- Ce qui doit rester vrai : forme, couleurs, emballage, taille relative. Le décor, la lumière et le cadrage sont libres.
- Raison : le client doit recevoir ce qu'il a vu ; une ambiance réinventée est acceptable, un produit réinventé non.

## Contrôle avant de proposer à la gérante
- Zoom sur les bords des sachets : aucun liseré, aucune trace de l'ancien fond.
- La lumière vient du même côté sur le produit et dans le décor ; une ombre sous les sachets.
- Textes « Bonbons au miel », « Poids net » et logo lisibles et identiques à l'original.
- Le produit occupe au moins la moitié de l'image : c'est lui le sujet, pas le décor.
