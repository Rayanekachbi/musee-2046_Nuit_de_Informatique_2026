// Serveur de production du Musée 2046 : Express 5 + Astro (adapter Node en mode middleware).
// Couche « serveur web » du journal : request-id, 404, 5xx, requêtes lentes, crashs, mémoire.
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Toujours travailler depuis le dossier du projet (data/, logs/, dist/, db/)
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
try {
  process.loadEnvFile();
} catch {
  /* pas de fichier .env : variables d'environnement du système */
}
if (!process.env.RELEASE) {
  try {
    process.env.RELEASE = readFileSync('dist/release.txt', 'utf8').trim();
  } catch {
    process.env.RELEASE = 'dev';
  }
}

const { default: express } = await import('express');
const { default: compression } = await import('compression');
const journal = await import('./src/lib/logger-core.mjs');
const { handler: astro } = await import('./dist/server/entry.mjs');

const PORT = Number(process.env.PORT || 4321);
const HOST = process.env.HOST || '0.0.0.0';
const CLIENT = resolve('dist/client');
const RELEASE = process.env.RELEASE;
const LENTE_MS = 1500;
const SEUIL_RSS = 200 * 1048576;

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

function confianceProxy(v) {
  if (v === undefined || v === '') return 'loopback';
  if (v === 'true') return true;
  if (v === 'false') return false;
  return /^\d+$/.test(v) ? Number(v) : v;
}

const lireSession = (cookie) => /(?:^|;\s*)musee_sid=([a-z0-9]{4,24})(?:;|$)/.exec(cookie ?? '')?.[1] ?? null;

const infoRequete = (req) => ({
  requestId: req.musee?.id ?? null,
  sessionId: req.musee?.sessionId ?? null,
  method: req.method,
  url: (req.originalUrl ?? req.url ?? '').slice(0, 500),
  userAgent: req.headers['user-agent'] ?? null,
  ipHash: req.musee?.ipHash ?? null,
});

/** Pages HTML pré-rendues : chemin → fichier, calculé une fois au démarrage */
function cartePages() {
  const pages = new Map();
  const parcourir = (dossier, prefixe) => {
    for (const e of readdirSync(dossier, { withFileTypes: true })) {
      if (e.isDirectory()) {
        if (e.name !== '_astro') parcourir(join(dossier, e.name), `${prefixe}/${e.name}`);
      } else if (e.name === 'index.html') {
        pages.set(prefixe || '/', join(dossier, e.name));
      }
    }
  };
  parcourir(CLIENT, '');
  return pages;
}

const pageIncident = (code) =>
  `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Faille temporelle — Musée 2046</title></head><body style="font-family:system-ui,sans-serif;background:#EFECE6;color:#0D0D0D;padding:2rem;line-height:1.6"><main><h1>Faille temporelle.</h1><p>Une erreur est survenue. Code incident : <strong>${code}</strong>.</p><p><a href="/">Revenir à l'accueil</a></p></main></body></html>`;

// ---------- Application ----------
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', confianceProxy(process.env.TRUST_PROXY));
const pages = cartePages();

// 1. Request-id (posé sur la requête ET la réponse) + chrono + journal à la fin de la réponse
app.use((req, res, next) => {
  const id = randomUUID();
  req.headers['x-request-id'] = id;
  res.setHeader('x-request-id', id);
  req.musee = {
    id,
    debut: process.hrtime.bigint(),
    ipHash: journal.hashIp(req.ip),
    sessionId: lireSession(req.headers.cookie),
  };
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - req.musee.debut) / 1e6;
    const s = res.statusCode;
    const r = infoRequete(req);
    const chemin = req.path;
    if (s >= 500) {
      journal.log({ level: 'error', component: 'serveur', message: `${s} sur ${req.method} ${chemin}`, req: r, status: s, durationMs: ms });
    } else if (s === 404) {
      journal.log({ level: 'warn', component: 'serveur', message: `404 Not Found : ${req.method} ${chemin}`, req: r, status: s, durationMs: ms });
    }
    if (ms > LENTE_MS) {
      journal.log({ level: 'warn', component: 'serveur', message: `Requête lente (${Math.round(ms)} ms) : ${req.method} ${chemin}`, req: r, status: s, durationMs: ms });
    }
  });
  next();
});

