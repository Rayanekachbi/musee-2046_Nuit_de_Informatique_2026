// POST /api/admin/issue : change le statut d'un problème (ouvert, transmis, résolu, ignoré) avec une note
import { z } from 'astro/zod';
import { run } from '../../../lib/db';
import { apiHandler, lireCorps } from '../../../lib/http';
import { infoRequete } from '../../../lib/logger';

export const prerender = false;

const Statut = z.object({
  fingerprint: z.string().regex(/^[0-9a-f]{8,40}$/),
  status: z.enum(['ouvert', 'transmis', 'resolu', 'ignore']),
  note: z.string().trim().max(500).optional().default(''),
  retour: z.string().max(200).optional().default('/admin/problemes'),
});

export const POST = apiHandler('admin-issue', async (ctx) => {
  const d = Statut.parse(await lireCorps(ctx.request));
  run(
    'issue.statut',
    `INSERT INTO issue_status (fingerprint, status, note, updated_at) VALUES (@fingerprint, @status, @note, @maintenant)
     ON CONFLICT(fingerprint) DO UPDATE SET status = excluded.status, note = excluded.note, updated_at = excluded.updated_at`,
    { fingerprint: d.fingerprint, status: d.status, note: d.note || null, maintenant: new Date().toISOString() },
    { req: infoRequete(ctx) },
  );
  return ctx.redirect(/^\/admin(\/|$)/.test(d.retour) ? d.retour : '/admin/problemes', 303);
});
