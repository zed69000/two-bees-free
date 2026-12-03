import { CATEGORIES } from "../../_catalog.js";
import { json, isAdmin, clean, ensureProducts } from "../../_util.js";
import { ensureLivraison, poidsEstime } from "../../_livraison.js";

const CATS = CATEGORIES.map((c) => c[0]);

export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  await ensureProducts(env);
  await ensureLivraison(env);
  const { results } = await env.DB.prepare("SELECT * FROM products ORDER BY ordre, id").all();
  // poidsEstime : poids d'envoi calculé quand la gérante n'en a pas saisi (affiché en gris dans le formulaire)
  return json({ products: results.map((p) => ({ ...p, poidsEstime: poidsEstime({ ...p, poids: 0 }) })), categories: CATEGORIES });
}

// POST : créer ou modifier un produit
export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const b = await request.json().catch(() => ({}));
  const id = String(b.id || "").trim() || "p" + Date.now().toString(36);
  if (!/^[a-z0-9-]{1,24}$/.test(id)) return json({ error: "Identifiant invalide." }, 400);
  const n = clean(b.n, 80), d = clean(b.d, 300), w = clean(b.w, 30), g = clean(b.g, 24) || null;
  const c = CATS.includes(b.c) ? b.c : null;
  const p = Math.round(Number(String(b.p).replace(",", ".")) * 100);
  if (!n) return json({ error: "Le nom est obligatoire." }, 400);
  if (!c) return json({ error: "Choisissez une catégorie." }, 400);
  if (!(p > 0 && p < 100000)) return json({ error: "Prix invalide." }, 400);
  const stock = b.stock === "" || b.stock === null || b.stock === undefined ? null : Math.max(0, Math.floor(Number(b.stock)) || 0);
  const img = b.img ? clean(b.img, 200) : null;
  // poids d'envoi en grammes (pot et emballage du produit compris) ; vide = estimé automatiquement
  const poids = b.poids === "" || b.poids === null || b.poids === undefined ? null : Math.max(1, Math.min(30000, Math.round(Number(String(b.poids).replace(",", ".")) || 0))) || null;
  await ensureLivraison(env);
  if (img && !/^(photos|img)\/[a-zA-Z0-9._\/-]+$/.test(img)) return json({ error: "Chemin de photo invalide." }, 400);
  await env.DB.prepare(
    `INSERT INTO products (id,g,c,n,d,w,p,img,actif,stock,ordre,poids) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(id) DO UPDATE SET g=excluded.g,c=excluded.c,n=excluded.n,d=excluded.d,w=excluded.w,p=excluded.p,
     img=excluded.img,actif=excluded.actif,stock=excluded.stock,ordre=excluded.ordre,poids=excluded.poids`
  ).bind(id, g, c, n, d, w, p, img, b.actif ? 1 : 0, stock, Math.floor(Number(b.ordre) || 0), poids).run();
  return json({ ok: true, id });
}

// DELETE ?id= : supprime le produit (les anciennes commandes gardent leur copie)
export async function onRequestDelete({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const id = new URL(request.url).searchParams.get("id");
  await env.DB.prepare("DELETE FROM products WHERE id=?").bind(id).run();
  return json({ ok: true });
}
