import { json, isAdmin, clean } from "../../_util.js";

// Boîte à idées : pistes d'amélioration, où sont les photos, demandes pour Claude.
// Claude les lit avec : npx wrangler d1 execute two-bees-free --remote --command "SELECT * FROM notes WHERE statut!='fait'"
// photo_ia : la gérante a coché « Je veux que l’IA améliore cette photo » en envoyant une photo de produit
const TYPES = ["amelioration", "photos", "photo_ia", "bug", "autre"];

export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const { results } = await env.DB.prepare("SELECT * FROM notes ORDER BY statut='fait', created_at DESC LIMIT 500").all();
  return json({ notes: results });
}

// POST { texte, type } : nouvelle note — ou { id, statut } : changer son état
export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const b = await request.json().catch(() => ({}));
  // Photo IA « à valider » (scripts/remettre-photo.mjs) : la gérante regarde l'avant / après.
  // valider : la photo améliorée devient celle du produit et la demande disparaît.
  // refaire : la demande repart vers l'IA avec ce qui ne va pas (l'essai raté est oublié).
  if (b.id && (b.action === "valider" || b.action === "refaire")) {
    const n = await env.DB.prepare("SELECT * FROM notes WHERE id=? AND type='photo_ia'").bind(Number(b.id)).first();
    if (!n || !n.reponse) return json({ error: "Rien à valider pour cette demande." }, 400);
    if (b.action === "valider") {
      await env.DB.batch([
        env.DB.prepare("UPDATE products SET img=? WHERE id=?").bind(n.reponse, n.produit),
        env.DB.prepare("DELETE FROM notes WHERE id=?").bind(n.id),
      ]);
      return json({ ok: true });
    }
    const quoi = clean(b.texte, 500);
    if (quoi.length < 3) return json({ error: "Dites ce qui ne va pas, pour que l’IA le corrige." }, 400);
    await env.DB.prepare("UPDATE notes SET statut='nouveau', reponse=NULL, texte=? WHERE id=?")
      .bind(clean(`${n.texte || ""}\nÀ refaire : ${quoi}`.trim(), 1500), n.id).run();
    return json({ ok: true });
  }
  if (b.id) {
    if (!["nouveau", "en_cours", "a_valider", "fait"].includes(b.statut)) return json({ error: "État invalide." }, 400);
    await env.DB.prepare("UPDATE notes SET statut=? WHERE id=?").bind(b.statut, Number(b.id)).run();
    return json({ ok: true });
  }
  const type = TYPES.includes(b.type) ? b.type : "autre";
  if (type === "photo_ia") {
    const img = String(b.img || "");
    if (!/^(photos|img)\/[a-zA-Z0-9._\/-]+$/.test(img)) return json({ error: "Photo invalide." }, 400);
    await env.DB.prepare("INSERT INTO notes (type, texte, img, produit) VALUES (?,?,?,?)")
      .bind(type, clean(b.texte, 1000), img, clean(b.produit, 24) || null).run();
    return json({ ok: true });
  }
  const texte = clean(b.texte, 3000);
  if (texte.length < 3) return json({ error: "Écrivez votre idée." }, 400);
  await env.DB.prepare("INSERT INTO notes (type, texte) VALUES (?,?)").bind(type, texte).run();
  return json({ ok: true });
}

// DELETE ?id= : supprimer une demande (bouton « Supprimer la demande » de la gestion)
export async function onRequestDelete({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const id = Number(new URL(request.url).searchParams.get("id"));
  await env.DB.prepare("DELETE FROM notes WHERE id=?").bind(id).run();
  return json({ ok: true });
}
