// GET /api/health : diagnostic public (sans détails sensibles) — base, mémoire, uptime
import { diagnosticSante } from '../../lib/sante';
import { apiHandler, json } from '../../lib/http';

export const prerender = false;

export const GET = apiHandler('health', () => {
  const d = diagnosticSante();
  return json(
    {
      statut: d.base.ok ? 'ok' : 'degrade',
      base: { ok: d.base.ok, latenceMs: d.base.latenceMs },
      memoire: d.memoire,
      uptimeS: d.uptimeS,
      node: d.node,
      release: d.release,
      horodatage: new Date().toISOString(),
    },
    { status: d.base.ok ? 200 : 503 },
  );
});
