// GET /api/admin/export?format=csv|json&<filtres du journal> : export lu en flux (stmt.iterate),
// jamais chargé en entier. Connexion en lecture seule dédiée : la connexion principale reste libre.
import Database from 'better-sqlite3';
import { apiHandler } from '../../../lib/http';
import { lireFiltres } from '../../../lib/journal-admin';
import { config } from '../../../lib/logger-core.mjs';

export const prerender = false;

const COLONNES = [
  'id', 'ts', 'level', 'component', 'source', 'message', 'fingerprint', 'hint', 'request_id', 'session_id',
  'method', 'url', 'status', 'duration_ms', 'user_agent', 'ip_hash', 'stack', 'context', 'release',
] as const;

const champCsv = (v: unknown) => {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const GET = apiHandler('export', (ctx) => {
  const { where, args } = lireFiltres(ctx.url.searchParams);
  const csv = ctx.url.searchParams.get('format') !== 'json';
  const db = new Database(config().databasePath, { readonly: true, fileMustExist: true });
  const lignes = db
    .prepare(`SELECT ${COLONNES.join(', ')} FROM logs WHERE ${where} ORDER BY ts DESC, id DESC LIMIT 100000`)
    .iterate(...args) as IterableIterator<Record<string, unknown>>;
  const enc = new TextEncoder();
  let premier = true;
  let ferme = false;
  const fermer = () => {
    if (ferme) return;
    ferme = true;
    try {
      lignes.return?.();
    } catch {
      /* itérateur déjà terminé */
    }
    db.close();
  };

  const flux = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(enc.encode(csv ? `﻿${COLONNES.join(';')}\r\n` : '[\n'));
    },
    pull(c) {
      // 200 lignes par morceau : mémoire constante, quel que soit le volume exporté
      let morceau = '';
      for (let i = 0; i < 200; i++) {
        const r = lignes.next();
        if (r.done) {
          if (!csv) morceau += '\n]\n';
          if (morceau) c.enqueue(enc.encode(morceau));
          c.close();
          fermer();
          return;
        }
        if (csv) morceau += `${COLONNES.map((k) => champCsv(r.value[k])).join(';')}\r\n`;
        else {
          morceau += `${premier ? '' : ',\n'}${JSON.stringify(r.value)}`;
          premier = false;
        }
      }
      c.enqueue(enc.encode(morceau));
    },
    cancel() {
      fermer();
    },
  });

  const date = new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  return new Response(flux, {
    headers: {
      'content-type': csv ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8',
      'content-disposition': `attachment; filename="journal-musee-2046-${date}.${csv ? 'csv' : 'json'}"`,
      'cache-control': 'no-store',
    },
  });
});
