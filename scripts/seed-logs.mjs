// npm run seed:logs : 7 jours de logs de démonstration (source = 'seed'), relatifs à la date du jour.
// Raconte l'incident d'hier : déploiement 1.3.0 à 16h02, livre d'or en panne de 16h07 à 16h40, correctif 1.3.1 à 16h45.
// Idempotent : supprime d'abord les anciennes lignes 'seed'. Les heures sont celles de Paris.
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
try {
  process.loadEnvFile();
} catch {
  /* pas de .env */
}
const { empreinte, fermerDb, getDb, hashIp } = await import('../src/lib/logger-core.mjs');
const { trouverPiste } = await import('../src/data/diagnostics.mjs');
const { jourParisA } = await import('../src/lib/time-core.mjs');

// PRNG déterministe : la démo est identique d'un lancement à l'autre
let graine = 2046;
const alea = () => {
  graine = (graine + 0x6d2b79f5) | 0;
  let t = Math.imul(graine ^ (graine >>> 15), 1 | graine);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const entre = (a, b) => Math.floor(a + alea() * (b - a + 1));
const choisir = (xs) => xs[Math.floor(alea() * xs.length)];
const session = () => Math.floor(alea() * 36 ** 10).toString(36).padStart(10, '0');
const ip = () => hashIp(`203.0.113.${entre(2, 250)}`);

const UA = {
  chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
  firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:145.0) Gecko/20100101 Firefox/145.0',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36',
  firefoxAndroid: 'Mozilla/5.0 (Android 14; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0',
  vieuxSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/15.3 Safari/605.1.15',
  robots: ['python-requests/2.32.3', 'Go-http-client/1.1', 'Mozilla/5.0 (compatible; Nimbostratus-Bot/v1.3.2)', 'zgrab/0.x'],
};
const VISITEURS = [UA.chrome, UA.firefox, UA.iphone, UA.android, UA.chrome, UA.iphone];

const db = getDb();
const supprimes = db.prepare("DELETE FROM logs WHERE source = 'seed'").run().changes;
const inserer = db.prepare(
  `INSERT INTO logs (ts, level, component, source, message, fingerprint, hint, request_id, session_id, method, url, status, duration_ms, user_agent, ip_hash, stack, context, release)
   VALUES (@ts, @level, @component, 'seed', @message, @fingerprint, @hint, @request_id, @session_id, @method, @url, @status, @duration_ms, @user_agent, @ip_hash, @stack, @context, @release)`,
);
const maintenant = Date.now();
let ajoutes = 0;

/** Ajoute une ligne si elle est dans le passé */
function ajouter(date, e) {
  if (date.getTime() > maintenant) return;
  const status = e.status ?? null;
  inserer.run({
    ts: date.toISOString(),
    level: e.level,
    component: e.component,
    message: e.message,
    fingerprint: empreinte(e.component, e.message, e.stack ?? null),
    hint: trouverPiste({ component: e.component, message: e.message, level: e.level, status, url: e.url ?? null }),
    request_id: e.requestId ?? null,
    session_id: e.sessionId ?? null,
    method: e.method ?? null,
    url: e.url ?? null,
    status,
    duration_ms: e.durationMs ?? null,
    user_agent: e.userAgent ?? null,
    ip_hash: e.ipHash ?? null,
    stack: e.stack ?? null,
    context: e.context ? JSON.stringify(e.context) : null,
    release: e.release ?? '1.2.4',
  });
  ajoutes++;
}
const a = (jour, h, m, s = 0) => new Date(jourParisA(jour, h, m).getTime() + s * 1000);
const plus = (date, ms) => new Date(date.getTime() + ms);
const versionA = (date) => {
  const deploiement = a(-1, 16, 2).getTime();
  const correctif = a(-1, 16, 45).getTime();
  return date.getTime() < deploiement ? '1.2.4' : date.getTime() < correctif ? '1.3.0' : '1.3.1';
};

