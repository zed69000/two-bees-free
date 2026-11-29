// En-têtes de sécurité sur toutes les pages
export async function onRequest({ next, request }) {
  const res = await next();
  const r = new Response(res.body, res);
  r.headers.set("x-content-type-options", "nosniff");
  r.headers.set("referrer-policy", "strict-origin-when-cross-origin");
  r.headers.set("x-frame-options", "DENY");
  r.headers.set("strict-transport-security", "max-age=31536000");
  r.headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
  if (new URL(request.url).pathname.startsWith("/gestion")) r.headers.set("x-robots-tag", "noindex, nofollow");
  return r;
}