// 2. En-têtes de sécurité. COOP + COEP activent crossOriginIsolated : mesure mémoire précise côté navigateur.
app.use((_req, res, next) => {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// 3. Compression gzip
app.use(compression());

// 4. Pages pré-rendues (HTML jamais mis en cache sans revalidation)
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  let chemin;
  try {
    chemin = decodeURIComponent(req.path).replace(/\/+$/, '') || '/';
  } catch {
    return res.status(400).type('text').send('Adresse invalide');
  }
  const fichier = pages.get(chemin);
  if (!fichier) return next();
  res.setHeader('Cache-Control', 'no-cache');
  res.sendFile(fichier);
});

// 5. Fichiers statiques : /_astro/ fingerprintés → cache 1 an immutable
app.use(
  express.static(CLIENT, {
    index: false,
    redirect: false,
    setHeaders(res, chemin) {
      res.setHeader('Cache-Control', chemin.includes(`${sep}_astro${sep}`) ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
    },
  }),
);

// 6. Routes rendues à la demande par Astro (locals transmis : request-id, IP hachée, session)
app.use((req, res, next) =>
  astro(req, res, next, {
    requestId: req.musee.id,
    ipHash: req.musee.ipHash,
    sessionId: req.musee.sessionId,
    fromExpress: true,
  }),
);

// 7. Rien trouvé : page 404 pré-rendue
app.use((_req, res) => {
  res.status(404).setHeader('Cache-Control', 'no-cache');
  res.sendFile(join(CLIENT, '404.html'));
});

// 8. Gestionnaire d'erreurs : journal + page minimale avec le code incident
app.use((err, req, res, _next) => {
  journal.log({
    level: 'error',
    component: 'serveur',
    message: `Erreur Express non rattrapée : ${err?.message ?? err}`,
    error: err,
    req: infoRequete(req),
    status: 500,
  });
  if (res.headersSent) return res.destroy();
  res.status(500).type('html').send(pageIncident((req.musee?.id ?? '').slice(0, 8) || 'inconnu'));
});

// ---------- Processus ----------
process.on('uncaughtException', (err) => {
  journal.log({ level: 'fatal', component: 'serveur', message: `Exception non rattrapée : ${err?.message ?? err}`, error: err });
  // État incertain : on s'arrête proprement, Docker (restart: unless-stopped) relance
  setTimeout(() => process.exit(1), 300).unref();
});
process.on('unhandledRejection', (raison) => {
  journal.log({
    level: 'fatal',
    component: 'serveur',
    message: `Promesse rejetée non gérée : ${raison instanceof Error ? raison.message : String(raison)}`,
    error: raison instanceof Error ? raison : undefined,
  });
});

// Surveillance mémoire toutes les 60 s
setInterval(() => {
  const m = process.memoryUsage();
  if (m.rss > SEUIL_RSS) {
    journal.log({
      level: 'warn',
      component: 'serveur',
      message: `Mémoire RSS élevée : ${Math.round(m.rss / 1048576)} Mo (seuil 200 Mo)`,
      context: { rssMo: Math.round(m.rss / 1048576), heapUtiliseMo: Math.round(m.heapUsed / 1048576) },
    });
  }
}, 60000).unref();

// Base ouverte dès le démarrage (un échec est journalisé en fatal dans le fichier)
try {
  journal.getDb();
} catch {
  /* déjà journalisé : le site statique reste servi */
}
journal.demarrerRetention();

const serveur = app.listen(PORT, HOST, (err) => {
  if (err) {
    journal.log({ level: 'fatal', component: 'serveur', message: `Démarrage impossible sur le port ${PORT} : ${err.message}`, error: err });
    process.exit(1);
  }
  journal.log({
    level: 'info',
    component: 'serveur',
    message: `Démarrage version ${RELEASE}`,
    context: { port: PORT, node: process.version, pid: process.pid, pages: pages.size },
  });
  if ((process.env.ADMIN_PASSWORD || 'change-moi-nuitdelinfo') === 'change-moi-nuitdelinfo') {
    journal.log({ level: 'warn', component: 'auth', message: 'Mot de passe admin par défaut : changez ADMIN_PASSWORD dans .env' });
  }
  console.log(`Musée 2046 (version ${RELEASE}) : http://localhost:${PORT}`);
});

function arreter(signal) {
  journal.log({ level: 'info', component: 'serveur', message: `Arrêt du serveur (${signal})` });
  serveur.close(() => {
    journal.fermerDb();
    process.exit(0);
  });
  setTimeout(() => {
    journal.fermerDb();
    process.exit(0);
  }, 5000).unref();
}
process.on('SIGTERM', () => arreter('SIGTERM'));
process.on('SIGINT', () => arreter('SIGINT'));
