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
                      gestion.html (Google)      ◄──────────── commandes regroupées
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
| **Connexion Google uniquement** | Pas de mot de passe à retenir, à se faire voler ou à oublier : on se connecte avec son compte Google, qui a déjà sa propre sécurité (double authentification). Seules les adresses de `ADMIN_EMAILS` (séparées par des virgules) entrent. Le jeton Google est vérifié côté serveur (signature, émetteur, client, expiration) dans `functions/api/admin/google.js`. Configuration : `GOOGLE_CLIENT_ID` (identifiant client OAuth « Application Web », origine `https://two-bees-free.pages.dev`) et `ADMIN_EMAILS` dans Cloudflare. |
| **Textes du site** | Onglet « Textes du site » de la gestion → le site s’ouvre en mode modification (`/?edition`, `public/edition.js`) : la gérante clique sur un texte encadré et le change sur place, y compris les textes de chaque fête (`public/textes.js`), le contenu du coffret et le bandeau. Seuls les textes changés sont gardés (D1, settings « textes ») ; un texte vidé reprend l’original. |
| **Rupture de stock** | Bouton « En rupture » / « Remettre en vente » sur chaque produit (stock 0 / illimité). Sur le site : « En rupture de stock », format barré. |
| **Photos améliorées par l’IA** | La gérante coche « Je veux que l’IA améliore cette photo » en envoyant une photo de produit → demande « Photo IA » dans « Idées et demandes », avec le message Musclor tout prêt (bouton Copier). Retour : `node scripts/remettre-photo.mjs <n° demande> <image>` met l’image en ligne (KV), la pose sur le produit et passe la demande à « Fait » (avant / après dans la gestion). |
| **Session par cookie HttpOnly signé** | Après la connexion Google, une session de 7 jours est gardée dans un cookie que le JavaScript de la page ne peut pas lire. La clé de signature est tirée au hasard et gardée dans D1. |
| **Paiement au retrait conservé** | Beaucoup de clients d'un producteur local préfèrent payer sur place ; c'est aussi le plan B si Stripe n'est pas encore activé. |
| **Stock facultatif** | Petites séries pour Noël : on peut fixer un stock (le produit passe « Épuisé ») ou le laisser illimité. Une commande annulée rend le stock. |

## Mise en ligne (une fois)

```bash
npm i -g wrangler && wrangler login
wrangler d1 create two-bees-free          # copier l'id dans wrangler.toml
wrangler d1 execute two-bees-free --remote --file=schema.sql
wrangler kv namespace create two-bees-free-photos   # copier l’id dans wrangler.toml
wrangler pages project create two-bees-free --production-branch=main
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

### Ajouter ou retirer une personne
Modifier `ADMIN_EMAILS` dans Cloudflare (Pages > two-bees-free > Paramètres > Variables), puis redéployer.
Pour déconnecter tout le monde d’un coup :
```bash
wrangler d1 execute two-bees-free --remote --command "DELETE FROM settings WHERE k='session_key'"
```

## Sécurité des données clients

```
Client ──HTTPS (chiffré)──► Cloudflare ──► fonction /api/order ──► base D1 (chiffrée sur disque)
   │                          │  CSP : seuls le site, les polices        │  coordonnées lisibles seulement
   │                          │  et Google sont autorisés                │  dans l'espace gérant (Google)
   └── carte bancaire ──► Stripe (jamais chez nous)                      └── IP effacée à 2 jours,
                                                                             coordonnées anonymisées à 3 ans
```

| Protection | Raison |
|---|---|
| **HTTPS partout** (HSTS) | Personne entre le client et le site ne peut lire ou modifier ce qu'il tape. |
| **Politique de contenu (CSP)** dans `functions/_middleware.js` | Le navigateur refuse tout script venu d'un autre site : un script piégé ne peut pas espionner le formulaire. |
| **Tout ce que tapent les clients est affiché comme du texte** (fonction `esc`) | Un nom piégé ne peut pas devenir du code dans l'espace gérant. |
| **Base D1 chiffrée sur disque** (Cloudflare, AES-256) | Même un accès aux disques ne donne pas les données. |
| **Accès gérant par Google uniquement**, cookie de session HttpOnly | Pas de mot de passe à voler ; la session n'est pas lisible par un script. |
| **Limites anti-abus** (5 commandes / heure / IP, piège à robots) | Évite le remplissage de la base par des robots. |
| **Minimisation** : IP effacée à 2 jours, coordonnées anonymisées 3 ans après la commande | Le RGPD demande de ne garder que le nécessaire, le temps nécessaire. Produits et montants restent pour la comptabilité. |

## Envoi en point relais

```
panier ─► poids = Σ (poids du produit × quantité) + emballage (300 g)
       ─► sous-total < minimum (30 €) ?  → envoi refusé, « il manque X € »
       ─► sous-total ≥ seuil (70 €)  ?   → port offert (le coût réel sort de la poche du producteur)
       ─► sinon : tranche de la grille → frais payés par le client
