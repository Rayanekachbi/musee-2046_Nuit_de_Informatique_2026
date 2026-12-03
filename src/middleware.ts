// Middleware Astro (routes rendues à la demande uniquement) :
// request-id, IP hachée, session, protection de l'admin, journal des 404/5xx et des exceptions.
import { defineMiddleware } from 'astro:middleware';
import { randomUUID } from 'node:crypto';
import { hashIp, lireSessionId } from './lib/fingerprint';
import { estAdmin } from './lib/auth';
import { log } from './lib/logger';

export const onRequest = defineMiddleware(async (ctx, next) => {
  if (ctx.isPrerendered) return next();
  const L = ctx.locals;

  // En production, Express fournit déjà ces valeurs ; en dev, on les crée ici
  if (!L.requestId) {
    L.requestId = ctx.request.headers.get('x-request-id') ?? randomUUID();
    let ip = 'inconnue';
    try {
      ip = ctx.clientAddress;
    } catch {
      /* adresse indisponible */
    }
    L.ipHash = hashIp(ip);
    L.sessionId = lireSessionId(ctx.request.headers.get('cookie'));
  }

  const chemin = ctx.url.pathname.replace(/\/+$/, '') || '/';
  const zoneAdmin = (chemin === '/admin' || chemin.startsWith('/admin/')) && chemin !== '/admin/login';
  const apiAdmin = chemin.startsWith('/api/admin/');
  if (zoneAdmin || apiAdmin) {
    if (!estAdmin(ctx.cookies)) {
      if (apiAdmin) {
        return new Response(JSON.stringify({ erreur: 'Authentification requise' }), {
          status: 401,
          headers: { 'content-type': 'application/json; charset=utf-8' },
        });
      }
      return ctx.redirect(`/admin/login?suite=${encodeURIComponent(ctx.url.pathname + ctx.url.search)}`, 302);
    }
    L.admin = true;
  }

  let reponse: Response;
  try {
    reponse = await next();
  } catch (e) {
    log({
      level: 'error',
      component: 'serveur',
      message: `Exception pendant le rendu de ${chemin} : ${(e as Error)?.message ?? String(e)}`,
      error: e,
      ctx,
      status: 500,
    });
    throw e; // Astro affiche la page 500
  }

  // Sans Express (dev), c'est ici que les 404 et 5xx des routes dynamiques sont journalisés
  if (!L.fromExpress) {
    if (reponse.status === 404) {
      log({ level: 'warn', component: 'serveur', message: `404 Not Found : ${ctx.request.method} ${chemin}`, ctx, status: 404 });
    } else if (reponse.status >= 500) {
      log({ level: 'error', component: 'serveur', message: `${reponse.status} sur ${ctx.request.method} ${chemin}`, ctx, status: reponse.status });
    }
  }
  try {
    reponse.headers.set('x-request-id', L.requestId);
    if (zoneAdmin || apiAdmin || chemin === '/admin/login') reponse.headers.set('cache-control', 'no-store');
  } catch {
    /* en-têtes immuables (réponse de redirection) */
  }
  return reponse;
});
