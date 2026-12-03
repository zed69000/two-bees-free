// CATALOGUE — la seule source de vérité des produits et des prix.
// Les prix sont en CENTIMES (900 = 9,00 €). Le site lit ce fichier via /api/catalog,
// et le serveur recalcule toujours le total à partir d'ici : un client ne peut pas modifier un prix.
// stock: null = illimité ; un nombre = quantité dispo (décrémentée à chaque commande).
// actif: false = produit masqué sans le supprimer.
// img: photo du produit (dans public/photos/). Si le fichier manque, l'illustration dessinée s'affiche.

export const CATEGORIES = [
  ["miel", "Miels"],
  ["epice", "Pains d'épices"],
  ["bougie", "Bougies"],
  ["bonbon", "Bonbons"],
  ["nougat", "Nougats"],
  ["coffret", "Coffrets"],
];

export const PRODUCTS = [
  // Un seul miel, trois formats : regroupés sur une même fiche grâce à « g »
  { id: "m300", img: "photos/miel.jpg", g: "miel", c: "miel", n: "Miel de nos ruches", d: "Récolté et mis en pot par nos soins à Sainte-Euphémie.", w: "300 g", p: 700, actif: true },
  { id: "m500", img: "photos/miel.jpg", g: "miel", c: "miel", n: "Miel de nos ruches", d: "Récolté et mis en pot par nos soins à Sainte-Euphémie.", w: "500 g", p: 1000, actif: true },
  { id: "m1l", img: "photos/miel.jpg", g: "miel", c: "miel", n: "Miel de nos ruches", d: "Récolté et mis en pot par nos soins à Sainte-Euphémie.", w: "1 L", p: 1800, actif: true },
  { id: "e1", img: "photos/pain-epices.jpg", c: "epice", n: "Pain d'épices au miel", d: "Recette maison, 50 % de miel.", w: "400 g", p: 800, actif: true },
  { id: "e2", img: "photos/pain-epices-orange.jpg", c: "epice", n: "Pain d'épices à l'orange", d: "Avec écorces d'orange confites.", w: "400 g", p: 850, actif: true },
  { id: "b1", img: "photos/bougie.jpg", c: "bougie", n: "Bougie en pot, cire d'abeille", d: "Environ 25 h de combustion.", w: "pot", p: 700, actif: true },
  { id: "b2", img: "photos/bougies-roulees.jpg", c: "bougie", n: "Bougies roulées", d: "Feuilles de cire gaufrée, par deux.", w: "x2", p: 600, actif: true },
  { id: "o1", img: "photos/bonbons.jpg", c: "bonbon", n: "Bonbons au miel", d: "Pour la gorge en hiver.", w: "150 g", p: 450, actif: true },
  { id: "o2", img: "photos/sucettes.jpg", c: "bonbon", n: "Sucettes au miel", d: "Les enfants adorent.", w: "x5", p: 400, actif: true },
  { id: "n1", img: "photos/nougat.jpg", c: "nougat", n: "Nougat tendre miel-amandes", d: "Blanc, moelleux, amandes entières.", w: "150 g", p: 600, actif: true },
  { id: "n2", img: "photos/nougat-noir.jpg", c: "nougat", n: "Nougat noir", d: "Miel caramélisé, croquant.", w: "150 g", p: 650, actif: true },
  { id: "g1", img: "photos/coffret.jpg", c: "coffret", n: "Coffret des fêtes", d: "2 miels, 1 pain d'épices, 1 nougat, 1 bougie.", w: "coffret", p: 2500, actif: true },
];

export const RETRAIT = [
  "Retrait (lieu et heure convenus ensemble)",
  "Livraison (secteur proche, à convenir)",
];
