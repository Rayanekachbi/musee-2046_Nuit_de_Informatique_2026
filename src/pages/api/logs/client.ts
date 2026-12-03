// POST /api/logs/client : lots d'erreurs envoyés par le navigateur (sendBeacon).
// Lot ≤ 20, tailles bornées, 60 envois / min / IP hachée, composant imposé « front », source « browser ».
import { z } from 'astro/zod';
import { apiHandler, ErreurHttp } from '../../../lib/http';
import { log } from '../../../lib/logger';
import { limiteLogsClient } from '../../../lib/ratelimit';

export const prerender = false;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const Evenement = z.object({
  level: z.enum(['debug', 'info', 'warn', 'error']).catch('error'),
  message: z.string().min(1).max(500),
  url: z.string().max(300).optional(),
  ts: z.string().max(40).optional(),
  sessionId: z.string().regex(/^[a-z0-9]{4,24}$/).optional(),
  context: z.record(z.string(), z.unknown()).optional(),
});
const Lot = z.array(Evenement).min(1).max(20);

export const POST = apiHandler('logs-client', async (ctx) => {
  limiteLogsClient.exiger(ctx.locals.ipHash);
  const brut = await ctx.request.text();
  if (brut.length > 64000) throw new ErreurHttp(413, { erreur: 'Lot trop volumineux' });
  let donnees: unknown;
  try {
    donnees = JSON.parse(brut);
  } catch {
    log({ level: 'warn', component: 'api:logs-client', message: 'Lot de logs navigateur illisible (JSON invalide)', ctx, status: 400 });
    throw new ErreurHttp(400, { erreur: 'JSON invalide' });
  }
  const lot = Lot.parse(donnees);
  const userAgent = ctx.request.headers.get('user-agent');
  for (const e of lot) {
    const { stack, requestId, ...reste } = e.context ?? {};
    // Un fetch en échec porte le x-request-id de la réponse serveur : le log front rejoint la chronologie du back
    const rid = typeof requestId === 'string' && UUID.test(requestId) ? requestId.toLowerCase() : null;
    log({
      level: e.level,
      component: 'front',
      source: 'browser',
      message: e.message,
      error: typeof stack === 'string' && stack ? { message: e.message, stack: stack.slice(0, 8000) } : undefined,
      context: { ...reste, horodatageNavigateur: e.ts ?? null },
      status: typeof reste.status === 'number' ? reste.status : undefined,
      req: {
        requestId: rid,
        sessionId: e.sessionId ?? ctx.locals.sessionId,
        method: null,
        url: e.url ?? null,
        userAgent,
        ipHash: ctx.locals.ipHash,
      },
    });
  }
  return new Response(null, { status: 204 });
});
