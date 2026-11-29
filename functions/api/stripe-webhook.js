// Stripe appelle cette adresse quand un paiement est validé.
// On vérifie la signature : sans le secret, personne ne peut faire passer une commande pour « payée ».
export async function onRequestPost({ request, env }) {
  const raw = await request.text();
  const sig = request.headers.get("stripe-signature") || "";
  const parts = Object.fromEntries(sig.split(",").map((kv) => kv.split("=")));
  const t = parts.t, v1 = sig.split(",").filter((x) => x.startsWith("v1=")).map((x) => x.slice(3));
  if (!t || !v1.length || !env.STRIPE_WEBHOOK_SECRET) return new Response("bad", { status: 400 });
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return new Response("old", { status: 400 });

  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.STRIPE_WEBHOOK_SECRET),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${raw}`));
  const hex = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (!v1.includes(hex)) return new Response("signature", { status: 400 });

  const event = JSON.parse(raw);
  const s = event.data?.object || {};
  const numero = s.metadata?.numero || s.client_reference_id;
  if (event.type === "checkout.session.completed" && s.payment_status === "paid" && numero) {
    await env.DB.prepare("UPDATE orders SET statut='a_preparer', paye=1 WHERE numero=? AND statut='en_attente_paiement'")
      .bind(numero).run();
  }
  if (event.type === "checkout.session.expired" && numero) {
    // Paiement abandonné : on annule et on rend le stock
    const o = await env.DB.prepare("SELECT lignes FROM orders WHERE numero=? AND statut='en_attente_paiement'").bind(numero).first();
    if (o) {
      for (const l of JSON.parse(o.lignes))
        await env.DB.prepare("UPDATE products SET stock = stock + ? WHERE id = ? AND stock IS NOT NULL").bind(l.qty, l.id).run();
      await env.DB.prepare("UPDATE orders SET statut='abandonnee' WHERE numero=?").bind(numero).run();
    }
  }
  return new Response("ok");
}
