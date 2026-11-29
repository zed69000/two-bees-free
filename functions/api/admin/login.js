import { json, safeEqual, sessionCookie, logoutCookie, isAdmin } from "../../_util.js";

// GET : suis-je connecté(e) ?
export async function onRequestGet({ request, env }) {
  return json({ ok: await isAdmin(request, env) });
}

// POST { password } : connexion. 8 erreurs par heure max par adresse IP.
export async function onRequestPost({ request, env }) {
  if (!env.ADMIN_PASSWORD || env.ADMIN_PASSWORD.length < 10)
    return json({ error: "Mot de passe administrateur non configuré (10 caractères minimum)." }, 500);
  const ip = request.headers.get("cf-connecting-ip") || "?";
  const f = await env.DB.prepare("SELECT COUNT(*) n FROM login_fails WHERE ip=? AND at > datetime('now','-1 hour')").bind(ip).first();
  if (f && f.n >= 8) return json({ error: "Trop d'essais. Réessayez dans une heure." }, 429);
  const b = await request.json().catch(() => ({}));
  if (!safeEqual(String(b.password || ""), env.ADMIN_PASSWORD)) {
    await env.DB.prepare("INSERT INTO login_fails (ip) VALUES (?)").bind(ip).run();
    return json({ error: "Mot de passe incorrect." }, 401);
  }
  await env.DB.prepare("DELETE FROM login_fails WHERE ip=? OR at < datetime('now','-1 day')").bind(ip).run();
  return json({ ok: true }, 200, { "set-cookie": await sessionCookie(env) });
}

// DELETE : déconnexion
export async function onRequestDelete() {
  return json({ ok: true }, 200, { "set-cookie": logoutCookie });
}
