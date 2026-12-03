// POST /api/souvenirs/[slug] : « Raviver ce souvenir » (1 fois par œuvre et par visiteur)
import { getCollection } from 'astro:content';
import { get } from '../../../lib/db';
import { apiHandler, ErreurHttp, json } from '../../../lib/http';
import { infoRequete, log } from '../../../lib/logger';
import { limiteSouvenirs, limiteSouvenirsIp } from '../../../lib/ratelimit';

export const prerender = false;

let slugs: Set<string> | null = null;
const slugsConnus = async () => (slugs ??= new Set((await getCollection('oeuvres')).map((o) => o.id)));

export const POST = apiHandler('souvenirs', async (ctx) => {
  const slug = String(ctx.params.slug ?? '').slice(0, 80);
  if (!(await slugsConnus()).has(slug)) {
    log({ level: 'warn', component: 'contenu', message: `Slug d'œuvre inconnu demandé à l'API : « ${slug} »`, ctx, status: 404, context: { slug } });
    throw new ErreurHttp(404, { erreur: 'Œuvre inconnue' });
  }
  limiteSouvenirsIp.exiger(ctx.locals.ipHash);
  limiteSouvenirs.exiger(`${ctx.locals.ipHash}:${slug}`);
  const ligne = get<{ count: number }>(
    'souvenirs.raviver',
    `INSERT INTO souvenirs (slug, count, updated_at) VALUES (@slug, 1, @maintenant)
     ON CONFLICT(slug) DO UPDATE SET count = count + 1, updated_at = excluded.updated_at
     RETURNING count`,
    { slug, maintenant: new Date().toISOString() },
    { req: infoRequete(ctx) },
  );
  return json({ slug, count: ligne?.count ?? 1 });
});
