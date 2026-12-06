import { json, isAdmin } from "../../_util.js";
import { ensureLivraison } from "../../_livraison.js";

const STATUTS = ["en_attente_paiement", "a_preparer", "prete", "recuperee", "annulee", "abandonnee", "erreur_paiement"];
const OFF = ["annulee", "abandonnee", "erreur_paiement"];

// GET : toutes les commandes
export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  await ensureLivraison(env);
  const { results } = await env.DB.prepare(
    "SELECT numero, created_at, nom, tel, email, mode, mot, paiement, paye, statut, total, lignes, port, expedition, lang FROM orders ORDER BY created_at DESC LIMIT 2000"
  ).all();
  return json({ orders: results.map((o) => ({ ...o, lignes: JSON.parse(o.lignes), expedition: o.expedition ? JSON.parse(o.expedition) : null })) });
}

// PATCH { numero, statut?, paye? }
export async function onRequestPatch({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const b = await request.json().catch(() => ({}));
  const o = await env.DB.prepare("SELECT statut, lignes FROM orders WHERE numero=?").bind(String(b.numero)).first();
  if (!o) return json({ error: "Commande introuvable." }, 404);
  if (b.statut && STATUTS.includes(b.statut) && b.statut !== o.statut) {
    const wasOff = OFF.includes(o.statut), nowOff = OFF.includes(b.statut);
    if (wasOff !== nowOff) {
      const sign = nowOff ? 1 : -1; // annuler rend le stock, réactiver le reprend
      for (const l of JSON.parse(o.lignes))
        await env.DB.prepare("UPDATE products SET stock = stock + ? WHERE id = ? AND stock IS NOT NULL").bind(sign * l.qty, l.id).run();
    }
    await env.DB.prepare("UPDATE orders SET statut=? WHERE numero=?").bind(b.statut, b.numero).run();
    // Une commande récupérée a forcément été réglée (sur place pour le paiement au retrait) :
    // on la marque payée, sinon elle resterait comptée dans « Reste à encaisser ».
    if (b.statut === "recuperee" && b.paye === undefined)
      await env.DB.prepare("UPDATE orders SET paye=1 WHERE numero=?").bind(b.numero).run();
  }
  if (b.paye === 0 || b.paye === 1)
    await env.DB.prepare("UPDATE orders SET paye=? WHERE numero=?").bind(b.paye, b.numero).run();
  return json({ ok: true });
}

// DELETE ?numero=…  : supprimer une commande annulée
// DELETE ?annulees=1 : supprimer toutes les commandes annulées
// Seulement les commandes annulées/abandonnées et non payées (une commande payée doit d'abord être remboursée).
// Le stock a déjà été rendu au moment de l'annulation : rien à recalculer.
export async function onRequestDelete({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const u = new URL(request.url), off = OFF.map(() => "?").join(",");
  if (u.searchParams.get("annulees") === "1") {
    const r = await env.DB.prepare(`DELETE FROM orders WHERE statut IN (${off}) AND paye=0`).bind(...OFF).run();
    return json({ ok: true, supprimees: r.meta?.changes ?? 0 });
  }
  const numero = String(u.searchParams.get("numero") || "");
  const o = await env.DB.prepare("SELECT statut, paye FROM orders WHERE numero=?").bind(numero).first();
  if (!o) return json({ error: "Commande introuvable." }, 404);
  if (!OFF.includes(o.statut)) return json({ error: "Seules les commandes annulées peuvent être supprimées." }, 400);
  if (o.paye) return json({ error: "Cette commande est payée : rembourse-la puis passe-la en « Non payée » avant de la supprimer." }, 400);
  await env.DB.prepare("DELETE FROM orders WHERE numero=?").bind(numero).run();
  return json({ ok: true, supprimees: 1 });
}
