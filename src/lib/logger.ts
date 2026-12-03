// Logger côté Astro : enveloppe typée du cœur partagé (logger-core.mjs)
import type { APIContext } from 'astro';
import { log as logCore } from './logger-core.mjs';

export type Niveau = 'debug' | 'info' | 'warn' | 'error' | 'fatal';

export interface InfoRequete {
  requestId: string | null;
  sessionId: string | null;
  method: string | null;
  url: string | null;
  userAgent: string | null;
  ipHash: string | null;
}

type Contexte = Pick<APIContext, 'locals' | 'request' | 'url'>;

export interface EntreeLog {
  level: Niveau;
  component: string;
  message: string;
  context?: Record<string, unknown>;
  error?: unknown;
  /** Contexte Astro de la requête : request-id, session, méthode, URL, navigateur, IP hachée */
  ctx?: Contexte;
  req?: InfoRequete;
  status?: number;
  durationMs?: number;
  source?: 'server' | 'browser' | 'seed';
}

export function infoRequete(ctx: Contexte): InfoRequete {
  return {
    requestId: ctx.locals.requestId ?? null,
    sessionId: ctx.locals.sessionId ?? null,
    method: ctx.request.method,
    url: ctx.url.pathname + ctx.url.search,
    userAgent: ctx.request.headers.get('user-agent'),
    ipHash: ctx.locals.ipHash ?? null,
  };
}

/** Journalise (base + fichier). Ne lève jamais d'exception. Renvoie l'id du log ou null. */
export function log(e: EntreeLog): number | null {
  const { ctx, req, ...reste } = e;
  return logCore({ ...reste, req: req ?? (ctx ? infoRequete(ctx) : undefined) });
}
