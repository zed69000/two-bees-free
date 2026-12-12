import { CATEGORIES, RETRAIT } from "../_catalog.js";
import { json, ensureProducts } from "../_util.js";
import { getFete, getTextes } from "../_fetes.js";
import { getLivraison, poidsEstime, ensureLivraison, MODE_RELAIS } from "../_livraison.js";
import { traduire, textesDuCatalogue } from "../_i18n.js";
import { getHistoire, textesHistoire } from "../_histoire.js";

export async function onRequestGet({ request, env }) {
  await ensureProducts(env);
  await ensureLivraison(env);
  const { results } = await env.DB.prepare(
    "SELECT id,g,c,n,d,w,p,img,stock,poids FROM products WHERE actif=1 ORDER BY ordre, id"
  ).all();
  const products = results.map(({ stock, g, img, poids, ...p }) => ({
    ...p, poids: poidsEstime({ ...p, poids }), ...(g ? { g } : {}), ...(img ? { img } : {}), epuise: stock !== null && stock <= 0,
    // quantité maximale commandable (stock suivi) : le panier ne peut pas dépasser ce qui reste
    ...(stock !== null ? { max: Math.max(0, Math.min(50, stock)) } : {}),
  }));
  const c = { categories: CATEGORIES, products, retrait: RETRAIT, carte: !!env.STRIPE_SECRET_KEY, livraison: { ...(await getLivraison(env)), mode: MODE_RELAIS }, fete: await getFete(env), textes: await getTextes(env), histoire: await getHistoire(env) };
  // ?lang=en : traductions des textes saisis dans la gestion (voir functions/_i18n.js)
  const lang = new URL(request.url).searchParams.get("lang");
  if (lang && lang !== "fr") c.i18n = await traduire(env, lang, [...textesDuCatalogue(c), ...textesHistoire(c.histoire)]).catch(() => ({}));
  return json(c);
}
