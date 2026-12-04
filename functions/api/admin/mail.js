import { json, isAdmin, clean } from "../../_util.js";

// Envoi direct d'un e-mail à un client (RIB, paiement reçu, colis envoyé, annulation), depuis l'adresse pro.
// Passe par Brevo, comme la newsletter : secrets BREVO_API_KEY et NEWSLETTER_FROM (adresse validée dans Brevo).
// Le destinataire est toujours lu dans la commande (jamais pris dans la requête) : la gestion ne peut écrire
// qu'aux clients qui ont passé commande.

export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const actif = !!(env.BREVO_API_KEY && env.NEWSLETTER_FROM);
  return json({ actif, from: actif ? env.NEWSLETTER_FROM : null });
}

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  if (!env.BREVO_API_KEY || !env.NEWSLETTER_FROM) return json({ error: "L'envoi direct n'est pas encore configuré (Brevo)." }, 400);
  const b = await request.json().catch(() => ({}));
  const o = await env.DB.prepare("SELECT nom, email FROM orders WHERE numero=?").bind(String(b.numero || "")).first();
  if (!o) return json({ error: "Commande introuvable." }, 404);
  if (!o.email) return json({ error: "Ce client n'a pas laissé d'e-mail." }, 400);
  const sujet = clean(b.sujet, 150), texte = String(b.texte || "").slice(0, 5000), html = String(b.html || "").slice(0, 60000);
  if (!sujet || !texte || !html) return json({ error: "Message vide." }, 400);
  const r = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: "Two Bees Free", email: env.NEWSLETTER_FROM },
      replyTo: { email: env.NEWSLETTER_FROM, name: "Two Bees Free" },
      to: [{ email: o.email, name: clean(o.nom, 80) }],
      subject: sujet,
      htmlContent: `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body style="margin:0">${html}</body></html>`,
      textContent: texte,
    }),
  });
  if (!r.ok) return json({ error: "Brevo a refusé l'envoi (" + r.status + ")." }, 502);
  return json({ ok: true, a: o.email });
}
