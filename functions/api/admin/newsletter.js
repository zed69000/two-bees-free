import { json, isAdmin, clean } from "../../_util.js";
import { validEmail } from "../../_newsletter.js";

// Newsletter de l'espace gérant : inscrits, rédaction, envoi.
// L'envoi passe par Brevo (service d'e-mails français, gratuit jusqu'à 300 e-mails par jour) :
// secrets Cloudflare BREVO_API_KEY et NEWSLETTER_FROM (adresse d'expédition validée dans Brevo).
// Sans Brevo, la gestion propose de copier les adresses pour un envoi depuis sa boîte mail (en Cci).

export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const { results: inscrits } = await env.DB.prepare("SELECT email, created_at, source FROM subscribers WHERE actif=1 ORDER BY created_at DESC").all();
  const { results: envois } = await env.DB.prepare("SELECT id, created_at, sujet, envoyes FROM newsletters ORDER BY created_at DESC LIMIT 50").all();
  return json({ inscrits, envois, envoi: !!(env.BREVO_API_KEY && env.NEWSLETTER_FROM) });
}

// DELETE ?email= : retirer quelqu'un de la liste ; ?id= : effacer une newsletter de l'historique
export async function onRequestDelete({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const q = new URL(request.url).searchParams;
  // ?id= : supprimer une newsletter de l'historique (essais, doublons)
  if (q.get("id")) {
    await env.DB.prepare("DELETE FROM newsletters WHERE id=?").bind(Number(q.get("id")) || 0).run();
    return json({ ok: true });
  }
  // ?email= : retirer quelqu'un de la liste
  const email = q.get("email") || "";
  await env.DB.prepare("UPDATE subscribers SET actif=0 WHERE email=?").bind(email.toLowerCase()).run();
  return json({ ok: true });
}

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

function html(sujet, texte, site) {
  const paras = esc(texte).split(/\n\s*\n/).map((p) => `<p style="margin:0 0 14px">${p.replace(/\n/g, "<br>")}</p>`).join("");
  return `<!DOCTYPE html><html lang="fr"><body style="margin:0;background:#fffdf8;padding:24px 12px;font-family:Helvetica,Arial,sans-serif;color:#1d1a17">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:2px solid #1d1a17;border-radius:18px">
<tr><td style="padding:22px 26px 8px;font-family:Georgia,serif;font-size:26px;font-style:italic">Two Bees Free</td></tr>
<tr><td style="padding:0 26px"><div style="height:4px;background:#f0a422;border-radius:4px"></div></td></tr>
<tr><td style="padding:20px 26px 6px"><h1 style="font-size:22px;margin:0 0 14px">${esc(sujet)}</h1><div style="font-size:16px;line-height:1.6">${paras}</div>
<p style="margin:18px 0 6px"><a href="${site}" style="display:inline-block;background:#1d1a17;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:999px">Voir la boutique</a></p></td></tr>
<tr><td style="padding:18px 26px 22px;font-size:12px;color:#5f574e">Apiculteurs récoltants · Sainte-Euphémie (01)<br>
Vous recevez ce message car vous avez demandé nos nouveautés. <a href="{{params.desabo}}" style="color:#5f574e">Se désinscrire</a></td></tr>
</table></td></tr></table></body></html>`;
}

async function brevo(env, sujet, texte, site, dest) {
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Two Bees Free", email: env.NEWSLETTER_FROM },
      subject: sujet,
      htmlContent: html(sujet, texte, site),
      messageVersions: dest.map((d) => ({ to: [{ email: d.email }], params: { desabo: d.desabo } })),
    }),
  });
  if (!r.ok) throw new Error("Brevo a refusé l'envoi (" + r.status + ") : " + (await r.text()).slice(0, 200));
}

// POST { sujet, texte, essai?: email } : envoi d'un essai à une adresse, ou à tous les inscrits
export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const b = await request.json().catch(() => ({}));
  // Envoi fait depuis la messagerie de la gérante (sans Brevo) : on note seulement l'envoi dans l'historique
  if (b.journal) {
    const sujet = clean(b.sujet, 150), texte = String(b.texte || "").slice(0, 8000).trim();
    if (sujet.length < 3) return json({ error: "Écrivez un sujet." }, 400);
    const n = Math.max(0, Math.min(100000, Math.floor(Number(b.envoyes) || 0)));
    await env.DB.prepare("INSERT INTO newsletters (sujet, texte, envoyes) VALUES (?,?,?)").bind(sujet, texte, n).run();
    return json({ ok: true });
  }
  if (!env.BREVO_API_KEY || !env.NEWSLETTER_FROM) return json({ error: "L'envoi automatique n'est pas encore configuré (Brevo)." }, 400);
  const sujet = clean(b.sujet, 150), texte = String(b.texte || "").slice(0, 8000).trim();
  if (sujet.length < 3 || texte.length < 10) return json({ error: "Écrivez un sujet et un message." }, 400);
  const site = env.SITE_URL || new URL(request.url).origin;
  try {
    if (b.essai) {
      if (!validEmail(b.essai)) return json({ error: "Adresse d'essai invalide." }, 400);
      await brevo(env, "[Essai] " + sujet, texte, site, [{ email: b.essai, desabo: site + "/api/desabonner?t=essai" }]);
      return json({ ok: true, envoyes: 1 });
    }
    const { results } = await env.DB.prepare("SELECT email, token FROM subscribers WHERE actif=1").all();
    if (!results.length) return json({ error: "Personne n'est encore inscrit." }, 400);
    for (let i = 0; i < results.length; i += 50)
      await brevo(env, sujet, texte, site, results.slice(i, i + 50).map((s) => ({ email: s.email, desabo: `${site}/api/desabonner?t=${s.token}` })));
    await env.DB.prepare("INSERT INTO newsletters (sujet, texte, envoyes) VALUES (?,?,?)").bind(sujet, texte, results.length).run();
    return json({ ok: true, envoyes: results.length });
  } catch (e) {
    return json({ error: e.message }, 502);
  }
}
