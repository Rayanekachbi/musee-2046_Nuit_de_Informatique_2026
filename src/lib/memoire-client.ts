// Mesure de la mémoire côté navigateur (jamais deux mesures en parallèle)

export interface MesureMemoire {
  octets: number;
  methode: 'measureUserAgentSpecificMemory' | 'performance.memory';
}

interface PerfEtendue extends Performance {
  measureUserAgentSpecificMemory?: () => Promise<{ bytes: number }>;
  memory?: { usedJSHeapSize: number };
}

let enCours: Promise<MesureMemoire | null> | null = null;

/** Valeur instantanée (tas JS, Chrome) en attendant la mesure précise, qui peut prendre plusieurs secondes */
export function mesureRapide(): MesureMemoire | null {
  const perf = performance as PerfEtendue;
  return perf.memory?.usedJSHeapSize ? { octets: perf.memory.usedJSHeapSize, methode: 'performance.memory' } : null;
}

export function mesurerMemoire(): Promise<MesureMemoire | null> {
  if (enCours) return enCours;
  const perf = performance as PerfEtendue;
  enCours = (async () => {
    try {
      // API précise : exige crossOriginIsolated (en-têtes COOP + COEP posés par Express)
      if (self.crossOriginIsolated && typeof perf.measureUserAgentSpecificMemory === 'function') {
        const r = await perf.measureUserAgentSpecificMemory();
        return { octets: r.bytes, methode: 'measureUserAgentSpecificMemory' as const };
      }
    } catch {
      /* on retombe sur l'API Chrome historique */
    }
    if (perf.memory?.usedJSHeapSize) return { octets: perf.memory.usedJSHeapSize, methode: 'performance.memory' as const };
    return null;
  })().finally(() => {
    enCours = null;
  });
  return enCours;
}