const insererTout = db.transaction(() => {
  // ---------- Bruit de fond quotidien sur 7 jours ----------
  const ROBOTS = ['/wp-login.php', '/.env', '/wp-admin/setup-config.php', '/xmlrpc.php', '/.git/config', '/admin.php', '/phpmyadmin/index.php'];
  for (let j = -7; j <= 0; j++) {
    const demarrage = a(j, 4, entre(0, 10), entre(0, 59));
    ajouter(demarrage, {
      level: 'info',
      component: 'serveur',
      message: `Démarrage version ${versionA(demarrage)}`,
      release: versionA(demarrage),
      context: { port: 4321, node: 'v22.23.5', motif: 'redémarrage de maintenance' },
    });
    for (let k = entre(3, 8); k > 0; k--) {
      const d = a(j, entre(0, 23), entre(0, 59), entre(0, 59));
      const chemin = choisir(ROBOTS);
      ajouter(d, {
        level: 'warn', component: 'serveur', message: `404 Not Found : GET ${chemin}`, status: 404, method: 'GET', url: chemin,
        durationMs: entre(1, 4), requestId: randomUUID(), userAgent: choisir(UA.robots), ipHash: hashIp(`198.51.100.${entre(2, 40)}`), release: versionA(d),
      });
    }
    for (let k = entre(0, 2); k > 0; k--) {
      const d = a(j, entre(9, 22), entre(0, 59), entre(0, 59));
      ajouter(d, {
        level: 'warn', component: 'api:souvenirs', message: 'Limite de requêtes atteinte sur souvenirs', status: 429, method: 'POST',
        url: `/api/souvenirs/${choisir(['crispr', 'james-webb', 'mars-premiers-pas'])}`, requestId: randomUUID(), sessionId: session(),
        userAgent: choisir(VISITEURS), ipHash: ip(), release: versionA(d),
      });
    }
    if (alea() < 0.6) {
      const d = a(j, entre(10, 21), entre(0, 59), entre(0, 59));
      ajouter(d, {
        level: 'error', component: 'front', message: 'Ressource absente : /_astro/Base.4f2a91c0.css', url: '/salles', sessionId: session(),
        userAgent: choisir(VISITEURS), ipHash: ip(), context: { balise: 'LINK' }, release: versionA(d),
      });
    }
    if (alea() < 0.7) {
      const d = a(j, entre(11, 20), entre(0, 59), entre(0, 59));
      const rid = randomUUID();
      const ms = entre(1550, 2400);
      ajouter(d, {
        level: 'warn', component: 'db', message: `Requête lente (${entre(210, 480)} ms) : livre_or.page`, method: 'GET', url: '/livre-dor', requestId: rid,
        durationMs: entre(210, 480), context: { label: 'livre_or.page', table: 'livre_or', parametres: ['?1', '?2'] }, release: versionA(d),
      });
      ajouter(plus(d, ms - 300), {
        level: 'warn', component: 'serveur', message: `Requête lente (${ms} ms) : GET /livre-dor`, status: 200, method: 'GET', url: '/livre-dor',
        durationMs: ms, requestId: rid, userAgent: choisir(VISITEURS), ipHash: ip(), release: versionA(d),
      });
    }
    if (alea() < 0.35) {
      const d = a(j, entre(9, 23), entre(0, 59), entre(0, 59));
      ajouter(d, {
        level: 'warn', component: 'serveur', message: '404 Not Found : GET /oeuvres/fusion-froide', status: 404, method: 'GET', url: '/oeuvres/fusion-froide',
        requestId: randomUUID(), sessionId: session(), userAgent: choisir(VISITEURS), ipHash: ip(), release: versionA(d),
      });
    }
  }

  // Un vrai bug JavaScript, deux fois en début de semaine (vieux Safari sans <dialog>)
  for (const [j, h] of [[-5, 14], [-4, 18]]) {
    const d = a(j, h, entre(0, 59), entre(0, 59));
    ajouter(d, {
      level: 'error', component: 'front', message: "TypeError: d.showModal is not a function", url: '/oeuvres/curiosity', sessionId: session(),
      userAgent: UA.vieuxSafari, ipHash: ip(),
      stack: "TypeError: d.showModal is not a function\n    at HTMLDocument.<anonymous> (/_astro/Base.astro_astro_type_script_index_0_lang.BiKgzXW6.js:1:412)",
      context: { src: '/_astro/Base.astro_astro_type_script_index_0_lang.BiKgzXW6.js', ligne: 1 }, release: versionA(d),
    });
  }

  // Connexions admin les jours ouvrés (dont la dernière avant le départ d'hier)
  for (const j of [-6, -5, -4, -3, -2]) {
    ajouter(a(j, 9, entre(0, 30), entre(0, 59)), { level: 'info', component: 'auth', message: 'Connexion admin réussie', method: 'POST', url: '/admin/login', ipHash: hashIp('192.0.2.10'), userAgent: UA.firefox });
  }
  ajouter(a(-1, 9, 12, 8), { level: 'info', component: 'auth', message: 'Connexion admin réussie', method: 'POST', url: '/admin/login', ipHash: hashIp('192.0.2.10'), userAgent: UA.firefox });

  // ---------- L'incident d'hier ----------
  ajouter(a(-1, 15, 45, 3), { level: 'info', component: 'auth', message: 'Déconnexion admin', method: 'POST', url: '/admin/logout', ipHash: hashIp('192.0.2.10'), userAgent: UA.firefox, release: '1.2.4' });
  ajouter(a(-1, 16, 2, 11), {
    level: 'info', component: 'serveur', message: 'Démarrage version 1.3.0', release: '1.3.0',
    context: { port: 4321, node: 'v22.23.5', motif: 'déploiement', changements: 'refonte du formulaire du livre d\'or' },
  });

  // 37 envois du livre d'or échouent entre 16h07 et 16h40 : le maxlength du formulaire a disparu en 1.3.0
  const sessions = Array.from({ length: 14 }, () => ({ id: session(), ua: choisir(VISITEURS), ip: ip(), incidents: [] }));
  const debut = a(-1, 16, 7, 4).getTime();
  const fin = a(-1, 16, 40, 31).getTime();
  const SQL = 'INSERT INTO livre_or (pseudo, message, created_at, ip_hash) VALUES (@pseudo, @message, @created_at, @ip_hash)';
  for (let i = 0; i < 37; i++) {
    const t = new Date(i === 36 ? fin : debut + Math.round(((fin - debut) * i) / 36) + entre(-20, 20) * 1000 * (i > 0 ? 1 : 0));
    const s = sessions[i < 14 ? i : entre(0, 13)];
    const rid = randomUUID();
    const longueur = entre(512, 1480);
    const commun = { requestId: rid, sessionId: s.id, method: 'POST', url: '/livre-dor', userAgent: s.ua, ipHash: s.ip, release: '1.3.0' };
    ajouter(t, {
      ...commun, level: 'error', component: 'db', durationMs: 1,
      message: 'SQLITE_CONSTRAINT_CHECK sur livre_or : CHECK constraint failed: length(message) BETWEEN 5 AND 500',
      stack: 'SqliteError: CHECK constraint failed: length(message) BETWEEN 5 AND 500\n    at executer (file:///app/dist/server/chunks/db_C1x9QmTe.mjs:41:27)\n    at run (file:///app/dist/server/chunks/db_C1x9QmTe.mjs:74:3)\n    at enregistrer (file:///app/dist/server/pages/livre-dor.astro.mjs:31:7)',
      context: { label: 'livre_or.inserer', code: 'SQLITE_CONSTRAINT_CHECK', sql: SQL, table: 'livre_or', parametres: ['pseudo', 'message', 'created_at', 'ip_hash'], duree_ms: 1 },
    });
    ajouter(plus(t, 2), {
      ...commun, level: 'error', component: 'api:livre-or', status: 500,
      message: "Échec de l'enregistrement : Erreur base de données (SQLITE_CONSTRAINT_CHECK) pendant « livre_or.inserer »",
      stack: "ErreurBase: Erreur base de données (SQLITE_CONSTRAINT_CHECK) pendant « livre_or.inserer »\n    at executer (file:///app/dist/server/chunks/db_C1x9QmTe.mjs:52:11)",
      context: { longueurs: { pseudo: entre(4, 14), message: longueur } },
    });
    ajouter(plus(t, entre(30, 60)), { ...commun, level: 'error', component: 'serveur', status: 500, durationMs: entre(30, 60), message: '500 sur POST /livre-dor' });
    const incident = rid.slice(0, 8);
    s.incidents.push(incident);
    ajouter(plus(t, entre(700, 1400)), {
      level: 'error', component: 'front', sessionId: s.id, url: '/livre-dor', userAgent: s.ua, ipHash: s.ip, release: '1.3.0',
      message: `Page « faille temporelle » affichée (incident ${incident})`, context: { incident },
    });
  }

  // 4 signalements de visiteurs
  const TEXTES = [
    "J'ai écrit un long message dans le livre d'or et ça a planté",
    "Page d'erreur faille temporelle quand j'envoie mon message, j'ai tout perdu",
    "Impossible de signer le livre d'or, erreur 500 à chaque fois",
    "Le livre d'or ne marche plus ? Mon texte était un peu long…",
  ];
  [[12, 14], [19, 2], [31, 45], [38, 20]].forEach(([m, s], i) => {
    const sess = sessions[[1, 4, 8, 11][i]];
    const d = a(-1, 16, m, s);
    const rid = randomUUID();
    ajouter(d, {
      level: 'warn', component: 'signalement', message: `Signalement visiteur « ${TEXTES[i]} »`, method: 'POST', url: '/livre-dor',
      requestId: rid, sessionId: sess.id, userAgent: sess.ua, ipHash: sess.ip, release: '1.3.0',
      context: {
        reference: `REF-${rid.replace(/-/g, '').slice(0, 6).toUpperCase()}`,
        message: TEXTES[i],
        page: '/livre-dor',
        incident: sess.incidents[0] ?? null,
        erreursRecentes: [{ level: 'error', message: `Page « faille temporelle » affichée (incident ${sess.incidents[0] ?? 'inconnu'})`, url: '/livre-dor' }],
      },
    });
  });

  // 16h41 : six visiteurs sous Firefox Android sans synthèse vocale
  for (let i = 0; i < 6; i++) {
    const n = entre(1, 12);
    ajouter(a(-1, 16, 41, 4 + i * 9), {
      level: 'warn', component: 'front', message: 'speechSynthesis indisponible sur ce navigateur', url: `/visite-guidee/${String(n).padStart(2, '0')}`,
      sessionId: session(), userAgent: UA.firefoxAndroid, ipHash: ip(), release: '1.3.0', context: { ua: UA.firefoxAndroid.slice(0, 120) },
    });
  }

  // 16h45 : correctif déployé, les erreurs cessent
  ajouter(a(-1, 16, 45, 6), {
    level: 'info', component: 'serveur', message: 'Démarrage version 1.3.1', release: '1.3.1',
    context: { port: 4321, node: 'v22.23.5', motif: 'correctif', changements: 'maxlength du livre d\'or rétabli' },
  });

  // Ce matin : trafic normal (un 429, une connexion admin à 10h30 si l'heure est passée)
  ajouter(a(0, 8, 52, 40), {
    level: 'warn', component: 'api:souvenirs', message: 'Limite de requêtes atteinte sur souvenirs', status: 429, method: 'POST', url: '/api/souvenirs/philae',
    requestId: randomUUID(), sessionId: session(), userAgent: UA.android, ipHash: ip(), release: '1.3.1',
  });
  ajouter(a(0, 10, 30, 2), { level: 'info', component: 'auth', message: 'Connexion admin réussie', method: 'POST', url: '/admin/login', ipHash: hashIp('192.0.2.10'), userAgent: UA.firefox, release: '1.3.1' });
});
insererTout();

// Statuts de démonstration : les robots sont connus et ignorés
const robots = empreinte('serveur', '404 Not Found : GET /wp-login.php', null);
db.prepare(
  `INSERT INTO issue_status (fingerprint, status, note, updated_at) VALUES (?, 'ignore', 'Robots : sans gravité.', ?)
   ON CONFLICT(fingerprint) DO UPDATE SET status = excluded.status, note = excluded.note, updated_at = excluded.updated_at`,
).run(robots, new Date().toISOString());

const total = db.prepare("SELECT COUNT(*) AS n FROM logs WHERE source = 'seed'").get().n;
console.log(`Démo des logs : ${supprimes} anciennes lignes supprimées, ${ajoutes} ajoutées (${total} en base).`);
console.log("Ouvrez /admin : le résumé « depuis hier 15h45 » raconte l'incident du livre d'or.");
fermerDb();
