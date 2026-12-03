-- Base de données du site (Cloudflare D1)

-- Produits : modifiables depuis l'espace gérant (gestion.html)
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  g TEXT,                           -- regroupement de formats (ex : 'miel' pour 300 g / 500 g / 1 L)
  c TEXT NOT NULL,                  -- catégorie : miel, epice, bougie, bonbon, nougat, coffret
  n TEXT NOT NULL,                  -- nom
  d TEXT NOT NULL DEFAULT '',       -- description
  w TEXT NOT NULL DEFAULT '',       -- format (300 g, pot, x2…)
  p INTEGER NOT NULL,               -- prix en centimes
  img TEXT,                         -- chemin de la photo
  actif INTEGER NOT NULL DEFAULT 1,
  stock INTEGER,                    -- NULL = illimité
  ordre INTEGER NOT NULL DEFAULT 0,
  poids INTEGER                     -- g, poids d'envoi (pot et emballage du produit compris) ; NULL = estimé
);

CREATE TABLE IF NOT EXISTS orders (
  numero TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  nom TEXT NOT NULL,
  tel TEXT NOT NULL,
  email TEXT,
  mode TEXT NOT NULL,
  mot TEXT,
  paiement TEXT NOT NULL,           -- 'carte' | 'retrait'
  paye INTEGER NOT NULL DEFAULT 0,
  statut TEXT NOT NULL,             -- en_attente_paiement | a_preparer | prete | recuperee | annulee | abandonnee | erreur_paiement
  total INTEGER NOT NULL,           -- centimes
  lignes TEXT NOT NULL,             -- JSON
  stripe_session TEXT,
  ip TEXT,
  port INTEGER NOT NULL DEFAULT 0,  -- frais d'envoi en centimes
  expedition TEXT                   -- JSON : code postal, ville, point relais, poids
);
CREATE INDEX IF NOT EXISTS orders_created ON orders(created_at);
CREATE INDEX IF NOT EXISTS orders_ip ON orders(ip, created_at);

-- Boîte à idées : pistes d'amélioration, emplacement des photos, demandes pour Claude
CREATE TABLE IF NOT EXISTS notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  type TEXT NOT NULL,               -- amelioration | photos | photo_ia | bug | autre
  texte TEXT NOT NULL,
  statut TEXT NOT NULL DEFAULT 'nouveau', -- nouveau | en_cours | fait
  reponse TEXT,
  img TEXT,                         -- demande « photo à améliorer par l’IA » : la photo (img/…)
  produit TEXT                      -- … et le produit concerné
);

-- (ancienne table, plus utilisée depuis la connexion Google uniquement)
CREATE TABLE IF NOT EXISTS login_fails (
  ip TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Réglages du site modifiables depuis l'espace gérant (ex : fete = auto | noel | valentin | paques | meres | peres | recolte | saison)
CREATE TABLE IF NOT EXISTS settings (
  k TEXT PRIMARY KEY,
  v TEXT NOT NULL
);

-- Newsletter : personnes qui veulent recevoir les nouveautés (inscription sur le site ou en commandant)
CREATE TABLE IF NOT EXISTS subscribers (
  email TEXT PRIMARY KEY,
  token TEXT NOT NULL,              -- lien de désinscription personnel
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  source TEXT,                      -- site | commande
  actif INTEGER NOT NULL DEFAULT 1,
  ip TEXT
);
CREATE INDEX IF NOT EXISTS subscribers_ip ON subscribers(ip, created_at);

-- Newsletters envoyées (historique)
CREATE TABLE IF NOT EXISTS newsletters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  sujet TEXT NOT NULL,
  texte TEXT NOT NULL,
  envoyes INTEGER NOT NULL DEFAULT 0
);
