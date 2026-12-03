// Requêtes de l'administration : périodes, résumé « du café », problèmes, journal filtré, fiche corrélée
import { all, get } from './db';
import { depuisSaisieParis, formatCourt, formatHeure, jourParisA } from './time';

export interface LogLigne {
  id: number;
  ts: string;
  level: string;
  component: string;
  source: string;
  message: string;
  fingerprint: string;
  hint: string | null;
  request_id: string | null;
  session_id: string | null;
  method: string | null;
  url: string | null;
  status: number | null;
  duration_ms: number | null;
  user_agent: string | null;
  ip_hash: string | null;
  stack: string | null;
  context: string | null;
  release: string | null;
}

export const NIVEAUX = ['debug', 'info', 'warn', 'error', 'fatal'] as const;
const RANG_SQL = "CASE level WHEN 'fatal' THEN 4 WHEN 'error' THEN 3 WHEN 'warn' THEN 2 WHEN 'info' THEN 1 ELSE 0 END";
export const NIVEAU_DE_RANG = ['debug', 'info', 'warn', 'error', 'fatal'];

/** Profondeur d'une couche : à nombre égal, la plus profonde est la cause probable */
const PROFONDEUR = (c: string) =>
  c === 'db' ? 0 : c === 'externe' ? 1 : c.startsWith('api:') || c === 'auth' || c === 'contenu' ? 2 : c === 'serveur' ? 3 : c === 'front' ? 4 : 5;

// ---------- Périodes ----------

export const PERIODES = [
  { cle: 'hier', label: 'Hier 15h45' },
  { cle: '1h', label: 'Dernière heure' },
  { cle: '24h', label: '24 h' },
  { cle: '7j', label: '7 jours' },
] as const;

export interface Periode {
  cle: string;
  depuis: Date;
  libelle: string;
  du: string;
}

export function lirePeriode(sp: URLSearchParams, defaut = 'hier'): Periode {
  const cle = sp.get('periode') ?? defaut;
  const maintenant = Date.now();
  if (cle === '1h') return { cle, depuis: new Date(maintenant - 3600e3), libelle: 'depuis une heure', du: '' };
  if (cle === '24h') return { cle, depuis: new Date(maintenant - 86400e3), libelle: 'depuis 24 heures', du: '' };
  if (cle === '7j') return { cle, depuis: new Date(maintenant - 7 * 86400e3), libelle: 'depuis 7 jours', du: '' };
  if (cle === 'libre') {
    const du = sp.get('du') ?? '';
    const d = depuisSaisieParis(du);
    if (d) return { cle, depuis: d, libelle: `depuis le ${formatCourt(d)}`, du };
  }
  return { cle: 'hier', depuis: jourParisA(-1, 15, 45), libelle: 'depuis hier 15h45', du: '' };
}

