import { json, safeEqual, sessionCookie, hasPassword, setPassword, validPassword, clientIp, tooManyFails, addFail, clearFails } from "../../_util.js";

// POST { code, password } : première connexion. La gérante choisit son mot de passe avec le code d'activation
// (secret Cloudflare SETUP_CODE). Ne marche qu'une fois : ensuite, le mot de passe se change une fois connecté(e).
export async function onRequestPost({ request, env }) {
  if (await hasPassword(env)) return json({ error: "Le mot de passe est déjà choisi : connectez-vous." }, 409);
  if (!env.SETUP_CODE) return json({ error: "Code d'activation non configuré." }, 500);
  const ip = clientIp(request);
  if (await tooManyFails(env, ip)) return json({ error: "Trop d'essais. Réessayez dans une heure." }, 429);
  const b = await request.json().catch(() => ({}));
  if (!safeEqual(String(b.code || "").replace(/[\s-]/g, "").toUpperCase(), env.SETUP_CODE)) {
    await addFail(env, ip);
    return json({ error: "Code d'activation incorrect." }, 400);
  }
  if (!validPassword(b.password)) return json({ error: "Le mot de passe doit faire au moins 10 caractères." }, 400);
  try {
    await setPassword(env, b.password, true);
  } catch {
    return json({ error: "Le mot de passe est déjà choisi : connectez-vous." }, 409);
  }
  await clearFails(env, ip);
  return json({ ok: true }, 200, { "set-cookie": await sessionCookie(env) });
}