serveur ─► refait tout le calcul (functions/_livraison.js) et note le coût réel du colis
gestion ─► ventes, port payé, coût réel, « de ta poche », gain net
```

| Choix | Raison |
|---|---|
| **Point relais Mondial Relay** | Le moins cher en France pour un particulier (5,99 € ≤ 1 kg, 7,99 € ≤ 2 kg, 15,99 € ≤ 5 et 10 kg en 2026). |
| **Poids par produit** (champ « Poids pour l'envoi », sinon estimé : pot en verre compris) | Le miel est lourd : 4 pots de 500 g font déjà 3,4 kg, dans la tranche à 16,90 €. Un forfait unique ferait perdre de l'argent. |
| **Minimum 30 €** | En dessous, le port dépasserait le tiers du panier. |
| **Offert dès 70 €** | Pousse à ajouter un pot ou un coffret ; le coût reste ≤ 25 % du panier. |
| **Coût réel noté sur chaque commande** | Le port payé par le client n'est pas un gain : il paie le transporteur. Le gain net se calcule après les colis. |
| **Paiement carte ou virement / paiement mobile** | Pas de « paiement au retrait » pour un colis ; le colis part une fois payé. |

Tout se règle dans l'espace gérant, onglet Commandes, carte « Envoi en point relais ».

## Newsletter

```
Visiteur ── formulaire « Nouveautés » (bas du site) ──┐
Client  ── e-mail donné en commandant (sauf refus) ───┴─► D1 subscribers
                                                            │
Gérante ── onglet Newsletter : sujet + message ─► Brevo ─► e-mails (lien « Se désinscrire » personnel)
```

| Choix | Raison |
|---|---|
| **Formulaire du site : case d'accord obligatoire** | Pour un simple visiteur, le RGPD impose un accord clair avant d'envoyer des e-mails. |
| **Clients : inscrits sauf refus** | Seb veut que tous les e-mails récoltés servent à la newsletter. Pour des clients, la CNIL l'autorise (« soft opt-in ») si on les prévient au moment de la commande, qu'ils peuvent refuser tout de suite (case « Je ne souhaite pas les recevoir ») et dans chaque e-mail, et qu'on parle de produits du même type. Les e-mails des commandes passées avant ce changement ne sont pas ajoutés : ces clients n'avaient pas été prévenus. |
| **Désinscription en un clic** | Obligatoire, et ça évite que les e-mails finissent en spam. Chaque inscrit a son lien personnel (`/api/desabonner`). |
| **Brevo** | Société française, gratuit jusqu'à 300 e-mails par jour, bonne délivrabilité. |
| **Sans Brevo** | Bouton « Copier toutes les adresses » pour envoyer depuis sa boîte mail, en Cci. |

Activer l'envoi : créer un compte Brevo, valider l'adresse d'expédition, puis ajouter les secrets GitHub `BREVO_API_KEY` et `NEWSLETTER_FROM`, et relancer le déploiement.

Les mêmes secrets activent aussi l'**envoi direct des e-mails clients** depuis la page Commandes (`/api/admin/mail`) : RIB, paiement reçu, colis envoyé, annulation partent de l'adresse pro, sans ouvrir Outlook. Pourquoi : l'expéditeur est toujours le bon, et le destinataire est lu dans la commande (la gestion ne peut écrire qu'à ses clients).

## Animations des fêtes (`public/fetes-fx.js`)
Une idée par fête, toujours interactive : Père Noël et son traîneau tiré par deux abeilles avec neige et congère (Noël), cœurs au toucher et abeille au ballon (Saint-Valentin), chasse aux 3 œufs (Pâques), fleurs qui poussent (fête des mères, saison), avion-banderole (fête des pères), gouttes de miel (récolte).
Pourquoi : un site de petit producteur qui « vit » avec le calendrier donne envie de revenir, et chaque fête a son coffret à mettre en avant.
Aperçu d'une fête : `/?fete=paques` (noel, valentin, paques, meres, peres, recolte, saison).

## Au quotidien
- **Gérant(e)** : `https://<votre-site>/gestion.html` (lien « Espace gérant » en bas du site). Produits et prix, photos, stock, commandes, idées.
- **Fête mise en avant** (onglet Produits) : Noël, Saint-Valentin, Pâques, fête des mères, fête des pères, nouvelle récolte ou miel de saison. En « Automatique », le site suit le calendrier. Les textes, photos (`public/photos/coffret-*.jpg`, `hero*.jpg`) et animations de chaque fête sont dans l’objet `FETES` de `public/index.html`.
- **Claude** lit les idées en attente :
  `wrangler d1 execute two-bees-free --remote --command "SELECT * FROM notes WHERE statut!='fait'"`

