// POST /admin/logout : ferme la session admin (journalisé)
import type { APIRoute } from 'astro';
import { fermerSession } from '../../lib/auth';
import { log } from '../../lib/logger';

export const prerender = false;

export const POST: APIRoute = (ctx) => {
  fermerSession(ctx.cookies);
  log({ level: 'info', component: 'auth', message: 'Déconnexion admin', ctx });
  return ctx.redirect('/admin/login?au-revoir=1', 303);
};

export const GET: APIRoute = (ctx) => ctx.redirect('/admin', 302);
