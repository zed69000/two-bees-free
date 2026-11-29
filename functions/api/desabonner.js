// GET /api/desabonner?t=<jeton> : lien « Se désinscrire » de chaque newsletter (un clic, sans compte)
const page = (titre, texte) => new Response(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${titre}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fffdf8;font:17px/1.6 system-ui,sans-serif;color:#1d1a17;padding:20px;box-sizing:border-box}.c{background:#fff;border:2px solid #1d1a17;border-radius:20px;padding:28px;max-width:440px;text-align:center}h1{font-size:24px;margin:0 0 8px}a{display:inline-block;margin-top:12px;color:#1d1a17;font-weight:700}</style></head>
<body><div class="c"><h1>${titre}</h1><p>${texte}</p><a href="/">Retour à la boutique</a></div></body></html>`, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });

export async function onRequestGet({ request, env }) {
  const t = new URL(request.url).searchParams.get("t") || "";
  if (!/^[0-9a-f]{32}$/.test(t)) return page("Lien invalide", "Ce lien de désinscription n'est pas valide.");
  const r = await env.DB.prepare("UPDATE subscribers SET actif=0 WHERE token=?").bind(t).run();
  if (!r.meta || !r.meta.changes) return page("Lien invalide", "Ce lien de désinscription n'est pas valide.");
  return page("C'est fait", "Vous ne recevrez plus nos nouveautés. Merci de nous avoir suivis, et à bientôt peut-être !");
}
