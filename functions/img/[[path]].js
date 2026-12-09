// Sert les photos et vidéos envoyées depuis l'espace gérant (stockage KV)
// Vidéos : réponse par morceaux (Range, code 206), sans quoi Safari et l'iPhone refusent de les lire.
export async function onRequestGet({ request, params, env }) {
  const key = (params.path || []).join("/");
  if (!env.PHOTOS || !/^[a-z0-9-]+\.(jpg|png|webp|mp4|webm|mov)$/.test(key)) return new Response("Introuvable", { status: 404 });
  const base = { "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" };
  if (/\.(mp4|webm|mov)$/.test(key)) {
    const { value, metadata } = await env.PHOTOS.getWithMetadata(key, { type: "arrayBuffer", cacheTtl: 86400 });
    if (!value) return new Response("Introuvable", { status: 404 });
    const total = value.byteLength, type = metadata?.contentType || "video/mp4";
    const m = (request.headers.get("range") || "").match(/^bytes=(\d*)-(\d*)$/);
    if (!m || (!m[1] && !m[2])) return new Response(value, { headers: { ...base, "content-type": type, "accept-ranges": "bytes", "content-length": String(total) } });
    let start = m[1] ? Number(m[1]) : Math.max(0, total - Number(m[2]));
    let end = m[1] && m[2] ? Math.min(Number(m[2]), total - 1) : total - 1;
    if (start >= total || start > end) return new Response(null, { status: 416, headers: { "content-range": `bytes */${total}` } });
    return new Response(value.slice(start, end + 1), { status: 206, headers: { ...base, "content-type": type, "accept-ranges": "bytes",
      "content-range": `bytes ${start}-${end}/${total}`, "content-length": String(end - start + 1) } });
  }
  const { value, metadata } = await env.PHOTOS.getWithMetadata(key, { type: "stream", cacheTtl: 86400 });
  if (!value) return new Response("Introuvable", { status: 404 });
  return new Response(value, { headers: { ...base, "content-type": metadata?.contentType || "application/octet-stream" } });
}
