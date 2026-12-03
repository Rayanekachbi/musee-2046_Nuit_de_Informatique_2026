// npm run budget : mesure le poids du build et, si le serveur tourne, la mémoire réelle.
// Écrit src/data/budget.json, lu par la page « Salle des machines » au build suivant.
//   1. Statique (toujours) : HTML, CSS, JS par page, polices, nœuds DOM, images matricielles, requêtes externes.
//   2. Serveur (si http://localhost:4321 répond) : RSS et tas du processus Node via /api/health.
//   3. Navigateur (si Chrome est trouvé) : tas JS, mémoire mesurée par la page, mémoire du processus de rendu.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const CLIENT = 'dist/client';
const URL_SITE = process.env.BUDGET_URL ?? 'http://localhost:4321';
const PAGES_MESUREES = ['/', '/collection', '/oeuvres/crispr', '/salles/cosmos', '/frise', '/visite-guidee/03', '/salle-des-machines'];
const BUDGETS = {
  htmlKo: 60,
  cssGzKo: 30,
  jsGzKo: 12,
  policesFichiers: 4,
  policesKo: 160,
  noeuds: 1500,
  images: 0,
  externes: 0,
  tasJsMo: 60,
  ongletMo: 300,
  serveurMo: 120,
};

if (!existsSync(CLIENT)) {
  console.error('dist/client introuvable : lancez « npm run build » avant « npm run budget ».');
  process.exit(1);
}

const ko = (o) => Math.round((o / 1024) * 10) / 10;
const mo = (o) => Math.round((o / 1048576) * 10) / 10;
const gz = (buf) => gzipSync(buf, { level: 9 }).length;

function fichiers(dossier) {
  const out = [];
  for (const e of readdirSync(dossier, { withFileTypes: true })) {
    const p = join(dossier, e.name);
    if (e.isDirectory()) out.push(...fichiers(p));
    else out.push(p);
  }
  return out;
}

// ---------- 1. Mesures statiques ----------
const tous = fichiers(CLIENT);
const pagesHtml = tous.filter((f) => f.endsWith('.html'));
const cheminPage = (f) => {
  const r = `/${relative(CLIENT, f).split(sep).join('/')}`.replace(/index\.html$/, '').replace(/\.html$/, '');
  return r.length > 1 ? r.replace(/\/$/, '') : '/';
};

/** Fichiers JS chargés par un module, imports statiques compris */
function dependancesJs(fichier, vus = new Set()) {
  if (vus.has(fichier) || !existsSync(fichier)) return vus;
  vus.add(fichier);
  const code = readFileSync(fichier, 'utf8');
  for (const m of code.matchAll(/(?:import|from)\s*["']\.\/([^"']+\.js)["']/g)) dependancesJs(join(dirname(fichier), m[1]), vus);
  return vus;
}

