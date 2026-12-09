import { json, isAdmin, clean } from "../../_util.js";
import { FETES, getFete, getTextes } from "../../_fetes.js";
import { getHistoire, nettoyerHistoire } from "../../_histoire.js";

// Réglages du site. GET : la fête choisie et les textes changés par la gérante.
// POST { fete } : changer la fête (« auto » = selon la date). POST { textes } : remplacer les textes changés.
export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const rib = await env.DB.prepare("SELECT v FROM settings WHERE k='rib'").first().catch(() => null);
  return json({ fete: await getFete(env), fetes: FETES, textes: await getTextes(env), histoire: await getHistoire(env), rib: rib ? JSON.parse(rib.v) : null });
}

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const b = await request.json().catch(() => ({}));
  const put = (k, v) => env.DB.prepare("INSERT INTO settings (k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, v).run();
  // RIB pour les virements : réservé à la gestion, jamais renvoyé par l'API publique
  if (b.rib !== undefined) {
    if (b.rib === null) { await env.DB.prepare("DELETE FROM settings WHERE k='rib'").run(); return json({ ok: true, rib: null }); }
    const iban = String(b.rib.iban || "").replace(/\s+/g, "").toUpperCase(), bic = String(b.rib.bic || "").replace(/\s+/g, "").toUpperCase();
    const titulaire = clean(b.rib.titulaire, 80), banque = clean(b.rib.banque || "", 60);
    if (!ibanValide(iban)) return json({ error: "IBAN invalide : vérifie les chiffres." }, 400);
    if (bic && !/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/.test(bic)) return json({ error: "BIC invalide (8 ou 11 caractères)." }, 400);
    if (!titulaire || titulaire.length < 2) return json({ error: "Indique le titulaire du compte." }, 400);
    const rib = { titulaire, iban, bic, banque };
    await put("rib", JSON.stringify(rib));
    return json({ ok: true, rib });
  }
  // « Notre histoire » : portraits, rucher, vidéo, galerie (voir functions/_histoire.js)
  if (b.histoire !== undefined) {
    const h = nettoyerHistoire(b.histoire);
    await put("histoire", JSON.stringify(h));
    return json({ ok: true, histoire: h });
  }
  if (b.textes !== undefined) {
    if (typeof b.textes !== "object" || b.textes === null || Array.isArray(b.textes)) return json({ error: "Textes invalides." }, 400);
    const t = {};
    for (const [k, v] of Object.entries(b.textes).slice(0, 300)) {
      // clean() enlève les caractères de contrôle mais garde les retours à la ligne (listes, une ligne par élément)
      const s = clean(v, 2000);
      if (/^[a-z0-9.]{1,40}$/i.test(k) && s) t[k] = s;
    }
    await put("textes", JSON.stringify(t));
    return json({ ok: true, textes: t });
  }
  if (!FETES.includes(b.fete)) return json({ error: "Fête inconnue." }, 400);
  await put("fete", b.fete);
  return json({ ok: true });
}

// Contrôle officiel de l'IBAN (ISO 13616) : clé modulo 97
function ibanValide(iban) {
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban)) return false;
  const r = (iban.slice(4) + iban.slice(0, 4)).replace(/[A-Z]/g, c => c.charCodeAt(0) - 55);
  let m = 0; for (const ch of r) m = (m * 10 + Number(ch)) % 97;
  return m === 1;
}
