// Compteurs « ravivé N fois » : un seul fetch partagé par tous les scripts de la page
let promesse: Promise<Record<string, number> | null> | null = null;

export function chargerSouvenirs(): Promise<Record<string, number> | null> {
  promesse ??= fetch('/api/souvenirs', { headers: { accept: 'application/json' } })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (j && typeof j.compteurs === 'object' ? (j.compteurs as Record<string, number>) : null))
    .catch(() => null);
  return promesse;
}