const EXTERNE = /(?:src|href|action)\s*=\s*["'](?:https?:)?\/\/(?!localhost)[^"']+["']|url\(\s*["']?(?:https?:)?\/\//gi;
const parPage = pagesHtml.map((f) => {
  const html = readFileSync(f, 'utf8');
  const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  const modules = new Set();
  for (const m of html.matchAll(/<script[^>]*\bsrc="\/(_astro\/[^"]+\.js)"/g)) dependancesJs(join(CLIENT, m[1]), modules);
  const jsGz = gz(Buffer.from(inline)) * (inline.trim() ? 1 : 0) + [...modules].reduce((n, m) => n + gz(readFileSync(m)), 0);
  return {
    page: cheminPage(f),
    htmlKo: ko(Buffer.byteLength(html)),
    htmlGzKo: ko(gz(Buffer.from(html))),
    jsGzKo: ko(jsGz),
    noeuds: (html.match(/<[a-zA-Z][a-zA-Z0-9-]*/g) ?? []).length,
    externes: (html.match(EXTERNE) ?? []).length,
  };
});
const css = tous.filter((f) => f.endsWith('.css'));
const cssGz = css.reduce((n, f) => n + gz(readFileSync(f)), 0);
const externesCss = css.reduce((n, f) => n + (readFileSync(f, 'utf8').match(EXTERNE) ?? []).length, 0);
const woff2 = tous.filter((f) => f.endsWith('.woff2'));
const autresPolices = tous.filter((f) => /\.(woff|ttf|otf|eot)$/.test(f));
const images = tous.filter((f) => /\.(png|jpe?g|gif|webp|avif|bmp|tiff?)$/i.test(f));
const max = (cle) => parPage.reduce((a, b) => (b[cle] > a[cle] ? b : a));

const statique = {
  pages: parPage.length,
  htmlMaxKo: max('htmlKo').htmlKo,
  htmlMaxPage: max('htmlKo').page,
  htmlMoyenKo: Math.round((parPage.reduce((n, p) => n + p.htmlKo, 0) / parPage.length) * 10) / 10,
  cssTotalGzKo: ko(cssGz),
  cssFichiers: css.length,
  jsMaxGzKo: max('jsGzKo').jsGzKo,
  jsMaxPage: max('jsGzKo').page,
  policesFichiers: woff2.length + autresPolices.length,
  policesKo: ko([...woff2, ...autresPolices].reduce((n, f) => n + statSync(f).size, 0)),
  noeudsMax: max('noeuds').noeuds,
  noeudsMaxPage: max('noeuds').page,
  imagesMatricielles: images.length,
  requetesExternes: parPage.reduce((n, p) => n + p.externes, 0) + externesCss,
};

// ---------- 2. Serveur ----------
let serveur = null;
try {
  const r = await fetch(`${URL_SITE}/api/health`, { signal: AbortSignal.timeout(2000) });
  if (r.ok) {
    const j = await r.json();
    serveur = { rssMo: j.memoire.rssMo, tasMo: j.memoire.heapUtiliseMo, release: j.release };
  }
} catch {
  /* serveur arrêté : mesures statiques seulement */
}

// ---------- 3. Navigateur (Chrome headless, protocole DevTools) ----------
function trouverChrome() {
  const candidats = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return candidats.find((c) => existsSync(c)) ?? null;
}

/** Mémoire résidente d'un processus (Windows, Linux, macOS), en octets */
function rssProcessus(pid) {
  try {
    if (process.platform === 'win32') {
      const ligne = execFileSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8' });
      const champs = ligne.trim().split('","');
      return Number((champs[4] ?? '').replace(/[^\d]/g, '')) * 1024;
    }
    if (process.platform === 'linux') {
      const m = /VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${pid}/status`, 'utf8'));
      return m ? Number(m[1]) * 1024 : null;
    }
    return Number(execFileSync('ps', ['-o', 'rss=', '-p', String(pid)], { encoding: 'utf8' }).trim()) * 1024;
  } catch {
    return null;
  }
}

async function mesurerNavigateur(chrome) {
  const port = 9600 + Math.floor(Math.random() * 300);
  const profil = mkdtempSync(join(tmpdir(), 'budget-'));
  const proc = spawn(chrome, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profil}`, '--no-first-run', '--enable-blink-features=ForceEagerMeasureMemory', '--disable-features=BackForwardCache', '--window-size=1440,900', 'about:blank'], { stdio: 'ignore' });
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  try {
    let cibles = [];
    for (let i = 0; i < 50 && !cibles.length; i++) {
      try {
        cibles = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).filter((c) => c.type === 'page');
      } catch {
        await pause(200);
      }
    }
    // Cible « navigateur » : seule à exposer SystemInfo.getProcessInfo (PID des processus de rendu)
    const versionNav = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    const wsNav = new WebSocket(versionNav.webSocketDebuggerUrl);
    await new Promise((r) => wsNav.addEventListener('open', r, { once: true }));
    const attentesNav = new Map();
    let nNav = 0;
    wsNav.addEventListener('message', (m) => {
      const d = JSON.parse(m.data);
      if (d.id && attentesNav.has(d.id)) {
        attentesNav.get(d.id)(d.result ?? {});
        attentesNav.delete(d.id);
      }
    });
    const sendNav = (method, params = {}) => new Promise((r) => { const i = ++nNav; attentesNav.set(i, r); wsNav.send(JSON.stringify({ id: i, method, params })); });
    const ws = new WebSocket(cibles[0].webSocketDebuggerUrl);
    await new Promise((r) => ws.addEventListener('open', r, { once: true }));
    let n = 0;
    const attentes = new Map();
    const evts = [];
    ws.addEventListener('message', (m) => {
      const d = JSON.parse(m.data);
      if (d.id && attentes.has(d.id)) {
        attentes.get(d.id)(d.result ?? {});
        attentes.delete(d.id);
      } else if (d.method) evts.push(d.method);
    });
    const send = (method, params = {}) => new Promise((r) => { const i = ++n; attentes.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
    await send('Page.enable');
    await send('Performance.enable');
    const resultats = [];
    for (const page of PAGES_MESUREES) {
      evts.length = 0;
      await send('Page.navigate', { url: `${URL_SITE}${page}` });
      for (let i = 0; i < 100 && !evts.includes('Page.loadEventFired'); i++) await pause(100);
      await pause(2500);
      await send('HeapProfiler.collectGarbage');
      const metriques = Object.fromEntries(((await send('Performance.getMetrics')).metrics ?? []).map((m) => [m.name, m.value]));
      const uasm = await send('Runtime.evaluate', {
        expression: 'self.crossOriginIsolated && performance.measureUserAgentSpecificMemory ? performance.measureUserAgentSpecificMemory().then(r => r.bytes) : null',
        awaitPromise: true,
        returnByValue: true,
      });
      const infos = await sendNav('SystemInfo.getProcessInfo');
      const rendu = (infos.processInfo ?? []).filter((p) => p.type === 'renderer').map((p) => rssProcessus(p.id)).filter((v) => v);
      resultats.push({
        page,
        tasJsMo: mo(metriques.JSHeapUsedSize ?? 0),
        memoirePageMo: uasm.result?.value ? mo(uasm.result.value) : null,
        processusRenduMo: rendu.length ? mo(Math.max(...rendu)) : null,
        noeuds: metriques.Nodes ?? null,
        ecouteurs: metriques.JSEventListeners ?? null,
      });
    }
    ws.close();
    wsNav.close();
    const maxDe = (cle) => Math.max(...resultats.map((r) => r[cle] ?? 0));
    return {
      pages: resultats,
      tasJsMaxMo: maxDe('tasJsMo'),
      memoirePageMaxMo: maxDe('memoirePageMo') || null,
      processusRenduMaxMo: maxDe('processusRenduMo') || null,
    };
  } finally {
    proc.kill();
    await pause(500);
    try {
      rmSync(profil, { recursive: true, force: true });
    } catch {
      /* profil encore verrouillé : le système le nettoiera */
    }
  }
}

let navigateur = null;
const chrome = serveur ? trouverChrome() : null;
if (chrome) {
  try {
    navigateur = await mesurerNavigateur(chrome);
  } catch (e) {
    console.warn(`Mesure navigateur impossible : ${e.message}`);
  }
}

// Sans serveur ni navigateur, on garde les dernières mesures réelles connues (en le disant)
let ancien = null;
try {
  ancien = JSON.parse(readFileSync('src/data/budget.json', 'utf8'));
} catch {
  /* premier lancement */
}
const resultat = {
  mesureLe: new Date().toISOString(),
  budgets: BUDGETS,
  statique,
  serveur: serveur ?? (ancien?.serveur ? { ...ancien.serveur, reprisDu: ancien.serveur.reprisDu ?? ancien.mesureLe } : null),
  navigateur: navigateur ?? (ancien?.navigateur ? { ...ancien.navigateur, reprisDu: ancien.navigateur.reprisDu ?? ancien.mesureLe } : null),
};
writeFileSync('src/data/budget.json', `${JSON.stringify(resultat, null, 2)}\n`);

// ---------- Tableau ----------
const lignes = [
  ['HTML par page (max)', `${statique.htmlMaxKo} Ko (${statique.htmlMaxPage})`, `< ${BUDGETS.htmlKo} Ko`, statique.htmlMaxKo < BUDGETS.htmlKo],
  ['CSS total (gzip)', `${statique.cssTotalGzKo} Ko (${statique.cssFichiers} fichiers)`, `< ${BUDGETS.cssGzKo} Ko`, statique.cssTotalGzKo < BUDGETS.cssGzKo],
  ['JS par page (gzip, max)', `${statique.jsMaxGzKo} Ko (${statique.jsMaxPage})`, `< ${BUDGETS.jsGzKo} Ko`, statique.jsMaxGzKo < BUDGETS.jsGzKo],
  ['Polices', `${statique.policesFichiers} fichiers, ${statique.policesKo} Ko`, `≤ ${BUDGETS.policesFichiers}, < ${BUDGETS.policesKo} Ko`, statique.policesFichiers <= BUDGETS.policesFichiers && statique.policesKo < BUDGETS.policesKo],
  ['Nœuds DOM par page (max)', `${statique.noeudsMax} (${statique.noeudsMaxPage})`, `< ${BUDGETS.noeuds}`, statique.noeudsMax < BUDGETS.noeuds],
  ['Images matricielles', String(statique.imagesMatricielles), '0', statique.imagesMatricielles === 0],
  ['Requêtes externes', String(statique.requetesExternes), '0', statique.requetesExternes === 0],
];
if (resultat.navigateur) {
  const nv = resultat.navigateur;
  lignes.push(['Tas JS navigateur (max)', `${nv.tasJsMaxMo} Mo`, `< ${BUDGETS.tasJsMo} Mo`, nv.tasJsMaxMo < BUDGETS.tasJsMo]);
  if (nv.processusRenduMaxMo) lignes.push(['Processus de rendu (max)', `${nv.processusRenduMaxMo} Mo`, `< ${BUDGETS.ongletMo} Mo`, nv.processusRenduMaxMo < BUDGETS.ongletMo]);
}
if (resultat.serveur) lignes.push(['RSS serveur Node', `${resultat.serveur.rssMo} Mo`, `< ${BUDGETS.serveurMo} Mo`, resultat.serveur.rssMo < BUDGETS.serveurMo]);

const l1 = Math.max(...lignes.map((l) => l[0].length));
const l2 = Math.max(...lignes.map((l) => l[1].length));
console.log(`\nBudget du Musée 2046 (${statique.pages} pages statiques)\n`);
for (const [nom, valeur, budget, ok] of lignes) console.log(`${ok ? '✔' : '✖'} ${nom.padEnd(l1)}  ${valeur.padEnd(l2)}  budget ${budget}`);
if (!serveur) console.log('\n(i) Serveur non joignable : lancez « npm start » dans un autre terminal pour mesurer la mémoire réelle.');
else if (!navigateur) console.log('\n(i) Chrome introuvable (variable CHROME_PATH) : mémoire navigateur non mesurée cette fois.');
const depassements = lignes.filter((l) => !l[3]).length;
console.log(depassements ? `\n${depassements} dépassement(s) de budget.` : '\nTous les budgets sont tenus.');
console.log('Résultats écrits dans src/data/budget.json (relancez « npm run build » pour les afficher dans la Salle des machines).');
