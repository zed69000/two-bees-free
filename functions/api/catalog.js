import { CATEGORIES, RETRAIT } from "../_catalog.js";
import { json, ensureProducts } from "../_util.js";
import { getFete, getTextes } from "../_fetes.js";

export async function onRequestGet({ env }) {
  await ensureProducts(env);
  const { results } = await env.DB.prepare(
    "SELECT id,g,c,n,d,w,p,img,stock FROM products WHERE actif=1 ORDER BY ordre, id"
  ).all();
  const products = results.map(({ stock, g, img, ...p }) => ({
    ...p, ...(g ? { g } : {}), ...(img ? { img } : {}), epuise: stock !== null && stock <= 0,
  }));
  return json({ categories: CATEGORIES, products, retrait: RETRAIT, carte: !!env.STRIPE_SECRET_KEY, fete: await getFete(env), textes: await getTextes(env) });
}
