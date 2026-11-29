import { json, isAdmin, sessionCookie, checkPassword, setPassword, validPassword } from "../../_util.js";

// POST { old, password } : changer son mot de passe (connecté(e)). Les autres appareils sont déconnectés.
export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const b = await request.json().catch(() => ({}));
  if (!(await checkPassword(env, b.old || ""))) return json({ error: "Mot de passe actuel incorrect." }, 400);
  if (!validPassword(b.password)) return json({ error: "Le nouveau mot de passe doit faire au moins 10 caractères." }, 400);
  await setPassword(env, b.password);
  return json({ ok: true }, 200, { "set-cookie": await sessionCookie(env) });
}
