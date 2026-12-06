import { json, isAdmin } from "../../_util.js";
import { getLivraison, LIVRAISON_DEFAUT, PAYS } from "../../_livraison.js";

// Réglages de l'envoi en point relais (espace gérant)
export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  return json({ livraison: await getLivraison(env), defaut: LIVRAISON_DEFAUT });
}

// POST { actif, minimum, gratuit, emballage, grille:[{max,p}] } — montants en centimes, poids en grammes
export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const b = await request.json().catch(() => ({}));
  const n = (v, min, max) => Math.max(min, Math.min(max, Math.round(Number(v) || 0)));
  const grille = (Array.isArray(b.grille) ? b.grille : []).slice(0, 8)
    .map((t) => ({ max: n(t.max, 100, 30000), p: n(t.p, 0, 10000) })).sort((a, c) => a.max - c.max);
  if (!grille.length) return json({ error: "La grille de prix est vide." }, 400);
  const cout = (Array.isArray(b.cout) ? b.cout : LIVRAISON_DEFAUT.cout).slice(0, 8)
    .map((t) => ({ max: n(t.max, 100, 30000), p: n(t.p, 0, 10000) })).sort((a, c) => a.max - c.max);
  const cfg = {
    actif: !!b.actif,
    minimum: n(b.minimum, 0, 100000),
    gratuit: n(b.gratuit, 0, 1000000),
    emballage: n(b.emballage, 0, 3000),
    grille,
    delai: String(b.delai || LIVRAISON_DEFAUT.delai).slice(0, 160),
    cout,
    coutCarton: n(b.coutCarton ?? LIVRAISON_DEFAUT.coutCarton, 0, 1000),
    mrBrand: /^[A-Za-z0-9 ]{2,10}$/.test(String(b.mrBrand || "").trim()) ? String(b.mrBrand).trim().toUpperCase() : "BDTEST",
    // Europe
    paysActifs: (Array.isArray(b.paysActifs) ? b.paysActifs : LIVRAISON_DEFAUT.paysActifs).filter((c) => c !== "FR" && PAYS[c]),
    gratuitEurope: n(b.gratuitEurope, 0, 1000000),
    zones: Object.fromEntries(Object.entries(LIVRAISON_DEFAUT.zones).map(([k, z]) => {
      const g = b.zones && b.zones[k];
      const nettoie = (l, d) => (Array.isArray(l) && l.length ? l : d).slice(0, 8).map((t) => ({ max: n(t.max, 100, 30000), p: n(t.p, 0, 20000) })).sort((a, c) => a.max - c.max);
      return [k, { ...z, grille: nettoie(g && g.grille, z.grille), cout: nettoie(g && g.cout, z.cout) }];
    })),
  };
  await env.DB.prepare("INSERT INTO settings (k,v) VALUES ('livraison',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(JSON.stringify(cfg)).run();
  return json({ ok: true, livraison: cfg });
}
