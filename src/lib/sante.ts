// Diagnostic de santé partagé par /api/health (public) et /admin/sante (détaillé)
import { statSync } from 'node:fs';
import { config, getDb } from './logger-core.mjs';

const mo = (o: number) => Math.round((o / 1048576) * 10) / 10;

export function diagnosticSante() {
  const cfg = config();
  const debut = performance.now();
  let ok = false;
  let erreur: string | null = null;
  try {
    getDb().prepare('SELECT 1').get();
    ok = true;
  } catch (e) {
    erreur = (e as { code?: string }).code ?? (e as Error).message;
  }
  const latenceMs = Math.round((performance.now() - debut) * 100) / 100;
  const m = process.memoryUsage();
  let tailleBase = 0;
  try {
    tailleBase = statSync(cfg.databasePath).size;
    tailleBase += statSync(`${cfg.databasePath}-wal`).size;
  } catch {
    /* pas encore de fichier WAL */
  }
  return {
    base: { ok, latenceMs, erreur, tailleMo: mo(tailleBase) },
    memoire: { rssMo: mo(m.rss), heapUtiliseMo: mo(m.heapUsed), heapTotalMo: mo(m.heapTotal), externeMo: mo(m.external), budgetMo: 300 },
    uptimeS: Math.round(process.uptime()),
    node: process.version,
    release: cfg.release as string,
  };
}
