// Variables d'environnement : process.env en production (Express), import.meta.env en dev (Vite)
export function env(nom: string, defaut?: string): string | undefined {
  const v = process.env[nom] ?? (import.meta.env as Record<string, string | undefined>)[nom];
  return v === undefined || v === '' ? defaut : v;
}

export const estProd = () => import.meta.env.PROD;
