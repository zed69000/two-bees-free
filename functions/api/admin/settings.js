import { json, isAdmin } from "../../_util.js";
import { FETES, getFete } from "../../_fetes.js";

// Réglages du site. GET : la fête choisie. POST { fete } : la changer (« auto » = selon la date).
export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  return json({ fete: await getFete(env), fetes: FETES });
}

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const b = await request.json().catch(() => ({}));
  if (!FETES.includes(b.fete)) return json({ error: "Fête inconnue." }, 400);
  await env.DB.prepare("INSERT INTO settings (k,v) VALUES ('fete',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(b.fete).run();
  return json({ ok: true });
}
