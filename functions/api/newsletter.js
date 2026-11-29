import { json } from "../_util.js";
import { subscribe, validEmail } from "../_newsletter.js";

// POST { email, accord: true, site: "" (piège à robots) } : inscription aux nouveautés depuis le site
export async function onRequestPost({ request, env }) {
  const b = await request.json().catch(() => ({}));
  if (b.site) return json({ ok: true });
  const email = String(b.email || "").trim();
  if (!validEmail(email)) return json({ error: "Cette adresse e-mail ne semble pas valide." }, 400);
  if (b.accord !== true) return json({ error: "Cochez la case pour accepter de recevoir nos nouveautés." }, 400);
  const ip = request.headers.get("cf-connecting-ip") || "?";
  const n = await env.DB.prepare("SELECT COUNT(*) n FROM subscribers WHERE ip=? AND created_at > datetime('now','-1 hour')").bind(ip).first();
  if (n && n.n >= 5) return json({ error: "Trop d'inscriptions d'un coup, réessayez plus tard." }, 429);
  await subscribe(env, email, "site", ip);
  return json({ ok: true });
}
