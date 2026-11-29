// Sert les photos envoyées depuis l'espace gérant (stockage R2)
export async function onRequestGet({ params, env }) {
  const key = (params.path || []).join("/");
  if (!env.PHOTOS || !/^[a-z0-9-]+\.(jpg|png|webp)$/.test(key)) return new Response("Introuvable", { status: 404 });
  const obj = await env.PHOTOS.get(key);
  if (!obj) return new Response("Introuvable", { status: 404 });
  const h = new Headers();
  obj.writeHttpMetadata(h);
  h.set("x-content-type-options", "nosniff");
  return new Response(obj.body, { headers: h });
}