## À compléter avant d'ouvrir
- Vrais prix et produits (depuis l'espace gérant).
- `public/mentions.html` : nom, adresse, SIRET, TVA.
- Photos des produits.

## Site en plusieurs langues (partie client)

Français, anglais, allemand, italien, espagnol. Sélecteur en haut de la boutique ; la langue du navigateur est proposée d'office et le choix est retenu.

```
 page écrite en français
        │
        ▼
 i18n.js ── langue = fr ? ──oui──► rien à faire
        │ non
        ▼
 charge i18n/<langue>.js (dictionnaire fait main, ~300 phrases)
        │
        ├─► remplace chaque texte affiché (et ce que la boutique ajoute ensuite : panier, messages)
        │
        └─► /api/catalog?lang=xx ──► produits et textes saisis dans la gestion
                                      traduits par Workers AI, gardés en cache (table traductions)
```

Pourquoi ainsi :
- **une seule page à maintenir** : pas de copie du site par langue, aucune modification ne peut être oubliée dans une version ;
- **la gérante écrit seulement en français** : un nouveau produit est traduit tout seul à la première visite étrangère, une fois pour toutes ;
- **les textes importants sont traduits à la main** (paiement, livraison, mentions légales), l'IA ne sert qu'aux noms et descriptions de produits ;
- **le serveur reçoit toujours les valeurs françaises** (mode de livraison, etc.) : les commandes restent identiques dans la gestion, avec juste une étiquette EN/DE/IT/ES pour savoir dans quelle langue répondre.

Modifier une traduction : `outils/i18n/dico.py`, puis `python3 outils/i18n/construire.py`.

## Envois : point relais en France et en Europe, étiquettes Mondial Relay

```
 Client : panier ≥ minimum ─► choisit son pays + son point relais sur la carte
            │  (frais selon le poids et la zone : France / Benelux / Espagne-Italie-Allemagne-Autriche / Portugal)
            ▼
 Commande enregistrée avec le n° du point relais, l'adresse du relais et le poids
            ▼
 Gestion : « Créer l'étiquette » ─► API Mondial Relay V2 ─► PDF + n° de suivi gardés dans la commande
            ▼
 Imprimer, coller sur le carton, déposer dans n'importe quel point relais
            ▼
 Statut « Prête » ─► « Prévenir de l'envoi » : le message contient le lien de suivi
```

Pourquoi :
- **frais par zone** : 3 grilles européennes au lieu de 8 pays, les prix Mondial Relay étant presque identiques dans une zone ; le port n'est offert qu'en France (réglable) parce que l'envoi à l'étranger coûte plus cher ;
- **étiquette depuis la gestion** : nom, téléphone, point relais et poids sont déjà connus, rien à recopier sur le site de Mondial Relay, donc pas d'erreur, et le suivi part tout seul chez le client ;
- **API V2** : c'est la seule que Mondial Relay ouvre aux comptes créés depuis fin 2024.

Activer les étiquettes (une fois) :
1. Ouvrir un compte pro Mondial Relay (« Offre Start », gratuit, avec le SIRET de l'activité).
2. Dans l'espace Connect : Administration → Gestion des utilisateurs → ajouter « Configuration des API », se reconnecter, ouvrir « Configuration des API », choisir **API V2** et générer les identifiants.
3. Ajouter 3 secrets GitHub : `MR_API_LOGIN`, `MR_API_PASSWORD`, `MR_API_CUSTOMER` (code client), puis relancer le déploiement.
4. Dans la gestion, carte « Étiquettes Mondial Relay » : adresse de départ et format d'impression.
5. Mettre aussi le code client dans « Code marque Mondial Relay » (Envois) pour enlever la mention test de la carte.
