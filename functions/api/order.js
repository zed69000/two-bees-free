import { RETRAIT } from "../_catalog.js";
import { json, clean, ensureProducts } from "../_util.js";
import { subscribe } from "../_newsletter.js";
import { getLivraison, calculEnvoi, poidsEstime, ensureLivraison, MODE_RELAIS, PAYS } from "../_livraison.js";

// POST /api/order
// Corps : { items:{id:qty}, nom, tel, email, mode, mot, paiement:"carte"|"retrait", site:"" (piège à robots) }
export async function onRequestPost({ request, env }) {
  let body;
  try {
    if (Number(request.headers.get("content-length") || 0) > 10000) throw 0;
    body = await request.json();
  } catch {
    return json({ error: "Requête invalide." }, 400);
  }

  // Piège à robots : champ caché que seuls les robots remplissent
  if (body.site) return json({ ok: true, numero: "—" });

  const nom = clean(body.nom, 80);
  const tel = clean(body.tel, 30);
  const email = clean(body.email, 120);
  const mot = clean(body.mot, 500);
  const envoi = body.mode === MODE_RELAIS;
  const mode = envoi ? MODE_RELAIS : RETRAIT.includes(body.mode) ? body.mode : RETRAIT[0];
  // Envoi en colis : carte en ligne, ou virement / paiement mobile avant l'envoi (pas de paiement « au retrait »)
  const paiement = body.paiement === "carte" ? "carte" : envoi ? "virement" : "retrait";

  if (nom.length < 2) return json({ error: "Merci d'indiquer votre nom." }, 400);
  if (!/^[+0-9 .()-]{8,20}$/.test(tel)) return json({ error: "Numéro de téléphone invalide." }, 400);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "E-mail invalide." }, 400);

  // Recalcul côté serveur : on ignore tout prix venu du navigateur
  await ensureProducts(env);
  await ensureLivraison(env);
  const { results: PRODUCTS } = await env.DB.prepare("SELECT id,c,n,w,p,stock,poids FROM products WHERE actif=1").all();
  const lignes = [];
  for (const [id, q] of Object.entries(body.items || {}).slice(0, 40)) {
    const p = PRODUCTS.find((x) => x.id === id);
    const qty = Math.floor(Number(q));
    if (!p || !(qty >= 1 && qty <= 50)) continue;
    lignes.push({ id, nom: p.n, format: p.w, prix: p.p, qty, poids: poidsEstime(p) });
  }
  if (!lignes.length) return json({ error: "Votre panier est vide." }, 400);
  if (lignes.length > 30) return json({ error: "Panier trop grand." }, 400);
  // Envoi en point relais : minimum, poids, frais (recalculés ici, jamais repris du navigateur)
  let port = 0, expedition = null;
  if (envoi) {
    const cfg = await getLivraison(env);
    const pays = PAYS[body.pays] ? body.pays : "FR";
    const c = calculEnvoi(cfg, lignes, pays);
    if (!cfg.actif || c.horsZone) return json({ error: "L'envoi en point relais n'est pas disponible pour le moment." }, 400);
    if (c.manque) return json({ error: `L'envoi en point relais est possible dès ${(cfg.minimum / 100).toFixed(2).replace(".", ",")} € d'achats (il manque ${(c.manque / 100).toFixed(2).replace(".", ",")} €).` }, 400);
    if (c.tropLourd) return json({ error: "Ce colis est trop lourd pour un point relais : appelez-nous, on trouvera une solution." }, 400);
    const cp = clean(body.cp, 10), ville = clean(body.ville, 60), relais = clean(body.relais, 220);
    if (!PAYS[pays].cp.test(cp)) return json({ error: pays === "FR" ? "Indiquez votre code postal (5 chiffres)." : "Indiquez votre code postal." }, 400);
    if (ville.length < 2) return json({ error: "Indiquez votre ville." }, 400);
    port = c.port;
    // point relais choisi sur la carte : gardé en détail pour créer l'étiquette Mondial Relay depuis la gestion
    const ri = body.relaisInfo && typeof body.relaisInfo === "object" ? body.relaisInfo : null;
    const pr = ri && /^\d{5,6}$/.test(String(ri.id)) ? { id: String(ri.id), nom: clean(ri.nom, 60), adresse: clean(ri.adresse, 60), cp: clean(ri.cp, 10), ville: clean(ri.ville, 40), pays: PAYS[ri.pays] ? ri.pays : pays } : null;
    expedition = JSON.stringify({ pays, cp, ville, relais, ...(pr ? { pr } : {}), poids: c.poids, offert: c.offert, cout: c.cout });
  }
  const total = lignes.reduce((s, l) => s + l.prix * l.qty, 0) + port;

  // Limite simple anti-abus : 5 commandes par heure et par adresse IP
  const ip = request.headers.get("cf-connecting-ip") || "?";
  const recent = await env.DB.prepare(
    "SELECT COUNT(*) n FROM orders WHERE ip = ? AND created_at > datetime('now','-1 hour')"
  ).bind(ip).first();
  if (recent && recent.n >= 5) return json({ error: "Trop de commandes d'un coup, appelez-nous directement." }, 429);

  // Stock (si renseigné dans la table stock)
  for (const l of lignes) {
    const s = PRODUCTS.find((x) => x.id === l.id);
    if (s.stock !== null && s.stock < l.qty) return json({ error: `Plus assez de stock pour « ${l.nom} » (reste ${Math.max(0, s.stock)}).` }, 409);
  }

  const numero = "TBF-" + new Date().toISOString().slice(2, 10).replace(/-/g, "") + "-" +
    crypto.getRandomValues(new Uint32Array(1))[0].toString(36).slice(0, 4).toUpperCase();

  if (paiement === "carte" && !env.STRIPE_SECRET_KEY)
    return json({ error: "Le paiement par carte n'est pas encore activé. Choisissez le paiement au retrait." }, 400);

  const statut = paiement === "carte" ? "en_attente_paiement" : "a_preparer";
  // langue du client (site traduit) : montrée dans la gestion, et utilisée pour la page de paiement Stripe
  const lang = ["en", "de", "it", "es"].includes(body.lang) ? body.lang : "fr";
  await env.DB.prepare(
    `INSERT INTO orders (numero, nom, tel, email, mode, mot, paiement, statut, total, lignes, ip, port, expedition, lang)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`
  ).bind(numero, nom, tel, email, mode, mot, paiement, statut, total, JSON.stringify(lignes), ip, port, expedition, lang).run();

  // Minimisation des données (RGPD), à chaque nouvelle commande :
  // - l'adresse IP ne sert qu'à freiner les abus (5 commandes / heure) : effacée au bout de 2 jours ;
  // - les coordonnées des commandes terminées sont anonymisées 3 ans après (produits et montants gardés pour les comptes).
  await env.DB.batch([
    env.DB.prepare("UPDATE orders SET ip=NULL WHERE ip IS NOT NULL AND created_at < datetime('now','-2 days')"),
    env.DB.prepare("UPDATE subscribers SET ip=NULL WHERE ip IS NOT NULL AND created_at < datetime('now','-2 days')"),
    env.DB.prepare(`UPDATE orders SET nom='(anonymisé)', tel='', email=NULL, mot=NULL
      WHERE created_at < datetime('now','-3 years') AND nom!='(anonymisé)'
      AND statut IN ('recuperee','annulee','abandonnee','erreur_paiement')`),
  ]).catch(() => {});

  // Clients : l'e-mail donné en commandant sert aussi à la newsletter, sauf si la case
  // « Je ne souhaite pas les recevoir » est cochée (« soft opt-in » autorisé par la CNIL pour les clients :
  // information au moment de la commande, refus possible tout de suite et dans chaque e-mail)
  if (email && body.newsletter !== false) await subscribe(env, email, "commande", ip).catch(() => {});

  // Le stock est réservé tout de suite (rendu si la commande est annulée depuis l'admin)
  for (const l of lignes)
    await env.DB.prepare("UPDATE products SET stock = stock - ? WHERE id = ? AND stock IS NOT NULL").bind(l.qty, l.id).run();

  if (paiement !== "carte") return json({ ok: true, numero, total, port, paiement });

  // Paiement carte : session Stripe Checkout (la carte est saisie chez Stripe, jamais sur notre site)
  const origin = env.SITE_URL || new URL(request.url).origin;
  const f = new URLSearchParams();
  f.set("mode", "payment");
  f.set("success_url", `${origin}/merci.html?n=${numero}${lang !== "fr" ? "&lang=" + lang : ""}`);
  f.set("cancel_url", `${origin}/?annule=${numero}`);
  f.set("client_reference_id", numero);
  f.set("metadata[numero]", numero);
  f.set("locale", lang);
  if (email) f.set("customer_email", email);
  lignes.forEach((l, i) => {
    f.set(`line_items[${i}][quantity]`, l.qty);
    f.set(`line_items[${i}][price_data][currency]`, "eur");
    f.set(`line_items[${i}][price_data][unit_amount]`, l.prix);
    f.set(`line_items[${i}][price_data][product_data][name]`, `${l.nom} (${l.format})`);
  });
  if (port > 0) {
    const i = lignes.length;
    f.set(`line_items[${i}][quantity]`, 1);
    f.set(`line_items[${i}][price_data][currency]`, "eur");
    f.set(`line_items[${i}][price_data][unit_amount]`, port);
    f.set(`line_items[${i}][price_data][product_data][name]`, "Envoi en point relais");
  }
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, "content-type": "application/x-www-form-urlencoded" },
    body: f,
  });
  const s = await r.json();
  if (!r.ok || !s.url) {
    await env.DB.prepare("UPDATE orders SET statut='erreur_paiement' WHERE numero=?").bind(numero).run();
    return json({ error: "Le paiement n'a pas pu démarrer. Réessayez ou choisissez le paiement au retrait." }, 502);
  }
  await env.DB.prepare("UPDATE orders SET stripe_session=? WHERE numero=?").bind(s.id, numero).run();
  return json({ ok: true, numero, total, url: s.url });
}
