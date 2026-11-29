import { json, isAdmin, clean } from "../../_util.js";
import { FETES, getFete, getTextes } from "../../_fetes.js";

// Réglages du site. GET : la fête choisie et les textes changés par la gérante.
// POST { fete } : changer la fête (« auto » = selon la date). POST { textes } : remplacer les textes changés.
export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  return json({ fete: await getFete(env), fetes: FETES, textes: await getTextes(env) });
}

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const b = await request.json().catch(() => ({}));
  const put = (k, v) => env.DB.prepare("INSERT INTO settings (k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, v).run();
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
