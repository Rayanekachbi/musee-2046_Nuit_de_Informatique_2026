# Musée 2046

> Nos souvenirs du futur s'effacent. Visitez-les avant qu'ils disparaissent.

Site réalisé pour la **Nuit de l'Info 2026** (20e édition), sujet « le musée des réussites de l'Humanité, 2006 → 2046 ». Défis partenaires visés : **Red Bull « Prends tes ailes ! »** (moins de 300 Mo de mémoire) et **Campus la Futaie « Un café, deux sucres, trois erreurs dans les logs »** (journalisation multi-couches consultable).

## 1. Concept

Une équipe tape un prompt au hasard dans une IA obscure et se retrouve en 2046, le temps d'apercevoir ce que l'humanité a réussi. De retour en 2026, ses souvenirs s'effacent : ce musée est sa tentative de tout noter avant l'oubli.

- **45 œuvres** dans **6 salles** (Réseaux & savoirs, Le vivant, La planète, Le cosmos, Les communs, Hasards heureux & inventions insolites).
- **26 archives** réelles et vérifiées (2006 → 2026) et **19 souvenirs du futur**, des fictions optimistes clairement signalées (2027 → 2046).
- Une **visite guidée** de 12 arrêts avec **Ada**, guide temporelle qui oublie un peu, à lire ou à écouter.
- Une **frise** 2006 → 2046 coupée par la « ligne du présent », une **collection** filtrable sans JavaScript, une **exposition éphémère** qui change toutes les 6 heures (heure de Paris).
- Les visiteurs **ravivent** les souvenirs (l'artefact devient plus net), signent le **livre d'or** et **déposent leurs propres souvenirs du futur**.
- Chaque œuvre a un **artefact génératif** : un SVG calculé au build à partir de son nom, sans aucune image.

## 2. Démarrage rapide

Prérequis : **Node.js 22.23.4 ou plus récent** (exigence d'Astro 7). Le fichier `.node-version` indique 22.23.5 : avec fnm, `fnm install` puis `fnm use`.

```bash
npm install
cp .env.example .env        # puis changez ADMIN_PASSWORD, SESSION_SECRET et IP_SALT
npm run build && npm start  # http://localhost:4321
```

Les trois commandes utiles ensuite :

| Commande | Rôle |
|---|---|
| `npm run dev` | Serveur de développement Astro (rechargement à chaud) |
| `npm run seed:logs` | Remplit 7 jours de logs de démonstration, dont l'incident d'hier 15h45 |
| `npm run budget` | Mesure le poids du build et la mémoire réelle (serveur lancé) ; écrit `src/data/budget.json` |

Pour afficher des mesures fraîches dans la Salle des machines : `npm start` dans un terminal, puis `npm run budget && npm run build` dans un autre, et relancez `npm start`.

Autres scripts : `npm run purge:logs` (applique la rétention ; `-- --demo` supprime aussi les logs de démo).

## 3. Variables d'environnement

| Variable | Défaut | Rôle |
|---|---|---|
| `PORT` | `4321` | Port d'écoute |
| `HOST` | `0.0.0.0` | Adresse d'écoute |
| `TRUST_PROXY` | `loopback` | Proxys de confiance pour l'IP des visiteurs (`loopback`, un nombre de sauts, `true`, `false`) |
| `ADMIN_PASSWORD` | `change-moi-nuitdelinfo` | Mot de passe de `/admin` (un avertissement est journalisé tant qu'il n'est pas changé) |
| `COOKIE_SECURE` | `true` | Cookie admin réservé au HTTPS ; `false` seulement pour une démo en HTTP sur le réseau local |
| `SESSION_SECRET` | aléatoire au démarrage | Clé HMAC du cookie admin (sans elle, les sessions ne survivent pas à un redémarrage) |
| `IP_SALT` | valeur de développement | Sel du hachage des adresses IP (jamais stockées en clair) |
| `SITE_URL` | `http://localhost:4321` | Adresse publique, utilisée au build |
| `DATABASE_PATH` | `./data/musee.db` | Fichier SQLite |
| `LOG_DIR` | `./logs` | Fichiers de secours `AAAA-MM-JJ.jsonl` |
| `LOG_RETENTION_DAYS` | `30` | Rétention des logs en base (les fichiers sont gardés 14 jours) |
| `RELEASE` | hash git court, sinon date | Version inscrite dans chaque log |

## 4. Déploiement

Le site a besoin d'un hébergeur **Node.js ou Docker avec un disque persistant** (SQLite et les logs sont des fichiers) : un petit VPS est idéal. Les hébergements « serverless » sans disque ne conviennent pas.

**Avec Docker** (image multi-étapes, utilisateur non root, conteneur limité à 256 Mo) :

```bash
cp .env.example .env                      # à personnaliser
mkdir -p data logs && sudo chown 1000:1000 data logs   # l'utilisateur « node » de l'image doit pouvoir écrire
RELEASE=$(git rev-parse --short HEAD) docker compose up -d --build
docker compose exec musee node scripts/seed-logs.mjs   # facultatif : la démo des logs
```

**Sans Docker** : `npm ci && npm run build && npm start`, derrière un gestionnaire de processus (systemd, pm2).

**Sur Render (démo gratuite, fichier `render.yaml` fourni)** :

1. Poussez le dépôt sur GitHub.
2. Sur render.com : **New + → Blueprint**, choisissez le dépôt ; Render lit `render.yaml`.
3. Saisissez `ADMIN_PASSWORD` (un mot de passe **de démonstration**, il sera donné au jury) et, si vous voulez, `SITE_URL` ; `SESSION_SECRET` et `IP_SALT` sont générés automatiquement.
4. Après le déploiement, le site est en ligne sur `https://<nom>.onrender.com` (admin : `/admin`).

Limites de l'offre gratuite : disque non persistant et mise en veille après 15 minutes sans visite (premier chargement d'environ 30 s au réveil). La base repart donc de zéro à chaque démarrage : `npm run start:render` relance automatiquement `seed:logs` avant le serveur, si bien que `/admin` raconte toujours l'incident « d'hier 15h45 ». Pour garder les données, prenez une offre avec disque persistant ou un VPS (Docker ci-dessus).

**HTTPS avec Caddy** (certificat automatique), en 5 lignes dans le `Caddyfile` :

```
musee.example.fr {
	encode zstd gzip
	reverse_proxy 127.0.0.1:4321
}
```

Laissez `TRUST_PROXY=loopback` : Express lit alors l'adresse réelle du visiteur transmise par Caddy.

## 5. Défi Red Bull : moins de 300 Mo, et le prouver

Toutes les techniques sont expliquées et mesurées en direct sur la page **`/salle-des-machines`**.

### Les 12 techniques

1. **HTML statique pré-rendu, zéro framework client** : Astro génère les pages au build ; aucun virtual DOM en mémoire.
2. **Animations sans JavaScript** : compteur d'années (`@property` + `animation-timeline`), révélations et manifeste pilotés par le défilement en CSS ; aucun écouteur de scroll.
3. **Seulement `transform` et `opacity`** animés ; `will-change` posé uniquement sur la vignette survolée, le temps du survol.
4. **`content-visibility: auto`** sur les grilles, la frise et les sections lointaines.
5. **SVG génératifs calculés au build** (5 éléments au plus par artefact) au lieu d'images : 0 image matricielle.
6. **Polices sobres** : 3 woff2 latins auto-hébergés, `font-display: swap`, police des titres préchargée.
7. **Pages multiples plutôt qu'une SPA** : la mémoire de la page précédente est libérée à chaque navigation (View Transitions en CSS).
8. **Hygiène JS** : écouteurs passifs, un seul `requestAnimationFrame`, minuteurs en pause onglet caché, `AbortController`, file du journal navigateur plafonnée à 20, preloader retiré du DOM.
9. **Données à la demande** : un seul `fetch` JSON (cache 30 s) pour les compteurs ; admin paginé par 50 ; export lu en flux avec `stmt.iterate()`.
10. **Serveur sobre** : SQLite embarqué, requêtes préparées en cache, tas V8 plafonné à 128 Mo, corps de requête plafonnés à 1 Mo, rate limiter plafonné à 5 000 clés, RSS surveillée toutes les 60 s, conteneur à 256 Mo.
11. **Cache HTTP agressif** : fichiers fingerprintés servis `max-age=31536000, immutable`.
12. **Mode Confort** : coupe toutes les animations.

### Budgets mesurés (`npm run budget`)

| Mesure | Budget | Mesuré |
|---|---|---|
| HTML par page | < 60 Ko | 56,1 Ko au plus (`/collection`), 20 Ko en moyenne |
| CSS total (gzip) | < 30 Ko | 24,9 Ko |
| JS par page (gzip, hors admin) | < 12 Ko | 4,3 Ko au plus |
| Polices | ≤ 4 woff2, < 160 Ko | 3 fichiers, 61,6 Ko |
| Nœuds DOM par page | < 1 500 | 783 au plus (`/collection`) |
| Images matricielles | 0 | 0 |
| Requêtes externes | 0 | 0 |
| Tas JS du navigateur | < 60 Mo | 0,8 Mo par page |
| Onglet complet (processus de rendu) | < 300 Mo (objectif ~100 Mo) | 111 Mo au plus |
| RSS du serveur Node | < 120 Mo | 67,5 Mo |

### Mesurer soi-même

- **Chrome** : menu ⋮ → Plus d'outils → Gestionnaire de tâches → colonne « Empreinte mémoire ».
- **DevTools** : Memory → Heap snapshot.
- **Le site** : la jauge du pied de page (« ⚡ x Mo / 300 Mo ») mesure toutes les 30 s avec `performance.measureUserAgentSpecificMemory()`, rendu possible par les en-têtes COOP/COEP posés par Express.
- **Le projet** : `npm start`, puis `npm run budget` (Chrome est utilisé s'il est installé ; sinon variable `CHROME_PATH`).

## 6. Défi « Un café, deux sucres, trois erreurs dans les logs »

### Architecture

```
 NAVIGATEUR (component « front »)                  VISITEUR (« signalement »)
 window.onerror · rejets de promesses              « Signaler un problème » → REF-XXXXXX
 ressources manquantes · fetch ≥ 500 (+ x-request-id) · synthèse vocale · mémoire > 250 Mo
        │ sendBeacon, lots ≤ 20                          │
        ▼                                                ▼
 ┌──────────────────────── server.mjs (Express 5) ─────────────────────────┐
 │ request-id sur chaque requête · 404 · 5xx · lentes > 1,5 s · crashs     │  « serveur »
 │ RSS > 200 Mo · démarrage / arrêt                                         │
 │   ┌────────────────── Astro (middleware + API) ───────────────────────┐ │
 │   │ zod refusé (400) · rate limit (429) · exception (500 + incident)  │ │  « api:<nom> »
 │   │ connexions admin · slug inconnu · service externe en timeout      │ │  « auth » « contenu » « externe »
 │   │   ┌──────────── db.ts (better-sqlite3) ──────────────────────┐    │ │
 │   │   │ code SQLite · requête SQL · noms des paramètres · durée  │    │ │  « db »
 │   │   │ requête lente > 200 ms · échec d'ouverture (fatal)       │    │ │
 │   │   └──────────────────────────────────────────────────────────┘    │ │
 │   └────────────────────────────────────────────────────────────────────┘ │
 └───────────────────────────────┬──────────────────────────────────────────┘
                                 ▼
             src/lib/logger-core.mjs : empreinte · piste de diagnostic · masquage
                 │                                   │
                 ▼                                   ▼
         SQLite (table logs, 30 j)          logs/AAAA-MM-JJ.jsonl (secours, 14 j)
                 │
                 ▼
 /admin : résumé du café · journal filtrable · fiches corrélées · problèmes · santé · chaos
```

Chaque log porte : date (UTC, affichée à l'heure de Paris), niveau, composant, message, empreinte du problème, **piste de diagnostic**, request-id, session, méthode, URL, statut, durée, navigateur, IP hachée, pile d'appels, contexte JSON (clés sensibles masquées) et version. Si la base tombe, le fichier de secours continue d'écrire : la panne de base est elle-même journalisée.

### Script de démo pour le jury (6 étapes)

1. **`npm run seed:logs`** : 7 jours de logs réalistes, dont l'incident d'hier (déploiement 1.3.0 à 16h02, livre d'or en panne de 16h07 à 16h40, 4 signalements, correctif 1.3.1 à 16h45).
2. Ouvrir **`/admin`** et se connecter avec `ADMIN_PASSWORD`.
3. Lire **le résumé « depuis hier 15h45 »** : la phrase automatique désigne la cause (`db`, `SQLITE_CONSTRAINT_CHECK` sur `livre_or`), ses répercussions (api:livre-or, serveur, front) et les signalements ; l'histogramme montre le pic de 16h.
4. **Ouvrir le problème n°1** : piste de diagnostic en gros, occurrences, chronologie corrélée (même request-id : db → api → serveur ; même session : la page d'erreur vue par le visiteur).
5. **« Copier le rapport pour les devs »** : un Markdown prêt à coller (résumé, composant, occurrences, piste, request-id, chronologie, étapes probables, pile, contexte). Passer le problème en « transmis » avec une note.
6. **`/admin/chaos`** : provoquer une panne en direct (SQL invalide, contrainte, base en lecture seule, requête lente, API externe en timeout, erreur JS, ressource manquante, fetch en 500…) et suivre le lien vers le log créé.

## 7. Accessibilité

- HTML sémantique, un seul `h1` par page, `lang="fr"`, lien « Aller au contenu », navigation complète au clavier, focus très visible.
- **Mode Confort** (bouton « Aa ») : texte +15 %, interligne 1,8, contrastes renforcés, liens soulignés, animations coupées ; mémorisé et appliqué avant l'affichage.
- `prefers-reduced-motion` respecté partout ; tous les effets ont un repli statique.
- Contrastes AA pour le texte courant ; le statut d'une œuvre est toujours écrit en toutes lettres.
- Formulaires utilisables sans JavaScript, erreurs reliées aux champs (`aria-describedby`), focus sur le premier champ en erreur.
- Visite guidée écoutable (synthèse vocale). Détails et limites connues sur `/accessibilite` (non audité officiellement RGAA).

## 8. Structure du projet

```
musee-2046/
├─ server.mjs              serveur de production (Express 5 + Astro en mode middleware)
├─ astro.config.mjs        sortie statique, pages dynamiques à la demande, adapter Node
├─ db/schema.sql           schéma SQLite (exécuté à chaque démarrage)
├─ scripts/                seed-logs, purge-logs, budget
├─ Dockerfile, docker-compose.yml
└─ src/
   ├─ config.ts            équipe et hébergeur (à personnaliser)
   ├─ content/oeuvres/     les 45 œuvres en Markdown
   ├─ data/                salles, visite d'Ada, expositions, pistes de diagnostic, budget mesuré
   ├─ lib/                 logger-core.mjs (journal + base), db, logger, auth, rate limit, artefacts…
   ├─ middleware.ts        request-id, protection de l'admin, journal des routes dynamiques
   ├─ components/          en-tête, pied de page, artefact, cartes, jauge, journal navigateur…
   ├─ layouts/             Base (musée), Admin (salle de contrôle)
   ├─ styles/              jetons, polices, global, admin
   └─ pages/               musée, visite, contributions, admin, API
```

Les écarts au cahier des charges et leurs raisons sont listés dans **`DECISIONS.md`**.

## 9. Ce qu'il faut personnaliser

1. **`src/config.ts`** : nom de l'équipe, membres (liste facultative, masquée si vide), établissement et hébergeur (affichés dans le pied de page, À propos et les mentions légales).
2. **`.env`** : `ADMIN_PASSWORD`, `SESSION_SECRET` (`openssl rand -hex 32`) et `IP_SALT`.
3. Relancez `npm run build`.
