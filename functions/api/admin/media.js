import { json, isAdmin } from "../../_util.js";

// POST (corps = vidéo) : enregistre une courte vidéo (fabrication, rucher) dans le stockage KV « PHOTOS ».
// Servie ensuite par /img/<nom>, avec la lecture par morceaux (Range) qu'exigent l'iPhone et Safari.
// 25 Mo maximum : c'est la limite d'une valeur Workers KV. Pour une vidéo plus longue, un lien YouTube (non répertorié) suffit.
const TYPES = { "video/mp4": "mp4", "video/webm": "webm", "video/quicktime": "mov" };
const MAX = 25 * 1024 * 1024;

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  if (!env.PHOTOS) return json({ error: "Stockage (KV) non configuré." }, 500);
  const type = (request.headers.get("content-type") || "").split(";")[0];
  if (!TYPES[type]) return json({ error: "Format accepté : MP4, MOV (iPhone) ou WebM." }, 400);
  if (Number(request.headers.get("content-length") || 0) > MAX) return json({ error: "Vidéo trop lourde (25 Mo maximum, environ 30 secondes). Pour plus long : lien YouTube." }, 400);
  const buf = await request.arrayBuffer();
  if (buf.byteLength > MAX) return json({ error: "Vidéo trop lourde (25 Mo maximum, environ 30 secondes). Pour plus long : lien YouTube." }, 400);
  const name = Date.now().toString(36) + "-" + crypto.getRandomValues(new Uint32Array(1))[0].toString(36) + "." + TYPES[type];
  await env.PHOTOS.put(name, buf, { metadata: { contentType: type } });
  return json({ ok: true, path: "img/" + name });
}
