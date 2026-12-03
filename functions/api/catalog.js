import { CATEGORIES, RETRAIT } from "../_catalog.js";
import { json, ensureProducts } from "../_util.js";
import { getFete, getTextes } from "../_fetes.js";
import { getLivraison, poidsEstime, ensureLivraison, MODE_RELAIS } from "../_livraison.js";

export async function onRequestGet({ env }) {
  await ensureProducts(env);
  await ensureLivraison(env);
  const { results } = await env.DB.prepare(
    "SELECT id,g,c,n,d,w,p,img,stock,poids FROM products WHERE actif=1 ORDER BY ordre, id"
  ).all();
  const products = results.map(({ stock, g, img, poids, ...p }) => ({
    ...p, poids: poidsEstime({ ...p, poids }), ...(g ? { g } : {}), ...(img ? { img } : {}), epuise: stock !== null && stock <= 0,
  }));
  return json({ categories: CATEGORIES, products, retrait: RETRAIT, carte: !!env.STRIPE_SECRET_KEY, livraison: { ...(await getLivraison(env)), mode: MODE_RELAIS }, fete: await getFete(env), textes: await getTextes(env) });
}
