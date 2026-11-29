import { json, isAdmin } from "../../_util.js";

// POST (corps = image) : enregistre une photo dans le stockage R2 « PHOTOS ».
// Les photos sont ensuite servies par /img/<nom> (voir functions/img/[[path]].js).
const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  if (!env.PHOTOS) return json({ error: "Stockage photos (R2) non configuré." }, 500);
  const type = (request.headers.get("content-type") || "").split(";")[0];
  if (!TYPES[type]) return json({ error: "Format accepté : JPG, PNG ou WebP." }, 400);
  const buf = await request.arrayBuffer();
  if (buf.byteLength > 6 * 1024 * 1024) return json({ error: "Photo trop lourde (6 Mo maximum)." }, 400);
  const name = Date.now().toString(36) + "-" + crypto.getRandomValues(new Uint32Array(1))[0].toString(36) + "." + TYPES[type];
  await env.PHOTOS.put(name, buf, { httpMetadata: { contentType: type, cacheControl: "public, max-age=31536000, immutable" } });
  return json({ ok: true, path: "img/" + name });
}
