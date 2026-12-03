// Heure de Paris (JS pur, partagé par le code Astro et les scripts) : stockage en UTC, affichage à Paris
const FUSEAU = 'Europe/Paris';
const parties = new Intl.DateTimeFormat('en-GB', {
  timeZone: FUSEAU,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

/** Composantes de la date à Paris */
export function partiesParis(date = new Date()) {
  const p = Object.fromEntries(parties.formatToParts(date).map((x) => [x.type, x.value]));
  return { annee: +p.year, mois: +p.month, jour: +p.day, heure: +p.hour % 24, minute: +p.minute, seconde: +p.second };
}

/** Décalage Paris − UTC (ms) à un instant donné */
function decalage(date) {
  const p = partiesParis(date);
  return Date.UTC(p.annee, p.mois - 1, p.jour, p.heure, p.minute, p.seconde) - Math.floor(date.getTime() / 1000) * 1000;
}

/** Heure « murale » de Paris → instant UTC (gère l'heure d'été en deux passes) */
export function parisVersUtc(annee, mois, jour, heure = 0, minute = 0, seconde = 0) {
  const naif = Date.UTC(annee, mois - 1, jour, heure, minute, seconde);
  let t = naif - decalage(new Date(naif));
  t = naif - decalage(new Date(t));
  return new Date(t);
}

/** Instant UTC correspondant à « hier, hh:mm » heure de Paris (décalage de jours possible) */
export function jourParisA(decalageJours, heure, minute, maintenant = new Date()) {
  const p = partiesParis(maintenant);
  const ref = new Date(Date.UTC(p.annee, p.mois - 1, p.jour + decalageJours));
  return parisVersUtc(ref.getUTCFullYear(), ref.getUTCMonth() + 1, ref.getUTCDate(), heure, minute);
}
