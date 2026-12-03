// Netteté d'un souvenir : plus il est ravivé, plus son artefact est net (0,45 → 1)
export const nettete = (count: number) => 0.45 + 0.55 * Math.min(1, Math.log10(1 + Math.max(0, count)) / 2);
