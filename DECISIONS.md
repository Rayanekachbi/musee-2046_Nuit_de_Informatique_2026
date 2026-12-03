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
