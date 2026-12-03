# Décisions et écarts

Une ligne par écart au cahier des charges, avec la raison.

- **Node 22.23.5 au lieu de « Node 22 LTS quelconque »** : Astro 7.4 (dernière stable) refuse de démarrer sous Node < 22.23.4. Le fichier `.node-version` fixe 22.23.5 (installable avec `fnm install`). L'image Docker `node:22-bookworm-slim` est déjà à jour.
- **`session: false` dans `astro.config.mjs`** : l'adapter Node active sinon des sessions Astro sur disque ; l'admin utilise son propre cookie signé HMAC, inutile de charger ce module.
- **Polices : `@font-face` écrits à la main** (`src/styles/fonts.css`) vers les fichiers `*-latin-*.woff2` de Fontsource : `@fontsource-variable/space-grotesk` ne fournit pas de `latin-*.css`, et cela évite d'émettre les `.woff` de secours inutiles. Résultat : 3 fichiers woff2 seulement.
- **AGENTS.md du gabarit supprimé** : hors arborescence cible.
- **Artefacts : primitives regroupées dans ≤ 5 `<path>`** (un par style de trait) au lieu d'un élément SVG par forme : même dessin, mais la page Collection (45 artefacts) reste sous 1 500 nœuds DOM et 60 Ko de HTML.
- **Vignettes des cartes décoratives (`aria-hidden`)** : le titre de l'œuvre suit immédiatement, un `aria-label` aurait été lu en double 45 fois. Les artefacts principaux (fiche d'œuvre, arrêts de visite) gardent `role="img"` et leur `aria-label`.
- **Scripts communs regroupés dans `src/scripts/socle.ts`** et `vite.build.assetsInlineLimit: 0` : Astro 7 inline par défaut les petits scripts dans chaque page ; un fichier externe est mis en cache (et compilé une fois) pour toutes les pages.
- **Visite guidée** : arrêts en `/visite-guidee/01` à `/12`, épilogue en `/visite-guidee/fin` (14 pages avec l'introduction).
- **Cœur partagé en JS pur : `src/lib/logger-core.mjs`** (connexion SQLite + journal) et **`src/data/diagnostics.mjs`** (au lieu de `.ts`) : `server.mjs` et les scripts l'importent directement, le build Astro l'embarque ; l'état vit dans `globalThis`, donc une seule connexion et une seule requête d'insertion par processus.
- **Session de diagnostic** : le journal navigateur recopie son identifiant de session dans un cookie technique `musee_sid` (sans durée, effacé à la fermeture) pour que les logs serveur portent le même `session_id` que les logs front (corrélation demandée par le défi).
- **Corps de requête plafonnés à 1 Mo** (`bodySizeLimit` de l'adapter, défaut 1 Go) : protection mémoire du serveur.
- **Composant des logs du formulaire de proposition : `api:propositions`** (le livre d'or reste `api:livre-or`) ; les formulaires sont des pages Astro (POST → 303), sans endpoint séparé, comme demandé (« formulaires HTML qui marchent sans JS »).
- **Page chaos : une panne en plus**, « promesse rejetée côté serveur » (log `fatal` sans arrêt du processus), et une action `trouver` qui retrouve l'id d'un log navigateur grâce à un marqueur hexadécimal (normalisé en `<id>` dans l'empreinte, donc sans casser le regroupement).
- **Résumé du café** : la démo (`source = 'seed'`) est incluse par défaut (c'est elle qui raconte l'incident) avec un bouton pour la masquer ; la « cause principale » est le groupe d'erreurs le plus fréquent, la couche la plus profonde l'emportant à égalité (db avant api avant serveur avant front), ce qui désigne la vraie cause quand une même requête casse en cascade.
- **Histogramme** : palette validée par le script du skill dataviz sur la surface `#161513` ; ordre de pile erreurs → signalements → avertissements pour que l'orange et l'ambre (trop proches en deutéranopie) ne se touchent jamais ; info-bulles natives `<title>` et vue tableau dans un `<details>` (le JS de l'admin reste réservé au rafraîchissement et aux boutons « copier »).
