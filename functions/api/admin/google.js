import { json, sessionCookie } from "../../_util.js";

// POST { credential } : connexion avec Google (bouton « Se connecter avec Google » de gestion.html).
// Le jeton d'identité de Google est vérifié ici (signature RS256, émetteur, client, expiration),
// puis l'adresse doit être dans ADMIN_EMAILS (variable Cloudflare, adresses séparées par des virgules).
const b64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const part = (s) => JSON.parse(new TextDecoder().decode(b64url(s)));

async function verify(token, clientId) {
  const [h, p, s] = String(token).split(".");
  if (!s) return null;
  const head = part(h), claims = part(p);
  if (head.alg !== "RS256") return null;
  const certs = await fetch("https://www.googleapis.com/oauth2/v3/certs", { cf: { cacheTtl: 3600 } }).then((r) => r.json());
  const jwk = certs.keys.find((k) => k.kid === head.kid);
  if (!jwk) return null;
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64url(s), new TextEncoder().encode(h + "." + p));
  if (!ok) return null;
  if (!["accounts.google.com", "https://accounts.google.com"].includes(claims.iss)) return null;
  if (claims.aud !== clientId || claims.exp < Date.now() / 1000 || claims.email_verified !== true) return null;
  return claims;
}

export async function onRequestPost({ request, env }) {
  if (!env.GOOGLE_CLIENT_ID || !env.ADMIN_EMAILS) return json({ error: "Connexion Google non configurée." }, 500);
  const b = await request.json().catch(() => ({}));
  const c = await verify(b.credential, env.GOOGLE_CLIENT_ID).catch(() => null);
  if (!c) return json({ error: "Connexion Google refusée." }, 401);
  const allowed = env.ADMIN_EMAILS.split(",").map((e) => e.trim().toLowerCase());
  if (!allowed.includes(String(c.email).toLowerCase())) return json({ error: `Le compte ${c.email} n'a pas accès à la gestion.` }, 403);
  return json({ ok: true }, 200, { "set-cookie": await sessionCookie(env) });
}
