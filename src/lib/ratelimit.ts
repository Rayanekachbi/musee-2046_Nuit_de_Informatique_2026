// Limiteur à fenêtre glissante en mémoire. La Map est plafonnée à 5 000 clés (les plus anciennes
// sont évincées) et nettoyée toutes les 60 s : la mémoire ne peut pas grossir sans limite.
const MAX_CLES = 5000;

export class LimiteAtteinte extends Error {
  constructor(public retryApres: number) {
    super('Trop de requêtes');
    this.name = 'LimiteAtteinte';
  }
}

export interface Limiteur {
  verifier: (cle: string) => { ok: boolean; reste: number; retryApres: number };
  exiger: (cle: string) => void;
  taille: () => number;
}

const tous = new Map<string, Limiteur>();

export function creerLimiteur(nom: string, max: number, fenetreMs: number): Limiteur {
  const existant = tous.get(nom);
  if (existant) return existant;
  const seaux = new Map<string, number[]>();
  const nettoyage = setInterval(() => {
    const limite = Date.now() - fenetreMs;
    for (const [cle, horodatages] of seaux) {
      const restants = horodatages.filter((t) => t > limite);
      if (restants.length) seaux.set(cle, restants);
      else seaux.delete(cle);
    }
  }, 60000);
  nettoyage.unref?.();

  const limiteur: Limiteur = {
    verifier(cle) {
      const maintenant = Date.now();
      const limite = maintenant - fenetreMs;
      const h = (seaux.get(cle) ?? []).filter((t) => t > limite);
      seaux.delete(cle); // réinsertion en fin : la Map garde l'ordre d'usage (LRU)
      if (h.length >= max) {
        seaux.set(cle, h);
        return { ok: false, reste: 0, retryApres: Math.max(1, Math.ceil((h[0] + fenetreMs - maintenant) / 1000)) };
      }
      h.push(maintenant);
      seaux.set(cle, h);
      if (seaux.size > MAX_CLES) seaux.delete(seaux.keys().next().value as string);
      return { ok: true, reste: max - h.length, retryApres: 0 };
    },
    exiger(cle) {
      const r = limiteur.verifier(cle);
      if (!r.ok) throw new LimiteAtteinte(r.retryApres);
    },
    taille: () => seaux.size,
  };
  tous.set(nom, limiteur);
  return limiteur;
}

// Limiteurs du musée
export const limiteFormulaires = creerLimiteur('formulaires', 5, 10 * 60000); // livre d'or + propositions
export const limiteSignalements = creerLimiteur('signalements', 5, 10 * 60000);
export const limiteConnexion = creerLimiteur('connexion', 5, 15 * 60000);
export const limiteLogsClient = creerLimiteur('logs-client', 60, 60000);
export const limiteSouvenirs = creerLimiteur('souvenirs', 1, 6 * 3600000); // clé : ip + œuvre
export const limiteSouvenirsIp = creerLimiteur('souvenirs-ip', 60, 10 * 60000);

/** Nombre total de clés en mémoire (page santé) */
export const clesEnMemoire = () => [...tous.values()].reduce((n, l) => n + l.taille(), 0);
