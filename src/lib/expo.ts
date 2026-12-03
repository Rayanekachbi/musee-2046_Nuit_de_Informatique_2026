// Rotation des expositions éphémères : utilisé côté serveur ET dans les scripts navigateur

/** Heure, minute et seconde à Paris pour une date donnée */
export function heureParis(date = new Date()): { h: number; m: number; s: number } {
  const parts = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(date);
  const val = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { h: val('hour') % 24, m: val('minute'), s: val('second') };
}

/** Index de l'exposition en cours (0 à 3) et secondes avant la fermeture */
export function creneauCourant(date = new Date()): { index: number; resteSecondes: number } {
  const { h, m, s } = heureParis(date);
  const index = Math.floor(h / 6);
  return { index, resteSecondes: ((index + 1) * 6 - h) * 3600 - m * 60 - s };
}

/** 9735 → « 02:42:15 » */
export function formatRebours(secondes: number): string {
  const t = Math.max(0, Math.floor(secondes));
  return [Math.floor(t / 3600), Math.floor((t % 3600) / 60), t % 60].map((n) => String(n).padStart(2, '0')).join(':');
}
