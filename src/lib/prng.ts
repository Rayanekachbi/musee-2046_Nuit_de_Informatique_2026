// Générateur pseudo-aléatoire déterministe : même graine, même artefact, à chaque build

/** Hash FNV-1a 32 bits d'une chaîne */
export function hash32(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32 : petit PRNG rapide, suffisant pour du dessin */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Rng {
  next: () => number;
  range: (min: number, max: number) => number;
  int: (min: number, max: number) => number;
  pick: <T>(arr: readonly T[]) => T;
}

export function rng(graine: string): Rng {
  const r = mulberry32(hash32(graine));
  return {
    next: r,
    range: (min, max) => min + (max - min) * r(),
    int: (min, max) => Math.floor(min + (max - min + 1) * r()),
    pick: (arr) => arr[Math.floor(r() * arr.length)],
  };
}
