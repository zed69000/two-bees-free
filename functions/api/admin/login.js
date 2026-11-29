import { json, isAdmin, logoutCookie } from "../../_util.js";

// La connexion à l'espace gérant se fait uniquement avec Google (voir google.js).
// GET : suis-je connecté(e) ? + identifiant client Google pour afficher le bouton
export async function onRequestGet({ request, env }) {
  return json({ ok: await isAdmin(request, env), google: env.GOOGLE_CLIENT_ID || null });
}

// DELETE : déconnexion
export async function onRequestDelete() {
  return json({ ok: true }, 200, { "set-cookie": logoutCookie });
}
