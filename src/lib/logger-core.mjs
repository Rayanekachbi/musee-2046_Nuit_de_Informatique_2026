// Cœur partagé en JS pur : base SQLite + journal des erreurs.
// Importé par server.mjs (Express) ET par le code Astro (logger.ts, db.ts) : l'état (connexion,
// requête préparée, minuteurs) vit dans globalThis, donc une seule instance par processus.
import Database from 'better-sqlite3';
import { createHash } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { trouverPiste } from '../data/diagnostics.mjs';

const NIVEAUX = new Set(['debug', 'info', 'warn', 'error', 'fatal']);
const CLES_SENSIBLES = /password|passwd|secret|token|cookie|authorization|session_secret/i;

/** @type {{ db: import('better-sqlite3').Database | null, erreurDb: unknown, dernierEssaiDb: number, insert: import('better-sqlite3').Statement | null, cfg: any, retention: any, dossierPret: boolean, processus: boolean }} */
const etat = (globalThis.__museeCore ??= {
  db: null,
  erreurDb: null,
  dernierEssaiDb: 0,
  insert: null,
  cfg: null,
  retention: null,
  dossierPret: false,
  processus: false,
});

/** Configuration lue une fois (en dev, charge aussi le fichier .env s'il existe) */
export function config() {
  if (etat.cfg) return etat.cfg;
  try {
    process.loadEnvFile?.();
  } catch {
    /* pas de .env : variables du système seulement */
  }
  const env = process.env;
  etat.cfg = {
    databasePath: resolve(env.DATABASE_PATH || './data/musee.db'),
    schemaPath: resolve(env.SCHEMA_PATH || './db/schema.sql'),
    logDir: resolve(env.LOG_DIR || './logs'),
    retentionJours: Math.max(1, Number(env.LOG_RETENTION_DAYS || 30)),
    release: env.RELEASE || 'dev',
    ipSalt: env.IP_SALT || 'sel-de-developpement',
  };
  return etat.cfg;
}

// ---------- Base de données ----------

/** Connexion unique (singleton), mode WAL, schéma exécuté à l'ouverture */
export function getDb() {
  if (etat.db) return etat.db;
  const cfg = config();
  // Après un échec, on ne réessaie pas plus d'une fois toutes les 10 s
  if (etat.erreurDb && Date.now() - etat.dernierEssaiDb < 10000) throw etat.erreurDb;
  etat.dernierEssaiDb = Date.now();
  try {
    mkdirSync(dirname(cfg.databasePath), { recursive: true });
    const db = new Database(cfg.databasePath);
    db.pragma('journal_mode = WAL');
    db.pragma('busy_timeout = 3000');
    db.pragma('synchronous = NORMAL');
    db.pragma('cache_size = -2000'); // cache de pages plafonné à 2 Mo
    db.pragma('foreign_keys = ON');
    db.exec(readFileSync(cfg.schemaPath, 'utf8'));
    etat.db = db;
    etat.erreurDb = null;
    etat.insert = null;
    return db;
  } catch (e) {
    const premiere = !etat.erreurDb;
    etat.erreurDb = e;
    if (premiere) {
      // La base est indisponible : ce log ne peut aller que dans le fichier
      ecrireFichier(
        construire({
          level: 'fatal',
          component: 'db',
          message: `${e?.code ?? 'ERREUR'} : ouverture de la base impossible (${e?.message ?? e})`,
          error: e,
          context: { chemin: cfg.databasePath },
        }),
        null,
      );
    }
    throw e;
  }
}

export function fermerDb() {
  try {
    etat.db?.close();
  } catch {
    /* déjà fermée */
  }
  etat.db = null;
  etat.insert = null;
}

// ---------- Empreintes et masquage ----------

/** Normalise un message : nombres → #, identifiants → <id>, contenu entre guillemets → "…" */
export function normaliser(message) {
  return String(message ?? '')
    .replace(/"[^"\n]*"|«[^»\n]*»|“[^”\n]*”|`[^`\n]*`/g, '"…"')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<id>')
    .replace(/\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{8,}\b/gi, '<id>')
    .replace(/\d+/g, '#')
    .trim();
}

/** Première ligne utile de la pile, sans numéro de colonne */
function premiereLignePile(stack) {
  if (!stack) return '';
  const ligne = String(stack).split('\n').find((l) => /^\s*at\s|@\S+:\d+/.test(l)) ?? '';
  return ligne.trim().replace(/:(\d+):\d+(\)?)$/, ':$1$2');
}

/** Empreinte d'un problème : sha1(composant + message normalisé + 1re ligne de pile) */
export function empreinte(component, message, stack) {
  return createHash('sha1')
    .update(`${component}|${normaliser(message)}|${premiereLignePile(stack)}`)
    .digest('hex')
    .slice(0, 16);
}

/** Adresse IP hachée avec un sel : jamais stockée en clair */
export function hashIp(ip) {
  return createHash('sha256').update(`${config().ipSalt}|${ip ?? 'inconnue'}`).digest('hex').slice(0, 16);
}

const tronquer = (s, max) => (s == null ? null : s.length > max ? `${s.slice(0, max - 1)}…` : s);

