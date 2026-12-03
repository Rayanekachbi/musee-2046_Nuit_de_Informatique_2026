// GET /api/souvenirs : tous les compteurs « ravivé N fois » en un seul JSON (cache HTTP 30 s)
import { all } from '../../../lib/db';
import { apiHandler, json } from '../../../lib/http';
import { infoRequete } from '../../../lib/logger';

export const prerender = false;

export const GET = apiHandler('souvenirs', (ctx) => {
  const lignes = all<{ slug: string; count: number }>('souvenirs.tous', 'SELECT slug, count FROM souvenirs', undefined, {
    req: infoRequete(ctx),
  });
  const compteurs = Object.fromEntries(lignes.map((l) => [l.slug, l.count]));
  return json({ compteurs }, { headers: { 'cache-control': 'public, max-age=30' } });
});
