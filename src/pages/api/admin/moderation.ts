// POST /api/admin/moderation : masque ou affiche un message du livre d'or ou un souvenir déposé
import { z } from 'astro/zod';
import { run } from '../../../lib/db';
import { apiHandler, lireCorps } from '../../../lib/http';
import { infoRequete } from '../../../lib/logger';

export const prerender = false;

const Moderation = z.object({
  table: z.enum(['livre_or', 'propositions']),
  id: z.coerce.number().int().positive(),
  action: z.enum(['masquer', 'afficher']),
});

export const POST = apiHandler('admin-moderation', async (ctx) => {
  const d = Moderation.parse(await lireCorps(ctx.request));
  // Nom de table issu d'une liste fermée (zod enum) : jamais de saisie libre dans le SQL
  run(`moderation.${d.table}`, `UPDATE ${d.table} SET hidden = ? WHERE id = ?`, [d.action === 'masquer' ? 1 : 0, d.id], {
    req: infoRequete(ctx),
  });
  return ctx.redirect('/admin/moderation?fait=1', 303);
});
