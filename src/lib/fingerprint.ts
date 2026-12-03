// Empreintes de problèmes et hachage des IP (implémentation unique dans logger-core.mjs)
export { empreinte, hashIp, normaliser } from './logger-core.mjs';

/** Identifiant de session posé par le navigateur (cookie technique musee_sid), validé */
export function lireSessionId(cookieHeader: string | null | undefined): string | null {
  const m = /(?:^|;\s*)musee_sid=([a-z0-9]{4,24})(?:;|$)/.exec(cookieHeader ?? '');
  return m ? m[1] : null;
}
