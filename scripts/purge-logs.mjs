// npm run purge:logs : applique la rétention (LOG_RETENTION_DAYS en base, 14 jours pour les fichiers .jsonl).
// npm run purge:logs -- --demo : supprime aussi tous les logs de démonstration (source = 'seed').
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
try {
  process.loadEnvFile();
} catch {
  /* pas de .env */
}
const { config, fermerDb, getDb, purgerAnciens } = await import('../src/lib/logger-core.mjs');

const { lignes, fichiers } = purgerAnciens();
console.log(`Rétention (${config().retentionJours} jours) : ${lignes} log(s) supprimé(s) en base, ${fichiers} fichier(s) .jsonl supprimé(s).`);
if (process.argv.includes('--demo')) {
  const n = getDb().prepare("DELETE FROM logs WHERE source = 'seed'").run().changes;
  console.log(`Démo : ${n} log(s) 'seed' supprimé(s).`);
}
fermerDb();
