// POST /api/admin/chaos : provoque volontairement une panne (démo jury) et renvoie l'id du log créé
import Database from 'better-sqlite3';
import { all, ErreurBase, get, run } from '../../../lib/db';
import { apiHandler, ErreurHttp, json, lireCorps } from '../../../lib/http';
import { infoRequete, log } from '../../../lib/logger';
import { config, getDb } from '../../../lib/logger-core.mjs';

export const prerender = false;

/** Fonction SQL qui bloque n ms : sert à simuler une requête lente */
const avecAttente = new WeakSet<object>();
function fonctionAttente() {
  const db = getDb();
  if (avecAttente.has(db)) return;
  db.function('chaos_attente', (ms: unknown) => {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Math.min(5000, Number(ms) || 0));
    return 1;
  });
  avecAttente.add(db);
}

/** Exécute une opération censée échouer et renvoie le log créé par la couche db */
function attendreErreur(fn: () => unknown) {
  try {
    fn();
    return json({ message: 'Aucune erreur : la panne ne s’est pas produite (inattendu).' });
  } catch (e) {
    if (e instanceof ErreurBase) return json({ logId: e.logId, message: `${e.message} : log db créé.` });
    throw e;
  }
}

export const POST = apiHandler('chaos', async (ctx) => {
  const corps = await lireCorps(ctx.request);
  const action = String(corps.action ?? '');
  const req = infoRequete(ctx);
  const maintenant = new Date().toISOString();

  switch (action) {
    case 'trouver': {
      // Retrouve le log navigateur portant le marqueur hexadécimal de la page chaos
      const m = String(corps.marqueur ?? '').replace(/[^0-9a-f]/gi, '').slice(0, 24);
      if (m.length < 6) return json({ logId: null });
      const r = get<{ id: number }>(
        'chaos.trouver',
        "SELECT id FROM logs WHERE source = 'browser' AND message LIKE ? ORDER BY id DESC LIMIT 1",
        [`%${m}%`],
        { req },
      );
      return json({ logId: r?.id ?? null });
    }
    case 'sql-invalide':
      return attendreErreur(() => all('chaos.sql-invalide', 'SELEC * FROM livre_or', undefined, { req }));
    case 'contrainte':
      return attendreErreur(() =>
        run(
          'chaos.contrainte',
          'INSERT INTO livre_or (pseudo, message, created_at) VALUES (@pseudo, @message, @created_at)',
          { pseudo: 'Chaos', message: 'x'.repeat(600), created_at: maintenant },
          { req },
        ),
      );
    case 'lecture-seule': {
      const lectureSeule = new Database(config().databasePath, { readonly: true, fileMustExist: true });
      try {
        return attendreErreur(() =>
          run('chaos.lecture-seule', "INSERT INTO souvenirs (slug, count, updated_at) VALUES ('chaos', 0, ?)", [maintenant], { db: lectureSeule, req }),
        );
      } finally {
        lectureSeule.close();
      }
    }
    case 'lente': {
      fonctionAttente();
      get('chaos.requete-lente', 'SELECT chaos_attente(2500) AS ok', undefined, { req });
      const r = get<{ id: number }>(
        'chaos.trouver-lente',
        "SELECT id FROM logs WHERE request_id = ? AND component = 'db' ORDER BY id DESC LIMIT 1",
        [ctx.locals.requestId],
      );
      return json({ logId: r?.id ?? null, message: 'Requête de 2,5 s : log db « requête lente », puis log serveur à la fin de la réponse.' });
    }
    case 'externe': {
      const url = 'http://10.255.255.1/';
      const debut = performance.now();
      try {
        await fetch(url, { signal: AbortSignal.timeout(1500) });
        return json({ message: 'Le service a répondu (inattendu).' });
      } catch (e) {
        const logId = log({
          level: 'error',
          component: 'externe',
          message: `Service externe injoignable : délai de 1500 ms dépassé (${url})`,
          error: e,
          ctx,
          context: { url, timeoutMs: 1500, dureeMs: Math.round(performance.now() - debut), erreur: (e as Error).name },
        });
        return json({ logId, message: 'Appel sortant abandonné après 1,5 s : log externe créé.' });
      }
    }
    case 'http500':
      throw new Error("Chaos : exception volontaire dans l'API");
    case 'rejet-serveur':
      // Volontairement sans gestionnaire : process.on('unhandledRejection') journalise un fatal
      void Promise.reject(new Error('Chaos : promesse rejetée côté serveur sans gestionnaire'));
      return json({ message: 'Promesse rejetée sans gestionnaire : un log fatal est créé, le serveur continue.' });
    default:
      throw new ErreurHttp(400, { erreur: 'Action inconnue' });
  }
});
