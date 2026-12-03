// Dates : stockées en UTC (ISO 8601), toujours affichées à l'heure de Paris
import { jourParisA, parisVersUtc, partiesParis } from './time-core.mjs';

export { jourParisA, parisVersUtc, partiesParis };

const fmtComplet = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});
const fmtCourt = new Intl.DateTimeFormat('fr-FR', {
  timeZone: 'Europe/Paris',
  day: '2-digit',
  month: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
});
const fmtHeure = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });
const fmtJour = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric' });
const relatif = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });

export const formatParis = (iso: string | Date) => fmtComplet.format(new Date(iso));
export const formatCourt = (iso: string | Date) => fmtCourt.format(new Date(iso));
export const formatJour = (iso: string | Date) => fmtJour.format(new Date(iso));
/** « 16h07 » */
export const formatHeure = (iso: string | Date) => fmtHeure.format(new Date(iso)).replace(':', 'h');

/** « il y a 18 h » */
export function ilYa(iso: string | Date, maintenant = Date.now()): string {
  const s = Math.round((new Date(iso).getTime() - maintenant) / 1000);
  const a = Math.abs(s);
  if (a < 60) return relatif.format(s, 'second');
  if (a < 3600) return relatif.format(Math.round(s / 60), 'minute');
  if (a < 86400 * 2) return relatif.format(Math.round(s / 3600), 'hour');
  return relatif.format(Math.round(s / 86400), 'day');
}

/** Valeur d'un <input type="datetime-local"> (heure de Paris) → Date UTC */
export function depuisSaisieParis(valeur: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(valeur);
  if (!m) return null;
  return parisVersUtc(+m[1], +m[2], +m[3], +m[4], +m[5]);
}

/** Date UTC → valeur pour <input type="datetime-local"> en heure de Paris */
export function versSaisieParis(date: Date): string {
  const p = partiesParis(date);
  const d = (n: number) => String(n).padStart(2, '0');
  return `${p.annee}-${d(p.mois)}-${d(p.jour)}T${d(p.heure)}:${d(p.minute)}`;
}
