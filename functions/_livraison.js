// ENVOI EN POINT RELAIS — calcul des frais de port selon le poids de chaque produit.
//
//   poids du colis = somme (poids d'envoi du produit × quantité) + emballage
//   frais          = tranche de la grille qui contient ce poids
//   offert         si le panier atteint le seuil « gratuit »
//   refusé         si le panier n'atteint pas le « minimum »
//
// Le serveur refait toujours ce calcul : le navigateur ne peut pas choisir ses frais.
// Réglages modifiables dans l'espace gérant (table settings, clé « livraison »).

export const MODE_RELAIS = "Envoi en point relais (Mondial Relay)";

// Grille 2026 : tarifs publics Mondial Relay en point relais (5,99 € ≤ 1 kg, 7,99 € ≤ 2 kg, 15,99 € ≤ 5 kg et ≤ 10 kg,
// 25,99 € ≤ 25 kg), arrondis au-dessus pour couvrir le carton et le calage (~0,50 €).
export const LIVRAISON_DEFAUT = {
  actif: true,
  minimum: 3000,     // 30 € de produits minimum pour un envoi
  gratuit: 7000,     // port offert dès 70 €
  emballage: 300,    // g : carton + papier bulle + calage
  grille: [
    { max: 1000, p: 650 },
    { max: 2000, p: 850 },
    { max: 5000, p: 1690 },
    { max: 10000, p: 1690 },
    { max: 25000, p: 2690 },
  ],
  delai: "Expédié sous 2 à 3 jours, puis 3 à 5 jours ouvrés de transport.",
  // Ce que l'envoi te coûte VRAIMENT (tarif Mondial Relay payé au dépôt + carton) : sert à calculer le gain net.
  // Quand le port est offert au client, ce coût sort de ta poche.
  cout: [
    { max: 1000, p: 599 },
    { max: 2000, p: 799 },
    { max: 5000, p: 1599 },
    { max: 10000, p: 1599 },
    { max: 25000, p: 2599 },
  ],
  coutCarton: 50,    // centimes : carton, papier bulle, scotch
  // Code marque Mondial Relay (compte pro) pour la carte des points relais du panier.
  // « BDTEST » = code de test public : la carte marche mais affiche un avertissement.
  mrBrand: "BDTEST",
};

// Poids d'envoi estimé quand la gérante n'en a pas saisi (en grammes, emballage du produit compris).
// Miel : poids net + le pot en verre (~280 à 450 g). Autres : poids net + 15 %. Sinon : valeur par catégorie.
const PAR_CATEGORIE = { miel: 800, epice: 450, bougie: 300, bonbon: 200, nougat: 200, coffret: 2500 };
export function poidsEstime(p) {
  if (p.poids > 0) return p.poids;
  const m = String(p.w || "").replace(",", ".").match(/(\d+(?:\.\d+)?)\s*(kg|g|l|cl|ml)\b/i);
  if (m) {
    const v = Number(m[1]), u = m[2].toLowerCase();
    let net = u === "kg" ? v * 1000 : u === "g" ? v : u === "l" ? v * 1000 : u === "cl" ? v * 10 : v;
    if (p.c === "miel" && (u === "l" || u === "cl" || u === "ml")) net *= 1.4; // 1 L de miel ≈ 1,4 kg
    const brut = p.c === "miel" ? net + Math.min(450, Math.max(280, net * 0.3)) : net * 1.15 + 30;
    return Math.round(brut / 10) * 10;
  }
  return PAR_CATEGORIE[p.c] || 400;
}

export async function getLivraison(env) {
  let saved = {};
  try {
    const r = await env.DB.prepare("SELECT v FROM settings WHERE k='livraison'").first();
    if (r) saved = JSON.parse(r.v);
  } catch (e) {}
  return { ...LIVRAISON_DEFAUT, ...saved };
}

// lignes : [{ id, qty, prix, poids }] → { poids, sousTotal, port, offert, manque, possible, tropLourd }
export function calculEnvoi(cfg, lignes) {
  const sousTotal = lignes.reduce((s, l) => s + l.prix * l.qty, 0);
  const poids = lignes.reduce((s, l) => s + l.poids * l.qty, 0) + (lignes.length ? cfg.emballage : 0);
  const tranche = cfg.grille.find((t) => poids <= t.max);
  const tropLourd = !tranche;
  const offert = sousTotal >= cfg.gratuit;
  const port = offert || tropLourd ? 0 : tranche.p;
  const manque = Math.max(0, cfg.minimum - sousTotal);
  const tc = (cfg.cout || LIVRAISON_DEFAUT.cout).find((t) => poids <= t.max);
  const cout = tropLourd ? 0 : (tc ? tc.p : 0) + (cfg.coutCarton ?? LIVRAISON_DEFAUT.coutCarton);  // coût réel pour toi
  return { poids, sousTotal, port, cout, offert, manque, possible: cfg.actif && !manque && !tropLourd, tropLourd, resteGratuit: Math.max(0, cfg.gratuit - sousTotal) };
}

// Colonnes ajoutées après coup aux tables existantes (sans effet si elles existent déjà)
let pret = false;
export async function ensureLivraison(env) {
  if (pret) return;
  for (const sql of [
    "ALTER TABLE products ADD COLUMN poids INTEGER",
    "ALTER TABLE orders ADD COLUMN port INTEGER NOT NULL DEFAULT 0",
    "ALTER TABLE orders ADD COLUMN expedition TEXT",
    "ALTER TABLE orders ADD COLUMN lang TEXT",
  ]) await env.DB.prepare(sql).run().catch(() => {});
  pret = true;
}
