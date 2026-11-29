// Sert les photos envoyées depuis l'espace gérant (stockage KV)
export async function onRequestGet({ params, env }) {
  const key = (params.path || []).join("/");
  if (!env.PHOTOS || !/^[a-z0-9-]+\.(jpg|png|webp)$/.test(key)) return new Response("Introuvable", { status: 404 });
  const { value, metadata } = await env.PHOTOS.getWithMetadata(key, { type: "stream", cacheTtl: 86400 });
  if (!value) return new Response("Introuvable", { status: 404 });
  return new Response(value, { headers: {
    "content-type": metadata?.contentType || "application/octet-stream",
    "cache-control": "public, max-age=31536000, immutable",
    "x-content-type-options": "nosniff",
  } });
}
