// Traitement commun des formulaires visiteurs (marchent sans JS) :
// champ piège anti-robot, limite 5 POST / 10 min / IP hachée, validation zod, journalisation par couche.
import type { APIContext } from 'astro';
import type { z } from 'astro/zod';
import { champsEnErreur } from './http';
import { log } from './logger';
import { limiteFormulaires } from './ratelimit';

export interface ResultatFormulaire {
  valeurs: Record<string, string>;
  erreurs: Record<string, string>;
  statut: number;
  /** Réponse à renvoyer telle quelle (redirection après succès, ou 500 → page « faille temporelle ») */
  reponse?: Response;
}

interface Options<S extends z.ZodType> {
  composant: string;
  schema: S;
  champs: string[];
  enregistrer: (donnees: z.infer<S>) => void;
  redirection: string;
}

export const CHAMP_PIEGE = 'site_web';

export async function traiterFormulaire<S extends z.ZodType>(
  ctx: Pick<APIContext, 'request' | 'locals' | 'url' | 'redirect'>,
  { composant, schema, champs, enregistrer, redirection }: Options<S>,
): Promise<ResultatFormulaire> {
  const vide = Object.fromEntries(champs.map((c) => [c, '']));
  if (ctx.request.method !== 'POST') return { valeurs: vide, erreurs: {}, statut: 200 };

  let fd: FormData;
  try {
    fd = await ctx.request.formData();
  } catch (e) {
    // Corps illisible (robot, envoi tronqué) : refus propre plutôt qu'une page 500
    log({ level: 'warn', component: composant, message: 'Formulaire illisible (corps de requête mal formé)', ctx, status: 400, error: e });
    return { valeurs: vide, erreurs: { _global: "L'envoi n'a pas pu être lu. Réessayez depuis le formulaire." }, statut: 400 };
  }
  const valeurs = Object.fromEntries(champs.map((c) => [c, String(fd.get(c) ?? '')]));

  // Champ piège rempli : c'est un robot. On fait semblant d'accepter.
  if (String(fd.get(CHAMP_PIEGE) ?? '') !== '') {
    log({ level: 'warn', component: composant, message: 'Robot détecté : champ piège rempli', ctx, status: 400 });
    return { valeurs: vide, erreurs: {}, statut: 303, reponse: ctx.redirect(redirection, 303) };
  }

  const limite = limiteFormulaires.verifier(ctx.locals.ipHash);
  if (!limite.ok) {
    log({ level: 'warn', component: composant, message: `Limite de requêtes atteinte sur ${composant}`, ctx, status: 429 });
    const minutes = Math.max(1, Math.ceil(limite.retryApres / 60));
    return {
      valeurs,
      erreurs: { _global: `Trop d'envois depuis votre connexion : réessayez dans ${minutes} minute${minutes > 1 ? 's' : ''}.` },
      statut: 429,
    };
  }

  const r = schema.safeParse(valeurs);
  if (!r.success) {
    const erreurs = champsEnErreur(r.error);
    log({
      level: 'warn',
      component: composant,
      message: `Validation refusée (${Object.keys(erreurs).join(', ')})`,
      ctx,
      status: 400,
      context: { champs: erreurs, longueurs: Object.fromEntries(Object.entries(valeurs).map(([k, v]) => [k, v.length])) },
    });
    return { valeurs, erreurs, statut: 400 };
  }

  try {
    enregistrer(r.data);
    return { valeurs: vide, erreurs: {}, statut: 303, reponse: ctx.redirect(redirection, 303) };
  } catch (e) {
    log({
      level: 'error',
      component: composant,
      message: `Échec de l'enregistrement : ${(e as Error)?.message ?? String(e)}`,
      error: e,
      ctx,
      status: 500,
      context: { longueurs: Object.fromEntries(Object.entries(valeurs).map(([k, v]) => [k, v.length])) },
    });
    // Corps vide + statut 500 : Astro affiche la page « faille temporelle »
    return { valeurs, erreurs: {}, statut: 500, reponse: new Response(null, { status: 500 }) };
  }
}

/** Premier champ en erreur, dans l'ordre du formulaire (reçoit le focus) */
export const premierEnErreur = (champs: string[], erreurs: Record<string, string>) => champs.find((c) => erreurs[c]);
