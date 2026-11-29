# Photos d'ambiance à générer (ComfyUI / Musclor)

Style commun, à ajouter à chaque prompt :
`amateur smartphone photo, natural window light, warm cozy christmas mood, soft focus background, slight grain, authentic, not studio, french countryside home`

Pourquoi « amateur » : une photo trop parfaite fait « pub » ; une photo de téléphone, chaleureuse, fait « petit producteur ». C'est ce qui inspire confiance sur un site de vente directe.

Pourquoi seulement l'ambiance : les photos des **produits** doivent être les vrais pots, nougats et bougies (prises à l'iPhone). Une image IA d'un produit qui ne ressemble pas au vrai déçoit le client à la réception.

| Fichier (public/photos/) | Prompt |
|---|---|
| hero.jpg (1600×1170) | wooden beehives covered with light snow in a rural field, Ain France, winter morning, pale pink sky, small fir trees, a jar of golden honey with a red ribbon on a fence post in foreground |
| noel-table.jpg | rustic wooden table with jars of golden honey, slices of gingerbread, white nougat, beeswax candles lit, christmas greenery and red ribbons, cozy kitchen |
| ruches.jpg | beekeeper hands holding a honeycomb frame dripping golden honey, summer meadow, bees around, close-up |
| bougies.jpg | beeswax candles glowing on a windowsill, snowy window, warm light, christmas evening |

Négatif : `text, logo, watermark, brand, label text, plastic, studio lighting, oversaturated, deformed hands`

## Génération automatique (sans ComfyUI)
GitHub > Actions > « Photos d'ambiance (IA Cloudflare) » > Run workflow.
Les prompts sont dans `scripts/photos.json`. Seules les photos manquantes sont créées (mettre « oui » pour tout refaire).
Le jeton `CLOUDFLARE_API_TOKEN` doit avoir le droit « Workers AI ».
