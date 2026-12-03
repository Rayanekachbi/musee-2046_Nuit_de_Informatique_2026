// Artefacts génératifs : SVG calculé au build, zéro JS, zéro image.
// Les primitives sont regroupées par style dans quelques <path> : ≤ 5 éléments par artefact.
import { rng, type Rng } from './prng';

export type ArtSize = 's' | 'm' | 'l';
export type ArtMotif = 'reseaux' | 'vivant' | 'planete' | 'cosmos' | 'communs' | 'insolites';

type Pt = [number, number];
interface Calques { t: string; k: string; d: string; a: string; as: string }

const C = 100;
const r0 = (v: number) => Math.round(v);
const P = (x: number, y: number) => `${r0(x)} ${r0(y)}`;
const taille = <T>(s: ArtSize, v: [T, T, T]): T => (s === 's' ? v[0] : s === 'm' ? v[1] : v[2]);

function cercle(x: number, y: number, r: number): string {
  const R = Math.max(1, r0(r));
  const X = r0(x);
  const Y = r0(y);
  return `M${X - R} ${Y}a${R} ${R} 0 1 0 ${2 * R} 0a${R} ${R} 0 1 0 ${-2 * R} 0`;
}
const ligne = (a: Pt, b: Pt) => `M${P(a[0], a[1])}L${P(b[0], b[1])}`;
const polyligne = (pts: Pt[]) => 'M' + pts.map(([x, y]) => P(x, y)).join('L');

function ellipse(cx: number, cy: number, rx: number, ry: number, deg: number): string {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const d = `${r0(rx)} ${r0(ry)} ${r0(deg)} 1 0`;
  return `M${P(cx - rx * c, cy - rx * s)}A${d} ${P(cx + rx * c, cy + rx * s)}A${d} ${P(cx - rx * c, cy - rx * s)}`;
}

function arc(cx: number, cy: number, r: number, a0: number, a1: number): string {
  const grand = a1 - a0 > Math.PI ? 1 : 0;
  return `M${P(cx + r * Math.cos(a0), cy + r * Math.sin(a0))}A${r0(r)} ${r0(r)} 0 ${grand} 1 ${P(cx + r * Math.cos(a1), cy + r * Math.sin(a1))}`;
}

/** Étoile à quatre branches courbes */
function etoile4(x: number, y: number, r: number): string {
  const c = P(x, y);
  return `M${P(x, y - r)}Q${c} ${P(x + r, y)}Q${c} ${P(x, y + r)}Q${c} ${P(x - r, y)}Q${c} ${P(x, y - r)}Z`;
}

/** Forme organique fermée, lissée par des quadratiques passant par les milieux */
function blob(pts: Pt[]): string {
  const mil = pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length];
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as Pt;
  });
  const dernier = mil[mil.length - 1];
  let d = `M${P(dernier[0], dernier[1])}`;
  pts.forEach((p, i) => (d += `Q${P(p[0], p[1])} ${P(mil[i][0], mil[i][1])}`));
  return d + 'Z';
}

/** Points dispersés dans un disque, avec une distance minimale */
function disperser(r: Rng, n: number, rayon: number, dmin: number, cx = C, cy = C): Pt[] {
  const out: Pt[] = [];
  let garde = 0;
  while (out.length < n && garde++ < n * 80) {
    const ang = r.next() * Math.PI * 2;
    const rad = Math.sqrt(r.next()) * rayon;
    const p: Pt = [cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad];
    if (out.every((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) >= dmin)) out.push(p);
  }
  return out;
}

const vide = (): Calques => ({ t: '', k: '', d: '', a: '', as: '' });

// Réseaux : nœuds et liaisons
function reseaux(r: Rng, s: ArtSize): Calques {
  const c = vide();
  const pts = disperser(r, taille(s, [7, 13, 22]), 78, taille(s, [32, 22, 18]));
  const deg = pts.map(() => 0);
  const vus = new Set<string>();
  pts.forEach((p, i) => {
    pts
      .map((q, j) => [j, Math.hypot(q[0] - p[0], q[1] - p[1])] as const)
      .filter(([j]) => j !== i)
      .sort((a, b) => a[1] - b[1])
      .slice(0, s === 'l' ? 3 : 2)
      .forEach(([j]) => {
        const cle = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (vus.has(cle)) return;
        vus.add(cle);
        c.t += ligne(p, pts[j]);
        deg[i]++;
        deg[j]++;
      });
  });
  const hub = deg.indexOf(Math.max(...deg));
  pts.forEach((p, i) => {
    if (i === hub) return;
    if (r.next() < 0.5) c.d += cercle(p[0], p[1], r.range(2, 3.6));
    else c.k += cercle(p[0], p[1], r.range(4, 7));
  });
  if (pts[hub]) c.a = cercle(pts[hub][0], pts[hub][1], s === 's' ? 9 : 8);
  if (s !== 's') c.t += cercle(C, C, 94);
  return c;
}

