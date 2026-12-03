// Enveloppe des endpoints d'API : validation zod → 400, limite → 429, exception → 500 avec code incident
import type { APIContext, APIRoute } from 'astro';
import { z } from 'astro/zod';
import { log } from './logger';
import { LimiteAtteinte } from './ratelimit';

export class ErreurHttp extends Error {
  constructor(
    public status: number,
    public corps: Record<string, unknown>,
  ) {
    super(String(corps.erreur ?? status));
  }
}

export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  if (!headers.has('cache-control')) headers.set('cache-control', 'no-store');
  return new Response(JSON.stringify(data), { ...init, headers });
}

/** Champs en erreur d'une validation zod : { champ: message } */
export function champsEnErreur(e: z.ZodError): Record<string, string> {
  const champs: Record<string, string> = {};
  for (const i of e.issues) {
    const cle = i.path.join('.') || '_';
    champs[cle] ??= i.message;
  }
  return champs;
}

export function apiHandler(nom: string, fn: (ctx: APIContext) => Promise<Response> | Response): APIRoute {
  const composant = `api:${nom}`;
  return async (ctx) => {
    try {
      return await fn(ctx);
    } catch (e) {
      if (e instanceof z.ZodError) {
        const champs = champsEnErreur(e);
        log({
          level: 'warn',
          component: composant,
          message: `Validation refusée (${Object.keys(champs).join(', ')})`,
          context: { champs },
          ctx,
          status: 400,
        });
        return json({ erreur: 'Données invalides', champs }, { status: 400 });
      }
      if (e instanceof LimiteAtteinte) {
        log({ level: 'warn', component: composant, message: `Limite de requêtes atteinte sur ${nom}`, ctx, status: 429 });
        return json(
          { erreur: 'Trop de requêtes : réessayez dans un moment' },
          { status: 429, headers: { 'retry-after': String(e.retryApres) } },
        );
      }
      if (e instanceof ErreurHttp) return json(e.corps, { status: e.status });
      const incident = (ctx.locals.requestId ?? '').slice(0, 8);
      log({
        level: 'error',
        component: composant,
        message: `Exception dans l'API ${nom} : ${(e as Error)?.message ?? String(e)}`,
        error: e,
        ctx,
        status: 500,
      });
      return json({ erreur: 'Une erreur est survenue', incident }, { status: 500 });
    }
  };
}

/** Lit un corps JSON ou formulaire (les formulaires marchent aussi sans JS) */
export async function lireCorps(request: Request): Promise<Record<string, unknown>> {
  const type = request.headers.get('content-type') ?? '';
  if (type.includes('application/json')) {
    try {
      const j = await request.json();
      return j && typeof j === 'object' && !Array.isArray(j) ? j : {};
    } catch {
      return {};
    }
  }
  // Corps illisible : objet vide, la validation zod répondra 400 (et non une exception 500)
  const fd = await request.formData().catch(() => new FormData());
  return Object.fromEntries([...fd.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : '']));
}
