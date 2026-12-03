// En-têtes de sécurité sur toutes les pages.
// La politique de contenu (CSP) n'autorise que les sources dont le site a besoin : le site lui-même,
// les polices Google, et la connexion Google de l'espace gérant. Un script injecté depuis un autre site
// (par exemple pour lire ce qu'un client tape dans le formulaire de commande) est bloqué par le navigateur.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://accounts.google.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.googleusercontent.com",
  "connect-src 'self' https://accounts.google.com",
  "frame-src https://accounts.google.com",
  "form-action 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "upgrade-insecure-requests",
].join("; ");

export async function onRequest({ next, request }) {
  const res = await next();
  const r = new Response(res.body, res);
  r.headers.set("x-content-type-options", "nosniff");
  r.headers.set("referrer-policy", "strict-origin-when-cross-origin");
  r.headers.set("x-frame-options", "DENY");
  r.headers.set("strict-transport-security", "max-age=31536000; includeSubDomains");
  r.headers.set("permissions-policy", "camera=(), microphone=(), geolocation=(), payment=()");
  r.headers.set("cross-origin-opener-policy", "same-origin-allow-popups");
  if ((r.headers.get("content-type") || "").includes("text/html")) r.headers.set("content-security-policy", CSP);
  const path = new URL(request.url).pathname;
  if (path.startsWith("/gestion") || path.startsWith("/api/")) r.headers.set("x-robots-tag", "noindex, nofollow");
  if (path.startsWith("/api/")) r.headers.set("cache-control", "no-store");
  return r;
}