// Vivant : double hélice ou cellules imbriquées
function vivant(r: Rng, s: ArtSize): Calques {
  const c = vide();
  if (r.next() < 0.5) {
    const tours = r.range(1.4, 2.4);
    const A = r.range(26, 40);
    const pas = taille(s, [12, 20, 32]);
    const rot = (r.range(-28, 28) * Math.PI) / 180;
    const tourner = (x: number, y: number): Pt => {
      const dx = x - C;
      const dy = y - C;
      return [C + dx * Math.cos(rot) - dy * Math.sin(rot), C + dx * Math.sin(rot) + dy * Math.cos(rot)];
    };
    const b1: Pt[] = [];
    const b2: Pt[] = [];
    for (let i = 0; i <= pas; i++) {
      const u = i / pas;
      const y = 16 + u * 168;
      const ph = u * tours * Math.PI * 2;
      b1.push(tourner(C + A * Math.sin(ph), y));
      b2.push(tourner(C + A * Math.sin(ph + Math.PI), y));
    }
    c.k = polyligne(b1) + polyligne(b2);
    const marche = s === 'l' ? 1 : 2;
    const accent = r.int(2, pas - 2);
    for (let i = 1; i < pas; i += marche) {
      if (i === accent || i === accent + 1) continue;
      c.t += ligne(b1[i], b2[i]);
      if (s !== 's' && r.next() < 0.3) c.d += cercle(b1[i][0], b1[i][1], 2.5);
    }
    const m: Pt = [(b1[accent][0] + b2[accent][0]) / 2, (b1[accent][1] + b2[accent][1]) / 2];
    c.as = ligne(b1[accent], b2[accent]);
    c.a = cercle(m[0], m[1], 5);
  } else {
    const centres = disperser(r, taille(s, [3, 5, 8]), 58, 36);
    const accent = r.int(0, centres.length - 1);
    centres.forEach(([x, y], i) => {
      const R = r.range(16, 30);
      c.t += cercle(x, y, R);
      if (s === 'l') c.t += cercle(x, y, R * 0.74);
      const nx = x + r.range(-R * 0.2, R * 0.2);
      const ny = y + r.range(-R * 0.2, R * 0.2);
      if (i === accent) c.a += cercle(nx, ny, R * 0.32);
      else c.k += cercle(nx, ny, R * 0.36);
      if (s !== 's') for (let j = 0; j < 2; j++) c.d += cercle(x + r.range(-R * 0.6, R * 0.6), y + r.range(-R * 0.6, R * 0.6), 1.8);
    });
  }
  return c;
}

// Planète : anneaux concentriques et ondes
function planete(r: Rng, s: ArtSize): Calques {
  const c = vide();
  const cx = C + r.range(-14, 14);
  const cy = C + r.range(-18, 4);
  const n = taille(s, [4, 7, 11]);
  for (let i = 1; i <= n; i++) {
    const rad = (i * 86) / n;
    if (s !== 's' && r.next() < 0.3) {
      const a0 = r.range(0, Math.PI * 2);
      c.t += arc(cx, cy, rad, a0, a0 + r.range(Math.PI * 0.6, Math.PI * 1.6));
    } else if (i % 3 === 0) c.k += cercle(cx, cy, rad);
    else c.t += cercle(cx, cy, rad);
  }
  const ondes = taille(s, [2, 3, 5]);
  for (let j = 0; j < ondes; j++) {
    const y0 = 132 + j * 11;
    const amp = r.range(3, 7);
    const per = r.range(26, 44);
    const ph = r.range(0, 6);
    const pts: Pt[] = [];
    for (let x = 8; x <= 192; x += taille(s, [16, 10, 8])) pts.push([x, y0 + amp * Math.sin(x / per * Math.PI * 2 + ph)]);
    if (j === 0) c.k += polyligne(pts);
    else c.t += polyligne(pts);
  }
  c.a = cercle(cx, cy, s === 's' ? 8 : 6);
  return c;
}

