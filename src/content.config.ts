import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Les 45 œuvres du musée : un fichier Markdown par œuvre, l'id du fichier sert de slug
const oeuvres = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/oeuvres' }),
  schema: z.object({
    titre: z.string(),
    sousTitre: z.string(),
    annee: z.number().int().min(2006).max(2046),
    statut: z.enum(['archive', 'futur']),
    salle: z.enum(['reseaux', 'vivant', 'planete', 'cosmos', 'communs', 'insolites']),
    qui: z.string(),
    ou: z.string(),
    resume: z.string().max(160),
    ordre: z.number().optional(),
  }),
});

export const collections = { oeuvres };
