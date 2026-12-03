# Décisions et écarts

Une ligne par écart au cahier des charges, avec la raison.

- **Node 22.23.5 au lieu de « Node 22 LTS quelconque »** : Astro 7.4 (dernière stable) refuse de démarrer sous Node < 22.23.4. Le fichier `.node-version` fixe 22.23.5 (installable avec `fnm install`). L'image Docker `node:22-bookworm-slim` est déjà à jour.
- **`session: false` dans `astro.config.mjs`** : l'adapter Node active sinon des sessions Astro sur disque ; l'admin utilise son propre cookie signé HMAC, inutile de charger ce module.
- **Polices : `@font-face` écrits à la main** (`src/styles/fonts.css`) vers les fichiers `*-latin-*.woff2` de Fontsource : `@fontsource-variable/space-grotesk` ne fournit pas de `latin-*.css`, et cela évite d'émettre les `.woff` de secours inutiles. Résultat : 3 fichiers woff2 seulement.
- **AGENTS.md du gabarit supprimé** : hors arborescence cible.
