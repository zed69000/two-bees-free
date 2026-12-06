import { json, isAdmin, clean } from "../../_util.js";
import { PAYS } from "../../_livraison.js";

// ÉTIQUETTE MONDIAL RELAY, créée depuis la gestion (API V2 « Shipment », la seule ouverte aux nouveaux comptes).
//
//   commande (point relais choisi) ──► bouton « Créer l'étiquette »
//        ──► XML envoyé à Mondial Relay (expéditeur, client, n° du point relais, poids)
//        ◄── n° d'expédition + lien du PDF de l'étiquette
//        ──► gardés dans la commande : « Imprimer » et lien de suivi dans le message au client
//
// Pourquoi ici et pas sur le site Mondial Relay : rien à recopier (nom, téléphone, point relais, poids sont déjà
// dans la commande), donc pas d'erreur de saisie, et le n° de suivi part tout seul dans le message au client.
// Identifiants : secrets Cloudflare MR_API_LOGIN, MR_API_PASSWORD, MR_API_CUSTOMER (code client « BDTEST » = test).
// Adresse de l'expéditeur : réglée dans la gestion (table settings, clé « expediteur »).

const xml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c]);
const unxml = (s) => String(s ?? "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const coupe = (s, n) => clean(s, 200).normalize("NFC").slice(0, n);
const tel = (t) => String(t || "").replace(/[^+0-9]/g, "").slice(0, 20);
const FORMATS = ["A4", "A5", "10x15"];

async function getExpediteur(env) {
  const r = await env.DB.prepare("SELECT v FROM settings WHERE k='expediteur'").first().catch(() => null);
  try { return r ? JSON.parse(r.v) : null; } catch { return null; }
}
const pretAEnvoyer = (env) => !!(env.MR_API_LOGIN && env.MR_API_PASSWORD && env.MR_API_CUSTOMER);

export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  return json({ actif: pretAEnvoyer(env), test: env.MR_API_CUSTOMER === "BDTEST", expediteur: await getExpediteur(env) });
}

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return json({ error: "Non connecté(e)." }, 401);
  const b = await request.json().catch(() => ({}));

  // 1) Enregistrer l'adresse de l'expéditeur
  if (b.expediteur) {
    const e = b.expediteur;
    const exp = { nom: coupe(e.nom, 30), rue: coupe(e.rue, 40), cp: coupe(e.cp, 10), ville: coupe(e.ville, 30), tel: tel(e.tel), email: coupe(e.email, 70), format: FORMATS.includes(e.format) ? e.format : "A4" };
    if (exp.nom.length < 2 || exp.rue.length < 3 || !/^\d{5}$/.test(exp.cp) || exp.ville.length < 2) return json({ error: "Indique le nom, la rue, le code postal (5 chiffres) et la ville de l'expéditeur." }, 400);
    if (!/^((00|\+)33|0)[1-9]\d{8}$/.test(exp.tel)) return json({ error: "Téléphone de l'expéditeur invalide." }, 400);
    await env.DB.prepare("INSERT INTO settings (k,v) VALUES ('expediteur',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(JSON.stringify(exp)).run();
    return json({ ok: true, expediteur: exp });
  }

  // 2) Créer l'étiquette d'une commande
  if (!pretAEnvoyer(env)) return json({ error: "Les étiquettes ne sont pas encore activées : il manque les identifiants Mondial Relay (API V2)." }, 400);
  const exp = await getExpediteur(env);
  if (!exp) return json({ error: "Renseigne d'abord l'adresse de l'expéditeur (carte « Étiquettes Mondial Relay »)." }, 400);
  const o = await env.DB.prepare("SELECT numero, nom, tel, email, statut, expedition FROM orders WHERE numero=?").bind(String(b.numero || "")).first();
  if (!o) return json({ error: "Commande introuvable." }, 404);
  if (["annulee", "abandonnee", "erreur_paiement"].includes(o.statut)) return json({ error: "Commande annulée : pas d'étiquette." }, 400);
  let ex; try { ex = JSON.parse(o.expedition || "null"); } catch { ex = null; }
  if (!ex) return json({ error: "Cette commande n'est pas un envoi en point relais." }, 400);
  if (ex.etiquette && !b.refaire) return json({ ok: true, etiquette: ex.etiquette });

  const pays = PAYS[ex.pays] ? ex.pays : "FR";
  const pr = ex.pr || {};
  const id = String(b.relaisId || pr.id || (String(ex.relais || "").match(/n°\s*(\d{5,6})/) || [])[1] || "").trim();
  if (!/^\d{5,6}$/.test(id)) return json({ error: "Point relais inconnu : indique son numéro (6 chiffres, visible sur la carte Mondial Relay)." }, 400);
  const poids = Math.max(10, Math.round(Number(b.poids) || ex.poids || 1000));
  const [prenom, ...reste] = clean(o.nom, 60).split(/\s+/);
  const nomFamille = reste.join(" ") || prenom;

  const corps = `<?xml version="1.0" encoding="utf-8"?>
<ShipmentCreationRequest xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns="http://www.example.org/Request">
 <Context><Login>${xml(env.MR_API_LOGIN)}</Login><Password>${xml(env.MR_API_PASSWORD)}</Password><CustomerId>${xml(env.MR_API_CUSTOMER)}</CustomerId><Culture>fr-FR</Culture><VersionAPI>1.0</VersionAPI></Context>
 <OutputOptions><OutputFormat>${xml(exp.format || "A4")}</OutputFormat><OutputType>PdfUrl</OutputType></OutputOptions>
 <ShipmentsList><Shipment>
  <OrderNo>${xml(o.numero.replace(/[^A-Z0-9-]/gi, "").slice(-15))}</OrderNo><CustomerNo></CustomerNo><ParcelCount>1</ParcelCount>
  <DeliveryMode Mode="24R" Location="${xml(pays + "-" + id)}"/>
  <CollectionMode Mode="REL" Location=""/>
  <Parcels><Parcel><Content>Miel et produits de la ruche</Content><Weight Value="${poids}" Unit="gr"/></Parcel></Parcels>
  <DeliveryInstruction></DeliveryInstruction>
  <Sender><Address><Title></Title><Firstname></Firstname><Lastname>${xml(coupe(exp.nom, 30))}</Lastname><Streetname>${xml(coupe(exp.rue, 40))}</Streetname><HouseNo></HouseNo><CountryCode>FR</CountryCode><PostCode>${xml(exp.cp)}</PostCode><City>${xml(coupe(exp.ville, 30))}</City><AddressAdd1></AddressAdd1><AddressAdd2></AddressAdd2><AddressAdd3></AddressAdd3><PhoneNo>${xml(exp.tel)}</PhoneNo><MobileNo></MobileNo><Email>${xml(exp.email)}</Email></Address></Sender>
  <Recipient><Address><Title></Title><Firstname>${xml(coupe(prenom, 15))}</Firstname><Lastname>${xml(coupe(nomFamille, 15))}</Lastname><Streetname>${xml(coupe(pr.adresse || "Point Relais " + id, 40))}</Streetname><HouseNo></HouseNo><CountryCode>${pays}</CountryCode><PostCode>${xml(coupe(pr.cp || ex.cp, 10))}</PostCode><City>${xml(coupe(pr.ville || ex.ville, 30))}</City><AddressAdd1></AddressAdd1><AddressAdd2></AddressAdd2><AddressAdd3></AddressAdd3><PhoneNo></PhoneNo><MobileNo>${xml(tel(o.tel))}</MobileNo><Email>${xml(coupe(o.email, 70))}</Email></Address></Recipient>
 </Shipment></ShipmentsList>
</ShipmentCreationRequest>`;

  const url = env.MR_API_CUSTOMER === "BDTEST" ? "https://connect-api-sandbox.mondialrelay.com/api/shipment" : "https://connect-api.mondialrelay.com/api/shipment";
  let texte;
  try {
    const r = await fetch(url, { method: "POST", headers: { "content-type": "text/xml; charset=utf-8", accept: "application/xml" }, body: corps });
    texte = await r.text();
  } catch (e) {
    return json({ error: "Mondial Relay ne répond pas pour le moment, réessaie dans quelques minutes." }, 502);
  }
  const res = lireReponse(texte);
  if (res.erreurs.length || !res.numero || !res.pdf) {
    return json({ error: "Mondial Relay a refusé l'étiquette : " + (res.erreurs.map((e) => `${e.message} (${e.code})`).join(" · ") || "réponse inattendue") }, 502);
  }
  const etiquette = { num: res.numero, pdf: res.pdf, relais: id, poids, date: new Date().toISOString().slice(0, 16).replace("T", " ") };
  ex.etiquette = etiquette;
  await env.DB.prepare("UPDATE orders SET expedition=? WHERE numero=?").bind(JSON.stringify(ex), o.numero).run();
  return json({ ok: true, etiquette });
}

// Réponse XML de Mondial Relay → { numero, pdf, erreurs } (lecture simple, sans dépendance)
export function lireReponse(t) {
  const erreurs = [];
  for (const m of String(t || "").matchAll(/<Status\b([^>]*)\/?>/gi)) {
    const a = (n) => unxml(((m[1].match(new RegExp(n + '="([^"]*)"', "i")) || [])[1]) || "");
    if (/error/i.test(a("Level"))) erreurs.push({ code: a("Code"), message: a("Message") });
  }
  const numero = (String(t).match(/ShipmentNumber="(\d+)"/i) || [])[1] || "";
  const pdf = unxml(((String(t).match(/<Output>([\s\S]*?)<\/Output>/i) || [])[1] || "").trim());
  return { numero, pdf: /^https:\/\//.test(pdf) ? pdf : "", erreurs };
}
