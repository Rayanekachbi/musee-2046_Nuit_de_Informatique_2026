// @ts-check
import { defineConfig } from 'astro/config';
import node from '@astrojs/node';
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

// Version publiée : RELEASE si fourni, sinon hash git court, sinon la date du build
function computeRelease() {
  if (process.env.RELEASE) return process.env.RELEASE;
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}
const RELEASE = computeRelease();

// Petite intégration maison : écrit dist/release.txt, lu par server.mjs au démarrage
const releaseFile = {
  name: 'musee-release',
  hooks: {
    'astro:build:done': () => {
      try {
        writeFileSync(new URL('./dist/release.txt', import.meta.url), RELEASE);
      } catch {
        /* sans gravité : server.mjs retombe sur 'dev' */
      }
    },
  },
};

export default defineConfig({
  site: process.env.SITE_URL ?? 'http://localhost:4321',
  output: 'static',
  // Corps de requête plafonné à 1 Mo : aucun envoi ne peut gonfler la mémoire du serveur
  adapter: node({ mode: 'middleware', bodySizeLimit: 1024 * 1024 }),
  integrations: [releaseFile],
  trailingSlash: 'ignore',
  build: { format: 'directory' },
  prefetch: false,
  devToolbar: { enabled: false },
  // Pas de sessions Astro : l'auth admin utilise son propre cookie signé
  session: false,
  security: { checkOrigin: true },
  vite: {
    ssr: { external: ['better-sqlite3'] },
    // Scripts jamais inlinés : un fichier mis en cache sert à toutes les pages
    build: { assetsInlineLimit: 0 },
    define: { 'import.meta.env.RELEASE': JSON.stringify(RELEASE) },
  },
});
