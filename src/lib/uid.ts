// Identifiants uniques pour les id SVG (un compteur suffit : unicité dans la page)
let compteur = 0;
export const uid = (prefixe: string) => `${prefixe}-${(++compteur).toString(36)}`;