// Cosmos : orbites elliptiques et étoiles
function cosmos(r: Rng, s: ArtSize): Calques {
  const c = vide();
  c.d += cercle(C, C, 6);
  const n = taille(s, [3, 4, 6]);
  const base = r.range(-35, 35);
  const accent = r.int(0, n - 1);
  for (let i = 0; i < n; i++) {
    const rx = 28 + i * (62 / n) + r.range(0, 6);
    const ry = rx * r.range(0.35, 0.72);
    const deg = base + r.range(-12, 12);
    if (i === n - 1) c.k += ellipse(C, C, rx, ry, deg);
    else c.t += ellipse(C, C, rx, ry, deg);
    const th = r.range(0, Math.PI * 2);
    const rad = (deg * Math.PI) / 180;
    const px = C + rx * Math.cos(th) * Math.cos(rad) - ry * Math.sin(th) * Math.sin(rad);
    const py = C + rx * Math.cos(th) * Math.sin(rad) + ry * Math.sin(th) * Math.cos(rad);
    if (i === accent) c.a += cercle(px, py, 5.5);
    else c.d += cercle(px, py, r.range(2, 4));
  }
  const etoiles = taille(s, [3, 9, 20]);
  for (let i = 0; i < etoiles; i++) {
    const x = r.range(8, 192);
    const y = r.range(8, 192);
    if (r.next() < 0.45) c.d += etoile4(x, y, r.range(3, 7));
    else c.d += cercle(x, y, 1.2);
  }
  return c;
}

// Communs : grille de cercles qui s'entrelacent
function communs(r: Rng, s: ArtSize): Calques {
  const c = vide();
  const g = taille(s, [3, 4, 5]);
  const pas = 150 / g;
  const rad = pas * 0.64;
  const accent = r.int(0, g * g - 1);
  for (let i = 0; i < g; i++) {
    for (let j = 0; j < g; j++) {
      const x = 25 + pas * (i + 0.5);
      const y = 25 + pas * (j + 0.5);
      const idx = i * g + j;
      if (idx === accent) c.as += cercle(x, y, rad);
      else if (r.next() < 0.22) c.k += cercle(x, y, rad);
      else c.t += cercle(x, y, rad);
      if (s !== 's' && r.next() < 0.35) c.d += cercle(x, y, 2.4);
    }
  }
  const ai = Math.floor(accent / g);
  const aj = accent % g;
  c.a = cercle(25 + pas * (ai + 0.5), 25 + pas * (aj + 0.5), s === 's' ? 7 : 5);
  return c;
}

// Insolites : formes organiques et étoiles à quatre branches
function insolites(r: Rng, s: ArtSize): Calques {
  const c = vide();
  const centres = disperser(r, taille(s, [2, 3, 5]), 50, 34);
  centres.forEach(([x, y], i) => {
    const R = r.range(20, 38);
    const n = 7;
    const pts: Pt[] = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const rr = R * r.range(0.68, 1.22);
      pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]);
    }
    if (i === 0) c.k += blob(pts);
    else c.t += blob(pts);
  });
  const etoiles = taille(s, [3, 6, 12]);
  const accent = r.int(0, etoiles - 1);
  for (let i = 0; i < etoiles; i++) {
    const x = r.range(16, 184);
    const y = r.range(16, 184);
    if (i === accent) c.a += etoile4(x, y, 12);
    else c.d += etoile4(x, y, r.range(3, 8));
  }
  if (s === 'l') {
    const pts: Pt[] = [];
    const cx = r.range(60, 140);
    const cy = r.range(60, 140);
    for (let k = 0; k < 40; k++) {
      const a = k * 0.42;
      const rr = 2 + k * 0.9;
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }
    c.t += polyligne(pts);
  }
  return c;
}

const MOTIFS: Record<ArtMotif, (r: Rng, s: ArtSize) => Calques> = {
  reseaux,
  vivant,
  planete,
  cosmos,
  communs,
  insolites,
};

/** Renvoie le contenu intérieur du <svg> (viewBox 0 0 200 200) */
export function genererArtefact(graine: string, motif: ArtMotif, s: ArtSize = 'm'): string {
  const c = MOTIFS[motif](rng(`${motif}:${graine}`), s);
  let out = '';
  if (c.t) out += `<path class="t" d="${c.t}"/>`;
  if (c.k) out += `<path class="k" d="${c.k}"/>`;
  if (c.d) out += `<path class="d" d="${c.d}"/>`;
  if (c.as) out += `<path class="as" d="${c.as}"/>`;
  if (c.a) out += `<path class="a" d="${c.a}"/>`;
  return out;
}
