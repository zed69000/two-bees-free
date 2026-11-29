// Inscription à la newsletter, partagée par /api/newsletter (formulaire du site) et /api/order (case à cocher).
export const validEmail = (e) => /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]{2,}$/.test(e) && e.length <= 120;

export async function subscribe(env, email, source, ip) {
  email = String(email).trim().toLowerCase();
  if (!validEmail(email)) return false;
  const token = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");
  // Déjà inscrit(e) : on réactive simplement (quelqu'un qui s'était désinscrit et revient)
  await env.DB.prepare(
    `INSERT INTO subscribers (email, token, source, ip) VALUES (?,?,?,?)
     ON CONFLICT(email) DO UPDATE SET actif=1`
  ).bind(email, token, source, ip).run();
  return true;
}