const filtreDemo = (avecDemo: boolean) => (avecDemo ? '' : " AND source != 'seed'");
const pluriel = (n: number, mot: string, motPluriel = `${mot}s`) => `${n} ${n > 1 ? motPluriel : mot}`;
const liste = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} et ${xs[xs.length - 1]}`);

// ---------- Résumé du café ----------

export interface Probleme {
  fingerprint: string;
  n: number;
  sessions: number;
  premier: string;
  dernier: string;
  dernier_id: number;
  rang: number;
  component: string;
  level: string;
  message: string;
  hint: string | null;
  statut: string;
  note: string | null;
}

export interface Barre {
  heure: string; // AAAA-MM-JJTHH (UTC)
  erreurs: number;
  avertissements: number;
  signalements: number;
}

export function resume(periode: Periode, avecDemo = true) {
  const depuis = periode.depuis.toISOString();
  const demo = filtreDemo(avecDemo);
  const c = get<{ erreurs: number; fatals: number; avertissements: number; signalements: number; sessions: number }>(
    'admin.resume.comptes',
    `SELECT COALESCE(SUM(level IN ('error','fatal')), 0) AS erreurs,
            COALESCE(SUM(level = 'fatal'), 0) AS fatals,
            COALESCE(SUM(level = 'warn' AND component != 'signalement'), 0) AS avertissements,
            COALESCE(SUM(component = 'signalement'), 0) AS signalements,
            COUNT(DISTINCT CASE WHEN level IN ('warn','error','fatal') THEN session_id END) AS sessions
     FROM logs WHERE ts >= ?${demo}`,
    [depuis],
  )!;

  const composants = all<{ component: string; n: number }>(
    'admin.resume.composants',
    `SELECT component, COUNT(*) AS n FROM logs WHERE ts >= ? AND level IN ('error','fatal')${demo} GROUP BY component`,
    [depuis],
  ).sort((a, b) => b.n - a.n || PROFONDEUR(a.component) - PROFONDEUR(b.component));

  const top = problemes({ depuis, avecDemo, tri: 'gravite', limite: 40 })
    .sort((a, b) => b.rang - a.rang || b.n - a.n || PROFONDEUR(a.component) - PROFONDEUR(b.component))
    .slice(0, 5);

  // Cause principale : le groupe d'erreurs le plus fréquent, la couche la plus profonde à égalité
  // (un fatal isolé reste signalé dans le compte et le top 5, sans masquer l'incident massif)
  const cause =
    problemes({ depuis, avecDemo, tri: 'nombre', limite: 40 })
      .filter((p) => p.rang >= 3)
      .sort((a, b) => b.n - a.n || PROFONDEUR(a.component) - PROFONDEUR(b.component))[0] ?? null;
  let repercussions: string[] = [];
  if (cause) {
    repercussions = all<{ component: string }>(
      'admin.resume.repercussions',
      `SELECT DISTINCT component FROM logs
       WHERE ts >= ? AND level IN ('error','fatal') AND fingerprint != ?
         AND (request_id IN (SELECT request_id FROM logs WHERE fingerprint = ? AND ts >= ? AND request_id IS NOT NULL)
           OR session_id IN (SELECT session_id FROM logs WHERE fingerprint = ? AND ts >= ? AND session_id IS NOT NULL))`,
      [depuis, cause.fingerprint, cause.fingerprint, depuis, cause.fingerprint, depuis],
    )
      .map((r) => r.component)
      .sort((a, b) => PROFONDEUR(a) - PROFONDEUR(b));
  }

  const sig = get<{ n: number; premier: string | null; dernier: string | null }>(
    'admin.resume.signalements',
    `SELECT COUNT(*) AS n, MIN(ts) AS premier, MAX(ts) AS dernier FROM logs WHERE ts >= ? AND component = 'signalement'${demo}`,
    [depuis],
  )!;

  const histo = all<Barre>(
    'admin.resume.histogramme',
    `SELECT substr(ts, 1, 13) AS heure,
            SUM(level IN ('error','fatal')) AS erreurs,
            SUM(level = 'warn' AND component != 'signalement') AS avertissements,
            SUM(component = 'signalement') AS signalements
     FROM logs WHERE ts >= ?${demo} GROUP BY heure ORDER BY heure`,
    [depuis],
  );

  return {
    ...c,
    plusTouche: composants[0] ?? null,
    top,
    cause,
    repercussions,
    signalementsInfo: sig,
    histogramme: completerHeures(histo, periode.depuis),
    phrase: phrase(periode, c, cause, repercussions, sig),
  };
}

/** Une barre par heure, y compris les heures sans aucun log */
function completerHeures(barres: Barre[], depuis: Date): Barre[] {
  const parHeure = new Map(barres.map((b) => [b.heure, b]));
  const out: Barre[] = [];
  const debut = new Date(depuis);
  debut.setUTCMinutes(0, 0, 0);
  for (let t = debut.getTime(); t <= Date.now(); t += 3600e3) {
    const h = new Date(t).toISOString().slice(0, 13);
    out.push(parHeure.get(h) ?? { heure: h, erreurs: 0, avertissements: 0, signalements: 0 });
    if (out.length > 24 * 31) break;
  }
  return out;
}

function phrase(
  periode: Periode,
  c: { erreurs: number; fatals: number; avertissements: number; signalements: number },
  cause: Probleme | null,
  repercussions: string[],
  sig: { n: number; premier: string | null; dernier: string | null },
): string {
  const Libelle = periode.libelle.charAt(0).toUpperCase() + periode.libelle.slice(1);
  if (!c.erreurs && !c.avertissements && !c.signalements) return `${Libelle} : rien à signaler. Le café peut refroidir tranquillement.`;
  const long = Date.now() - periode.depuis.getTime() > 30 * 3600e3;
  const h = (iso: string) => (long ? formatCourt(iso) : formatHeure(iso));
  let p = `${Libelle} : ${pluriel(c.erreurs, 'erreur')}${c.fatals ? ` (dont ${pluriel(c.fatals, 'fatale')})` : ''}, ${pluriel(c.avertissements, 'avertissement')}.`;
  if (cause) {
    const court = cause.message.split(' : ')[0].slice(0, 90);
    p += ` Cause principale : ${cause.component}, « ${court} » (${pluriel(cause.n, 'fois', 'fois')}, de ${h(cause.premier)} à ${h(cause.dernier)})`;
    p += repercussions.length ? `, avec des répercussions sur ${liste(repercussions)}.` : '.';
  }
  if (sig.n && sig.premier && sig.dernier) {
    p += ` ${pluriel(sig.n, 'signalement')} de visiteurs ${sig.n > 1 ? `entre ${h(sig.premier)} et ${h(sig.dernier)}` : `à ${h(sig.premier)}`}.`;
  }
  return p;
}

// ---------- Problèmes (regroupés par empreinte) ----------

export function problemes({
  depuis,
  avecDemo = true,
  tri = 'dernier',
  statut,
  limite = 200,
}: {
  depuis: string;
  avecDemo?: boolean;
  tri?: 'dernier' | 'nombre' | 'gravite';
  statut?: string;
  limite?: number;
}): Probleme[] {
  const ordre = tri === 'nombre' ? 'g.n DESC, g.dernier DESC' : tri === 'gravite' ? 'g.rang DESC, g.n DESC' : 'g.dernier DESC';
  const args: unknown[] = [depuis];
  let filtreStatut = '';
  if (statut) {
    filtreStatut = "WHERE COALESCE(s.status, 'ouvert') = ?";
    args.push(statut);
  }
  args.push(limite);
  return all<Probleme>(
    'admin.problemes',
    `WITH g AS (
       SELECT fingerprint, COUNT(*) AS n, COUNT(DISTINCT session_id) AS sessions, MIN(ts) AS premier, MAX(ts) AS dernier,
              MAX(id) AS dernier_id, MAX(${RANG_SQL}) AS rang
       FROM logs WHERE ts >= ? AND level IN ('warn','error','fatal')${filtreDemo(avecDemo)} GROUP BY fingerprint
     )
     SELECT g.*, l.component, l.level, l.message, l.hint, COALESCE(s.status, 'ouvert') AS statut, s.note
     FROM g JOIN logs l ON l.id = g.dernier_id LEFT JOIN issue_status s ON s.fingerprint = g.fingerprint
     ${filtreStatut}
     ORDER BY ${ordre} LIMIT ?`,
    args,
  );
}

/** Occurrences par jour (7 derniers jours, UTC) pour une liste d'empreintes */
export function sparklines(empreintes: string[]): Map<string, number[]> {
  const res = new Map<string, number[]>();
  if (!empreintes.length) return res;
  const jours: string[] = [];
  for (let i = 6; i >= 0; i--) jours.push(new Date(Date.now() - i * 86400e3).toISOString().slice(0, 10));
  const lignes = all<{ fingerprint: string; jour: string; n: number }>(
    'admin.sparklines',
    `SELECT fingerprint, substr(ts, 1, 10) AS jour, COUNT(*) AS n FROM logs
     WHERE ts >= ? AND fingerprint IN (${empreintes.map(() => '?').join(',')}) GROUP BY fingerprint, jour`,
    [`${jours[0]}T00:00:00.000Z`, ...empreintes],
  );
  for (const fp of empreintes) res.set(fp, jours.map(() => 0));
  for (const l of lignes) {
    const i = jours.indexOf(l.jour);
    if (i >= 0) res.get(l.fingerprint)![i] = l.n;
  }
  return res;
}

// ---------- Journal filtré (page Journal et export) ----------

export interface FiltresJournal {
  periode: Periode;
  niveau: string;
  composant: string;
  source: string;
  q: string;
  rid: string;
  sid: string;
  fp: string;
}

const echapperLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

export function lireFiltres(sp: URLSearchParams): { filtres: FiltresJournal; where: string; args: unknown[] } {
  const filtres: FiltresJournal = {
    periode: lirePeriode(sp),
    niveau: NIVEAUX.includes(sp.get('niveau') as (typeof NIVEAUX)[number]) ? sp.get('niveau')! : '',
    composant: (sp.get('composant') ?? '').slice(0, 60),
    source: ['sans-demo', 'browser', 'server', 'seed'].includes(sp.get('source') ?? '') ? sp.get('source')! : '',
    q: (sp.get('q') ?? '').trim().slice(0, 120),
    rid: (sp.get('rid') ?? '').trim().toLowerCase().slice(0, 40),
    sid: (sp.get('sid') ?? '').trim().slice(0, 30),
    fp: (sp.get('fp') ?? '').trim().slice(0, 40),
  };
  const conds = ['ts >= ?'];
  const args: unknown[] = [filtres.periode.depuis.toISOString()];
  if (filtres.niveau) {
    const min = NIVEAUX.indexOf(filtres.niveau as (typeof NIVEAUX)[number]);
    conds.push(`level IN (${NIVEAUX.slice(min).map(() => '?').join(',')})`);
    args.push(...NIVEAUX.slice(min));
  }
  if (filtres.composant === 'api') conds.push("component LIKE 'api:%'");
  else if (filtres.composant) {
    conds.push('component = ?');
    args.push(filtres.composant);
  }
  if (filtres.source === 'sans-demo') conds.push("source != 'seed'");
  else if (filtres.source) {
    conds.push('source = ?');
    args.push(filtres.source);
  }
  if (filtres.q) {
    conds.push("(message LIKE ? ESCAPE '\\' OR url LIKE ? ESCAPE '\\' OR context LIKE ? ESCAPE '\\')");
    const motif = `%${echapperLike(filtres.q)}%`;
    args.push(motif, motif, motif);
  }
  if (filtres.rid) {
    conds.push("request_id LIKE ? ESCAPE '\\'");
    args.push(`${echapperLike(filtres.rid)}%`);
  }
  if (filtres.sid) {
    conds.push('session_id = ?');
    args.push(filtres.sid);
  }
  if (filtres.fp) {
    conds.push('fingerprint = ?');
    args.push(filtres.fp);
  }
  return { filtres, where: conds.join(' AND '), args };
}

export function composantsConnus(): string[] {
  return all<{ component: string }>('admin.composants', 'SELECT DISTINCT component FROM logs ORDER BY component').map((r) => r.component);
}

// ---------- Fiche d'un log ----------

export function ficheLog(id: number) {
  const log = get<LogLigne>('admin.fiche', 'SELECT * FROM logs WHERE id = ?', [id]);
  if (!log) return null;
  const occ = get<{ n: number; premier: string; dernier: string; sessions: number }>(
    'admin.fiche.occurrences',
    'SELECT COUNT(*) AS n, MIN(ts) AS premier, MAX(ts) AS dernier, COUNT(DISTINCT session_id) AS sessions FROM logs WHERE fingerprint = ?',
    [log.fingerprint],
  )!;
  const colonnes = 'id, ts, level, component, message, status, duration_ms, request_id, source';
  type Court = Pick<LogLigne, 'id' | 'ts' | 'level' | 'component' | 'message' | 'status' | 'duration_ms' | 'request_id' | 'source'>;
  const memeRequete = log.request_id
    ? all<Court>('admin.fiche.requete', `SELECT ${colonnes} FROM logs WHERE request_id = ? ORDER BY ts, id LIMIT 50`, [log.request_id])
    : [];
  let memeSession: Court[] = [];
  if (log.session_id) {
    const t = new Date(log.ts).getTime();
    memeSession = all<Court>(
      'admin.fiche.session',
      `SELECT ${colonnes} FROM logs WHERE session_id = ? AND ts BETWEEN ? AND ? AND (request_id IS NULL OR request_id != ?) ORDER BY ts, id LIMIT 50`,
      [log.session_id, new Date(t - 5 * 60e3).toISOString(), new Date(t + 5 * 60e3).toISOString(), log.request_id ?? ''],
    );
  }
  const statut = get<{ status: string; note: string | null; updated_at: string | null }>(
    'admin.fiche.statut',
    'SELECT status, note, updated_at FROM issue_status WHERE fingerprint = ?',
    [log.fingerprint],
  );
  return { log, occ, memeRequete, memeSession, statut: statut ?? { status: 'ouvert', note: null, updated_at: null } };
}
