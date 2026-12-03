// POST /api/report : « Signaler un problème ». JSON (avec JS) ou formulaire classique (sans JS).
import { z } from 'astro/zod';
import { apiHandler, json, lireCorps } from '../../lib/http';
import { log } from '../../lib/logger';
import { limiteSignalements } from '../../lib/ratelimit';

export const prerender = false;

const ErreurClient = z
  .object({ level: z.string().max(10).optional(), message: z.string().max(500).optional(), url: z.string().max(300).optional(), ts: z.string().max(40).optional() })
  .passthrough();

const Signalement = z.object({
  message: z.string().trim().min(5, 'Au moins 5 caractères').max(1000, '1000 caractères maximum'),
  url: z.string().max(500).optional().default(''),
  incident: z.string().max(40).optional().default(''),
  dateNavigateur: z.string().max(120).optional(),
  sessionId: z.string().regex(/^[a-z0-9]{4,24}$/).nullish(),
  erreurs: z.array(ErreurClient).max(10).optional().default([]),
});

const echapper = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const POST = apiHandler('report', async (ctx) => {
  const formulaire = !(ctx.request.headers.get('content-type') ?? '').includes('application/json');
  const corps = Signalement.parse(await lireCorps(ctx.request));
  limiteSignalements.exiger(ctx.locals.ipHash);

  const reference = `REF-${ctx.locals.requestId.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
  const apercu = corps.message.replace(/\s+/g, ' ').slice(0, 160);
  log({
    level: 'warn',
    component: 'signalement',
    message: `Signalement visiteur « ${apercu} »`,
    ctx,
    context: {
      reference,
      message: corps.message,
      page: corps.url,
      incident: corps.incident || null,
      dateNavigateur: corps.dateNavigateur ?? null,
      erreursRecentes: corps.erreurs,
    },
    req: {
      requestId: ctx.locals.requestId,
      sessionId: corps.sessionId ?? ctx.locals.sessionId,
      method: 'POST',
      url: corps.url ? corps.url.slice(0, 300) : ctx.url.pathname,
      userAgent: ctx.request.headers.get('user-agent'),
      ipHash: ctx.locals.ipHash,
    },
  });

  if (formulaire) {
    // Sans JavaScript : petite page de confirmation
    const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Signalement envoyé — Musée 2046</title></head><body style="font-family:system-ui,sans-serif;background:#EFECE6;color:#0D0D0D;padding:2rem;line-height:1.6"><main><h1>Merci.</h1><p role="status">Votre référence : <strong>${echapper(reference)}</strong>. Donnez-la à l'équipe si besoin.</p><p><a href="${echapper(corps.url.startsWith('/') ? corps.url : '/')}">Revenir à la page précédente</a></p></main></body></html>`;
    return new Response(html, { status: 201, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
  return json({ reference }, { status: 201 });
});
