// Accès base : requêtes préparées en cache, chronométrées, erreurs SQLite journalisées (composant db)
import type BetterSqlite3 from 'better-sqlite3';
import { getDb } from './logger-core.mjs';
import { log, type InfoRequete } from './logger';

type Params = Record<string, unknown> | unknown[] | undefined;
interface Options {
  /** Autre connexion (ex. lecture seule pour la page chaos) : pas de cache de requêtes */
  db?: BetterSqlite3.Database;
  req?: InfoRequete;
}

/** Erreur métier propre, relancée après journalisation */
export class ErreurBase extends Error {
  constructor(
    message: string,
    public code: string,
    public logId: number | null,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'ErreurBase';
  }
}

const cache = new Map<string, BetterSqlite3.Statement>();
const LENTE_MS = 200;

function preparer(db: BetterSqlite3.Database, sql: string, partage: boolean): BetterSqlite3.Statement {
  if (!partage) return db.prepare(sql);
  let s = cache.get(sql);
  if (!s) {
    s = db.prepare(sql);
    cache.set(sql, s);
  }
  return s;
}

/** Noms des paramètres seulement : jamais leurs valeurs dans les logs */
const nomsParams = (p: Params) => (p === undefined ? [] : Array.isArray(p) ? p.map((_, i) => `?${i + 1}`) : Object.keys(p));
const tableDe = (sql: string) => /\b(?:into|from|update|join)\s+([a-z_][a-z0-9_]*)/i.exec(sql)?.[1] ?? 'inconnue';

function executer(mode: 'run' | 'get' | 'all', label: string, sql: string, params: Params, opts: Options = {}) {
  const debut = performance.now();
  try {
    const db = opts.db ?? getDb();
    const stmt = preparer(db, sql, !opts.db);
    const args = params === undefined ? [] : Array.isArray(params) ? params : [params];
    const res = (stmt[mode] as (...a: unknown[]) => unknown)(...args);
    const duree = performance.now() - debut;
    if (duree > LENTE_MS) {
      log({
        level: 'warn',
        component: 'db',
        message: `Requête lente (${Math.round(duree)} ms) : ${label}`,
        context: { label, sql: stmt.source, table: tableDe(sql), parametres: nomsParams(params) },
        req: opts.req,
        durationMs: duree,
      });
    }
    return res;
  } catch (e) {
    const duree = performance.now() - debut;
    const err = e as { code?: string; message?: string };
    const code = err.code ?? (e instanceof Error ? e.name : 'ERREUR');
    const logId = log({
      level: 'error',
      component: 'db',
      message: `${code} sur ${tableDe(sql)} : ${err.message ?? String(e)}`,
      error: e,
      context: { label, code, sql, table: tableDe(sql), parametres: nomsParams(params), duree_ms: Math.round(duree) },
      req: opts.req,
      durationMs: duree,
    });
    throw new ErreurBase(`Erreur base de données (${code}) pendant « ${label} »`, code, logId, { cause: e });
  }
}

export const run = (label: string, sql: string, params?: Params, opts?: Options) =>
  executer('run', label, sql, params, opts) as BetterSqlite3.RunResult;
export const get = <T>(label: string, sql: string, params?: Params, opts?: Options) =>
  executer('get', label, sql, params, opts) as T | undefined;
export const all = <T>(label: string, sql: string, params?: Params, opts?: Options) =>
  executer('all', label, sql, params, opts) as T[];

/** Nombre de requêtes préparées en cache (affiché sur la page santé) */
export const tailleCacheRequetes = () => cache.size;
