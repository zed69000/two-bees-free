import { json, sessionCookie, logoutCookie, isAdmin, hasPassword, checkPassword, clientIp, tooManyFails, addFail, clearFails } from "../../_util.js";

// GET : suis-je connecté(e) ? setup = true tant que la gérante n'a pas choisi son mot de passe.
export async function onRequestGet({ request, env }) {
  return json({ ok: await isAdmin(request, env), setup: !(await hasPassword(env)), google: env.GOOGLE_CLIENT_ID || null });
}

// POST { password } : connexion. 8 erreurs par heure max par adresse IP.
export async function onRequestPost({ request, env }) {
  if (!(await hasPassword(env))) return json({ error: "Choisissez d'abord votre mot de passe avec le code d'activation." }, 409);
  const ip = clientIp(request);
  if (await tooManyFails(env, ip)) return json({ error: "Trop d'essais. Réessayez dans une heure." }, 429);
  const b = await request.json().catch(() => ({}));
  if (!(await checkPassword(env, b.password || ""))) {
    await addFail(env, ip);
    return json({ error: "Mot de passe incorrect." }, 401);
  }
  await clearFails(env, ip);
  return json({ ok: true }, 200, { "set-cookie": await sessionCookie(env) });
}

// DELETE : déconnexion
export async function onRequestDelete() {
  return json({ ok: true }, 200, { "set-cookie": logoutCookie });
}
