// Traduction des textes saisis dans la gestion (noms et descriptions des produits, textes du site, fêtes),
// pour les visiteurs qui ont choisi une autre langue que le français.
//
//   texte français ──► déjà dans le dictionnaire fait main ? ──oui──► rien à faire (le navigateur s'en charge)
//                         │ non
//                         ▼
//                      déjà traduit (table traductions) ? ──oui──► réutilisé
//                         │ non
//                         ▼
//                      Workers AI (m2m100) ──► enregistré en cache ──► renvoyé
//
// Pourquoi : la gérante n'écrit qu'en français ; chaque texte n'est traduit qu'une fois (rapide, gratuit),
// et seuls les textes du catalogue sont traduits (un visiteur ne peut pas faire traduire n'importe quoi).
import { DICO } from "./_i18n-dico.js";

export const LANGS = ["en", "de", "it", "es"];
const NUM = /\d+(?:[.,]\d+)?/g;
const cle = s => { let i = 0; return s.replace(/\s+/g, " ").trim().replace(NUM, () => "{" + i++ + "}") };

export async function traduire(env, lang, textes) {
  if (!LANGS.includes(lang) || !env.AI) return {};
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS traductions (lang TEXT NOT NULL, src TEXT NOT NULL, dst TEXT NOT NULL, created_at TEXT DEFAULT (datetime('now')), PRIMARY KEY (lang, src))").run();
  const dico = DICO[lang] || {};
  const aFaire = [...new Set(textes.map(t => String(t || "").replace(/\s+/g, " ").trim()))]
    .filter(t => t.length > 1 && t.length <= 600 && /[A-Za-zÀ-ÿ]{2}/.test(t) && dico[cle(t)] == null);
  const out = {};
  if (!aFaire.length) return out;
  for (let i = 0; i < aFaire.length; i += 50) {
    const lot = aFaire.slice(i, i + 50);
    const { results } = await env.DB.prepare(`SELECT src, dst FROM traductions WHERE lang=? AND src IN (${lot.map(() => "?").join(",")})`).bind(lang, ...lot).all();
    for (const r of results) out[r.src] = r.dst;
  }
  // au plus 25 nouvelles traductions par visite : la page reste rapide, la suite se fera aux visites suivantes
  const manquants = aFaire.filter(t => out[t] == null).slice(0, 25);
  await Promise.all(manquants.map(async src => {
    try {
      const r = await env.AI.run("@cf/meta/m2m100-1.2b", { text: src, source_lang: "fr", target_lang: lang });
      const dst = String(r?.translated_text || "").trim();
      if (!dst || dst.length > src.length * 3 + 40) return;
      out[src] = dst;
      await env.DB.prepare("INSERT OR REPLACE INTO traductions (lang, src, dst) VALUES (?,?,?)").bind(lang, src, dst).run();
    } catch (e) { /* pas de traduction : le texte reste en français */ }
  }));
  return out;
}

// Tous les textes du catalogue susceptibles d'être affichés au visiteur
export function textesDuCatalogue(c) {
  const t = [];
  const prend = v => { if (typeof v === "string") t.push(v.replace(/<[^>]+>/g, " ").replace(/\*/g, "")); else if (v && typeof v === "object") Object.values(v).forEach(prend) };
  for (const p of c.products || []) t.push(p.n, p.d, p.w);
  for (const [, nom] of c.categories || []) t.push(nom);
  prend(c.textes); prend(c.retrait); t.push(c.livraison?.delai);
  // le grand titre est découpé autour du *mot* mis en valeur : on traduit aussi les morceaux
  prend(Object.values(c.textes || {}).flatMap(v => typeof v === "string" ? v.split(/<\/?em>|\*/) : []));
  return t.filter(Boolean);
}
