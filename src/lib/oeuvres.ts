// Accès aux œuvres : tri chronologique, numérotation « N° 03.04 », voisins
import { getCollection, type CollectionEntry } from 'astro:content';
import { SALLES, type SalleSlug } from '../data/salles';

export type Oeuvre = CollectionEntry<'oeuvres'>;

const parAnnee = (a: Oeuvre, b: Oeuvre) =>
  a.data.annee - b.data.annee || (a.data.ordre ?? 0) - (b.data.ordre ?? 0) || a.data.titre.localeCompare(b.data.titre, 'fr');

let cache: Oeuvre[] | null = null;

/** Toutes les œuvres, triées par année */
export async function toutesLesOeuvres(): Promise<Oeuvre[]> {
  if (!cache) cache = (await getCollection('oeuvres')).sort(parAnnee);
  return cache;
}

export async function oeuvresDeLaSalle(salle: SalleSlug): Promise<Oeuvre[]> {
  return (await toutesLesOeuvres()).filter((o) => o.data.salle === salle);
}

/** Numéro d'inventaire : « 03.04 » = salle 03, 4e œuvre par ordre chronologique */
export async function numeroInventaire(o: Oeuvre): Promise<string> {
  const salle = SALLES.find((s) => s.slug === o.data.salle);
  const rang = (await oeuvresDeLaSalle(o.data.salle)).findIndex((x) => x.id === o.id) + 1;
  return `${salle?.numero ?? '00'}.${String(rang).padStart(2, '0')}`;
}

export async function compterParSalle(): Promise<Record<SalleSlug, number>> {
  const res = Object.fromEntries(SALLES.map((s) => [s.slug, 0])) as Record<SalleSlug, number>;
  for (const o of await toutesLesOeuvres()) res[o.data.salle]++;
  return res;
}

/** Texte alternatif des artefacts */
export const labelArtefact = (titre: string) => `Artefact génératif de l'œuvre « ${titre} »`;
