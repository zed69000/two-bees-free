// Fêtes que le site sait mettre en avant (textes, photos et animations dans public/index.html, objet FETES).
// « auto » : le site choisit selon la date du jour.
export const FETES = ["auto", "noel", "valentin", "paques", "meres", "peres", "recolte", "saison"];

export async function getFete(env) {
  const r = await env.DB.prepare("SELECT v FROM settings WHERE k='fete'").first();
  return r && FETES.includes(r.v) ? r.v : "auto";
}

// Textes du site changés par la gérante ({ clé: texte }, voir public/textes.js et les data-txt de index.html)
export async function getTextes(env) {
  const r = await env.DB.prepare("SELECT v FROM settings WHERE k='textes'").first();
  try { return r ? JSON.parse(r.v) : {}; } catch { return {}; }
}