/** Retire les clés sensibles (récursif, profondeur bornée) */
function masquer(valeur, profondeur = 0) {
  if (valeur == null || typeof valeur !== 'object') return valeur;
  if (profondeur > 4) return '[profondeur max]';
  if (Array.isArray(valeur)) return valeur.slice(0, 20).map((v) => masquer(v, profondeur + 1));
  const out = {};
  for (const [k, v] of Object.entries(valeur)) {
    out[k] = CLES_SENSIBLES.test(k) ? '[masqué]' : masquer(v, profondeur + 1);
  }
  return out;
}

function contexteJson(contexte) {
  if (contexte == null) return null;
  try {
    const json = JSON.stringify(masquer(contexte));
    if (json === undefined || json === '{}') return null;
    return json.length > 4096 ? JSON.stringify({ tronque: true, debut: json.slice(0, 3900) }) : json;
  } catch {
    return JSON.stringify({ erreur: 'contexte non sérialisable' });
  }
}

/** Assemble une entrée de journal complète (sans l'écrire) */
function construire({ level = 'info', component = 'serveur', message, context, error, req, source = 'server', status, durationMs, ts }) {
  const cfg = config();
  const niveau = NIVEAUX.has(level) ? level : 'info';
  const msg = tronquer(String(message ?? error?.message ?? 'Sans message'), 1000);
  const stack = error?.stack ? tronquer(String(error.stack), 8192) : null;
  const url = req?.url ?? null;
  const st = Number.isFinite(status) ? Number(status) : null;
  return {
    ts: ts ?? new Date().toISOString(),
    level: niveau,
    component: String(component).slice(0, 60),
    source,
    message: msg,
    fingerprint: empreinte(component, msg, stack),
    hint: trouverPiste({ component, message: msg, level: niveau, status: st, url }),
    request_id: req?.requestId ?? null,
    session_id: req?.sessionId ?? null,
    method: req?.method ?? null,
    url: tronquer(url, 500),
    status: st,
    duration_ms: Number.isFinite(durationMs) ? Math.round(durationMs) : null,
    user_agent: tronquer(req?.userAgent ?? null, 300),
    ip_hash: req?.ipHash ?? null,
    stack,
    context: contexteJson(context),
    release: cfg.release,
  };
}

// ---------- Écriture ----------

function insererEnBase(entree) {
  const db = getDb();
  etat.insert ??= db.prepare(
    `INSERT INTO logs (ts, level, component, source, message, fingerprint, hint, request_id, session_id, method, url, status, duration_ms, user_agent, ip_hash, stack, context, release)
     VALUES (@ts, @level, @component, @source, @message, @fingerprint, @hint, @request_id, @session_id, @method, @url, @status, @duration_ms, @user_agent, @ip_hash, @stack, @context, @release)`,
  );
  return Number(etat.insert.run(entree).lastInsertRowid);
}

/** Fichier de secours AAAA-MM-JJ.jsonl : existe même si la base est en panne */
function ecrireFichier(entree, id) {
  try {
    const { logDir } = config();
    if (!etat.dossierPret) {
      mkdirSync(logDir, { recursive: true });
      etat.dossierPret = true;
    }
    appendFileSync(join(logDir, `${entree.ts.slice(0, 10)}.jsonl`), `${JSON.stringify(id ? { id, ...entree } : entree)}\n`);
  } catch (e) {
    try {
      console.error('[journal] écriture fichier impossible :', e?.message ?? e, entree.message);
    } catch {
      /* dernier recours épuisé */
    }
  }
}

/**
 * Journalise une entrée en base ET dans le fichier du jour. Ne lève jamais d'exception.
 * @returns {number | null} l'id en base, ou null si la base est indisponible
 */
export function log(params) {
  try {
    const entree = construire(params ?? {});
    let id = null;
    try {
      id = insererEnBase(entree);
    } catch (e) {
      entree.erreur_base = e?.code ?? String(e?.message ?? e);
    }
    ecrireFichier(entree, id);
    return id;
  } catch (e) {
    try {
      console.error('[journal] échec du logger :', e);
    } catch {
      /* rien à faire */
    }
    return null;
  }
}

// ---------- Rétention ----------

/** Supprime les logs de plus de LOG_RETENTION_DAYS en base et les fichiers .jsonl de plus de 14 jours */
export function purgerAnciens() {
  const { retentionJours, logDir } = config();
  let lignes = 0;
  let fichiers = 0;
  try {
    const limite = new Date(Date.now() - retentionJours * 86400000).toISOString();
    lignes = getDb().prepare('DELETE FROM logs WHERE ts < ?').run(limite).changes;
  } catch {
    /* base indisponible : on réessaiera au prochain passage */
  }
  try {
    const limite = Date.now() - 14 * 86400000;
    for (const f of readdirSync(logDir)) {
      const m = /^(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(f);
      if (m && Date.parse(m[1]) < limite) {
        unlinkSync(join(logDir, f));
        fichiers++;
      }
    }
  } catch {
    /* dossier absent : rien à purger */
  }
  return { lignes, fichiers };
}

/** Au démarrage puis toutes les 24 h */
export function demarrerRetention() {
  if (etat.retention) return;
  purgerAnciens();
  etat.retention = setInterval(purgerAnciens, 86400000);
  etat.retention.unref?.();
}

/** Taille totale du dossier de logs (octets) */
export function tailleDossierLogs() {
  try {
    const { logDir } = config();
    let total = 0;
    for (const f of readdirSync(logDir)) {
      try {
        total += statSync(join(logDir, f)).size;
      } catch {
        /* fichier en cours d'écriture */
      }
    }
    return total;
  } catch {
    return 0;
  }
}
