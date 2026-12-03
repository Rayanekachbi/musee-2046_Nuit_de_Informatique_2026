// Authentification admin : mot de passe comparé en temps constant, cookie « expiration.signature_HMAC »
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { AstroCookies } from 'astro';
import { env } from './env';

export const COOKIE_ADMIN = 'musee_admin';
export const MOT_DE_PASSE_EXEMPLE = 'change-moi-nuitdelinfo';
const DUREE_MS = 8 * 3600 * 1000; // 8 h

let secretEphemere: string | null = null;
function secret(): string {
  const s = env('SESSION_SECRET');
  if (s && s.length >= 16 && !s.startsWith('remplace-moi')) return s;
  // Sans secret configuré : secret aléatoire, les sessions ne survivent pas à un redémarrage
  secretEphemere ??= randomBytes(32).toString('hex');
  return secretEphemere;
}

const sha256 = (s: string) => createHash('sha256').update(s).digest();
const signer = (exp: string) => createHmac('sha256', secret()).update(exp).digest('base64url');

export const motDePasseParDefaut = () => env('ADMIN_PASSWORD', MOT_DE_PASSE_EXEMPLE) === MOT_DE_PASSE_EXEMPLE;

/** Comparaison en temps constant sur les empreintes (même longueur garantie) */
export function motDePasseValide(saisi: string): boolean {
  const attendu = env('ADMIN_PASSWORD', MOT_DE_PASSE_EXEMPLE)!;
  return timingSafeEqual(sha256(saisi), sha256(attendu));
}

export function creerJeton(maintenant = Date.now()): string {
  const exp = String(maintenant + DUREE_MS);
  return `${exp}.${signer(exp)}`;
}

export function jetonValide(jeton: string | undefined): boolean {
  if (!jeton) return false;
  const [exp, sig] = jeton.split('.');
  if (!exp || !sig || !/^\d{10,16}$/.test(exp) || Number(exp) < Date.now()) return false;
  const attendu = Buffer.from(signer(exp));
  const recu = Buffer.from(sig);
  return attendu.length === recu.length && timingSafeEqual(attendu, recu);
}

export const estAdmin = (cookies: AstroCookies) => jetonValide(cookies.get(COOKIE_ADMIN)?.value);

const cookieSecure = () => import.meta.env.PROD && env('COOKIE_SECURE', 'true') !== 'false';

export function ouvrirSession(cookies: AstroCookies) {
  cookies.set(COOKIE_ADMIN, creerJeton(), {
    httpOnly: true,
    sameSite: 'strict',
    secure: cookieSecure(),
    path: '/',
    maxAge: DUREE_MS / 1000,
  });
}

export function fermerSession(cookies: AstroCookies) {
  cookies.delete(COOKIE_ADMIN, { path: '/' });
}
