# Two Bees Free — boutique en ligne

Site de vente de miel, pains d'épices, nougats, bonbons et bougies de Two Bees Free (Sainte-Euphémie, Ain).
Paiement **par carte en ligne (Stripe)** ou **au retrait**, au choix du client. Toutes les commandes sont regroupées dans un **espace gérant privé**.

## Comment ça marche

```
 CLIENT                           SITE (Cloudflare Pages)                       GÉRANT(E)
 ──────                           ───────────────────────                       ─────────
 index.html ── panier ──► POST /api/order ──► vérifie, recalcule les prix
                                  │           enregistre dans D1 (orders)
                    ┌─────────────┴─────────────┐
              paiement carte              paiement au retrait
                    │                             │
        page sécurisée Stripe            « Merci, c'est noté ! »
                    │                             │
   Stripe ─► /api/stripe-webhook                  │
   (signature vérifiée) → « payée »               │
                    └─────────────┬───────────────┘
                                  ▼
                      gestion.html (mot de passe) ◄──────────── commandes regroupées
                      · Commandes : à préparer, prêtes, payées    produits, prix, photos, stock
                      · Produits : prix, photos (KV) , stock       idées et demandes
                      · Idées : notes que Claude traite
```

## Pourquoi ces choix

| Choix | Raison |
|---|---|
| **Cloudflare Pages + Functions** | Gratuit à ce volume, rapide, HTTPS automatique, et Seb l'utilise déjà pour ses jeux. |
| **Stripe Checkout** | La carte est saisie chez Stripe, jamais sur notre site : pas de données bancaires à protéger, et Stripe gère 3-D Secure. Le tableau de bord Stripe garde aussi l'historique des paiements. |
| **Prix recalculés côté serveur** | Le navigateur n'envoie que des identifiants et des quantités. Personne ne peut modifier un prix dans la page pour payer moins. |
| **Webhook signé** | Une commande ne passe « payée » que si Stripe le confirme avec sa signature secrète. |
| **D1 (base SQLite)** | Les commandes, produits et idées sont au même endroit, consultables depuis l'espace gérant. |
| **Workers KV pour les photos** | La gérante envoie ses photos depuis son téléphone, sans toucher au code. Les photos sont réduites à 1600 px avant envoi. KV plutôt que R2 : R2 demande une carte bancaire même pour l’offre gratuite. |
| **Mot de passe choisi par la gérante** | À la première visite de l’espace gérant, elle entre le code d’activation (secret `SETUP_CODE`, à usage unique) et choisit son mot de passe ; elle peut le changer ensuite (onglet « Mon mot de passe »). Il est stocké haché (PBKDF2) dans D1 : personne, même Claude, ne le connaît. |
| **Connexion Google** | Bouton « Se connecter avec Google » sur l’espace gérant, si `GOOGLE_CLIENT_ID` (identifiant client OAuth « Application Web », origine `https://two-bees-free.pages.dev`) et `ADMIN_EMAILS` (adresses acceptées, séparées par des virgules) sont définis dans Cloudflare. Le jeton Google est vérifié côté serveur (`functions/api/admin/google.js`). |
| **Textes du site** | Onglet « Textes du site » de la gestion → le site s’ouvre en mode modification (`/?edition`, `public/edition.js`) : la gérante clique sur un texte encadré et le change sur place, y compris les textes de chaque fête (`public/textes.js`), le contenu du coffret et le bandeau. Seuls les textes changés sont gardés (D1, settings « textes ») ; un texte vidé reprend l’original. |
| **Rupture de stock** | Bouton « En rupture » / « Remettre en vente » sur chaque produit (stock 0 / illimité). Sur le site : « En rupture de stock », format barré. |
| **Photos améliorées par l’IA** | La gérante coche « Je veux que l’IA améliore cette photo » en envoyant une photo de produit → demande « Photo IA » dans « Idées et demandes », avec le message Musclor tout prêt (bouton Copier). Retour : `node scripts/remettre-photo.mjs <n° demande> <image>` met l’image en ligne (KV), la pose sur le produit et passe la demande à « Fait » (avant / après dans la gestion). |
| **Session par cookie HttpOnly signé** | Le mot de passe n'est jamais stocké dans le navigateur ; 8 essais ratés par heure max ; déconnexion au bout de 7 jours. |
| **Paiement au retrait conservé** | Beaucoup de clients d'un producteur local préfèrent payer sur place ; c'est aussi le plan B si Stripe n'est pas encore activé. |
| **Stock facultatif** | Petites séries pour Noël : on peut fixer un stock (le produit passe « Épuisé ») ou le laisser illimité. Une commande annulée rend le stock. |

## Mise en ligne (une fois)

```bash
npm i -g wrangler && wrangler login
wrangler d1 create two-bees-free          # copier l'id dans wrangler.toml
wrangler d1 execute two-bees-free --remote --file=schema.sql
wrangler kv namespace create two-bees-free-photos   # copier l’id dans wrangler.toml
wrangler pages project create two-bees-free --production-branch=main
wrangler pages secret put SETUP_CODE --project-name=two-bees-free         # code d’activation de l’espace gérant (lettres et chiffres)
wrangler pages deploy public --project-name=two-bees-free
```

Puis dans Cloudflare > Pages > two-bees-free > Paramètres > Liaisons, vérifier : D1 `DB` et KV `PHOTOS`.

### Activer la carte bancaire (Stripe)
1. Créer le compte sur stripe.com (SIRET et RIB demandés).
2. `wrangler pages secret put STRIPE_SECRET_KEY` (clé `sk_test_…` pour essayer, puis `sk_live_…`).
3. Stripe > Développeurs > Webhooks > ajouter `https://<votre-site>/api/stripe-webhook`, événements `checkout.session.completed` et `checkout.session.expired`.
4. `wrangler pages secret put STRIPE_WEBHOOK_SECRET` (le `whsec_…` affiché).
Tant que la clé Stripe n'est pas mise, le site propose seulement le paiement au retrait.

### Déploiement automatique (recommandé)
Il suffit d'ajouter dans GitHub (Settings > Secrets and variables > Actions) : `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` (et plus tard `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`). Au premier lancement, le workflow crée lui-même la base D1, le stockage photos KV et le projet Pages, puis déploie. Ensuite, chaque `git push` sur `main` redéploie.

Pourquoi : les clés restent dans les secrets GitHub, chiffrés, jamais dans le code ni dans une conversation.

### Mot de passe oublié
Effacer l’ancien, puis donner un nouveau code d’activation :
```bash
wrangler d1 execute two-bees-free --remote --command "DELETE FROM settings WHERE k IN ('admin_hash','session_key')"
wrangler pages secret put SETUP_CODE --project-name=two-bees-free
```
La page gestion repropose alors « Première connexion ».

## Au quotidien
- **Gérant(e)** : `https://<votre-site>/gestion.html` (lien « Espace gérant » en bas du site). Produits et prix, photos, stock, commandes, idées.
- **Fête mise en avant** (onglet Produits) : Noël, Saint-Valentin, Pâques, fête des mères, fête des pères, nouvelle récolte ou miel de saison. En « Automatique », le site suit le calendrier. Les textes, photos (`public/photos/coffret-*.jpg`, `hero*.jpg`) et animations de chaque fête sont dans l’objet `FETES` de `public/index.html`.
- **Claude** lit les idées en attente :
  `wrangler d1 execute two-bees-free --remote --command "SELECT * FROM notes WHERE statut!='fait'"`

## À compléter avant d'ouvrir
- Vrais prix et produits (depuis l'espace gérant).
- `public/mentions.html` : nom, adresse, SIRET, TVA.
- Photos des produits.
