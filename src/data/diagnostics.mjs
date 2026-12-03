// Pistes de diagnostic : « motif → piste », appliquées par le logger pour remplir la colonne hint.
// JS pur : partagé par server.mjs, le code Astro et les scripts (seed).
// L'ordre compte : la première règle qui correspond gagne (du plus précis au plus général).

/** @typedef {{ component: string, message: string, level: string, status?: number|null, url?: string|null }} EntreeDiag */

/** @type {{ id: string, motif: string, piste: string, test: (e: EntreeDiag) => boolean }[]} */
export const PISTES = [
  {
    id: 'sqlite-check',
    motif: 'SQLITE_CONSTRAINT_CHECK',
    piste:
      'Une donnée ne respecte pas une contrainte (souvent une longueur). Vérifier la validation du formulaire concerné (front et zod) par rapport à db/schema.sql.',
    test: (e) => /SQLITE_CONSTRAINT_CHECK/.test(e.message),
  },
  {
    id: 'sqlite-notnull-unique',
    motif: 'SQLITE_CONSTRAINT_NOTNULL / _UNIQUE',
    piste: 'Champ manquant ou doublon : comparer le payload (context) au schéma.',
    test: (e) => /SQLITE_CONSTRAINT_(NOTNULL|UNIQUE|PRIMARYKEY)/.test(e.message),
  },
  {
    id: 'sqlite-busy',
    motif: 'SQLITE_BUSY',
    piste: 'Base verrouillée par une écriture concurrente : vérifier les transactions longues, augmenter busy_timeout.',
    test: (e) => /SQLITE_(BUSY|LOCKED)/.test(e.message),
  },
  {
    id: 'sqlite-readonly',
    motif: 'SQLITE_READONLY / SQLITE_CANTOPEN',
    piste: "Droits d'écriture ou chemin du fichier : vérifier DATABASE_PATH et les permissions du volume data/.",
    test: (e) => /SQLITE_(READONLY|CANTOPEN)/.test(e.message),
  },
  {
    id: 'sqlite-syntaxe',
    motif: 'SQLITE_ERROR + syntax error',
    piste: 'Requête SQL invalide : bug de code, regarder la requête et la stack, à transmettre aux devs.',
    test: (e) => /SQLITE_ERROR/.test(e.message) && /syntax error/i.test(e.message),
  },
  {
    id: 'robot',
    motif: 'statut 404 sur /wp-*, .php, .env',
    piste: 'Robot qui scanne le site : sans gravité, à ignorer.',
    test: (e) => e.status === 404 && /\/wp-|\.php\b|\/\.env|\/\.git|\/xmlrpc/i.test(`${e.url ?? ''} ${e.message}`),
  },
  {
    id: 'oeuvre-404',
    motif: 'statut 404 sur /oeuvres/*',
    piste: 'Lien cassé ou slug renommé : vérifier src/content/oeuvres.',
    test: (e) => e.status === 404 && /\/oeuvres\//.test(`${e.url ?? ''} ${e.message}`),
  },
  {
    id: 'asset-404',
    motif: 'statut 404 sur /_astro/*',
    piste:
      "Fichier de build introuvable : page gardée en cache d'une ancienne version, ou déploiement incomplet. Vérifier dist/client/_astro.",
    test: (e) => e.status === 404 && /\/_astro\//.test(`${e.url ?? ''} ${e.message}`),
  },
  {
    id: 'rate-limit',
    motif: 'statut 429',
    piste: 'Rate limit : visiteur trop rapide ou robot.',
    test: (e) => e.status === 429,
  },
  {
    id: 'lente',
    motif: 'requête lente',
    piste: 'Requête lente : regarder duration_ms et les logs db du même request_id.',
    test: (e) => /lente/i.test(e.message),
  },
  {
    id: 'speech',
    motif: 'speechSynthesis',
    piste: 'Synthèse vocale absente ou bloquée sur ce navigateur : sans gravité, le bouton doit se masquer.',
    test: (e) => /speechSynthesis/.test(e.message),
  },
  {
    id: 'page-500-vue',
    motif: 'page « faille temporelle » vue côté front',
    piste:
      "Le visiteur a vu la page d'erreur 500 : ouvrir le log serveur portant le même code incident (début du request_id) pour trouver la couche en cause.",
    test: (e) => e.component === 'front' && /faille temporelle/i.test(e.message),
  },
  {
    id: 'js',
    motif: 'TypeError / ReferenceError côté front',
    piste: 'Bug JavaScript : voir le navigateur (user_agent) ; souvent une API absente sur ce navigateur.',
    test: (e) => e.component === 'front' && /TypeError|ReferenceError|SyntaxError|Erreur JS|Promesse rejetée/.test(e.message),
  },
  {
    id: 'ressource',
    motif: 'échec de ressource côté front',
    piste: 'Fichier manquant : vérifier le build et le cache.',
    test: (e) => e.component === 'front' && /Ressource absente/.test(e.message),
  },
  {
    id: 'fetch',
    motif: 'fetch en échec côté front',
    piste: 'Réseau du visiteur ou serveur indisponible : regarder les logs serveur à la même heure (le requestId du contexte les relie).',
    test: (e) => e.component === 'front' && /^fetch/.test(e.message),
  },
  {
    id: 'memoire-front',
    motif: 'jauge mémoire > 250 Mo',
    piste: "Page trop gourmande sur ce navigateur : noter l'URL, ouvrir le Gestionnaire de tâches de Chrome et chercher la fuite (écouteurs, minuteurs).",
    test: (e) => e.component === 'front' && /Mémoire élevée/.test(e.message),
  },
  {
    id: 'externe',
    motif: 'externe timeout',
    piste: 'Service tiers injoignable : réessayer, vérifier la connectivité sortante.',
    test: (e) => e.component === 'externe',
  },
  {
    id: 'rss',
    motif: 'RSS > 200 Mo',
    piste: 'Mémoire serveur élevée : vérifier les fuites (rate limiter, caches) et redémarrer si besoin.',
    test: (e) => /RSS/.test(e.message),
  },
  {
    id: 'signalement',
    motif: 'signalement de visiteur',
    piste:
      "Un visiteur a signalé un problème : lire son message, puis la chronologie de sa session (session_id) pour retrouver l'erreur technique.",
    test: (e) => e.component === 'signalement',
  },
  {
    id: 'auth-defaut',
    motif: 'mot de passe admin par défaut',
    piste: "Le mot de passe d'exemple est encore actif : définir ADMIN_PASSWORD (et SESSION_SECRET) dans .env, puis redémarrer.",
    test: (e) => e.component === 'auth' && /par défaut/.test(e.message),
  },
  {
    id: 'auth',
    motif: 'échec de connexion admin',
    piste: "Mot de passe erroné : faute de frappe ou tentative d'intrusion. Au-delà de 5 essais en 15 minutes, l'adresse est bloquée.",
    test: (e) => e.component === 'auth' && /Échec de connexion/.test(e.message),
  },
  {
    id: 'contenu',
    motif: "slug d'œuvre inconnu",
    piste: "Un lien ou un script demande une œuvre qui n'existe pas : vérifier src/content/oeuvres et les liens qui y mènent.",
    test: (e) => e.component === 'contenu',
  },
  {
    id: 'validation',
    motif: 'validation zod refusée (400)',
    piste: 'Données invalides : souvent un robot ou un formulaire contourné. Comparer les champs du context aux règles de validation.',
    test: (e) => e.status === 400 || /Validation refusée/.test(e.message),
  },
  {
    id: 'fatal',
    motif: 'fatal',
    piste: 'Le processus a planté ou a failli : regarder le log fatal et le redémarrage qui suit.',
    test: (e) => e.level === 'fatal',
  },
  {
    id: '404',
    motif: 'statut 404',
    piste: 'Page ou fichier introuvable : lien cassé, ancienne adresse ou faute de frappe. Si le lien vient du site lui-même, le corriger.',
    test: (e) => e.status === 404,
  },
  {
    id: 'http-500',
    motif: 'statut 5xx',
    piste: "Erreur serveur : ouvrir la chronologie du même request_id pour trouver la couche en cause (db, api, externe…).",
    test: (e) => typeof e.status === 'number' && e.status >= 500,
  },
];

/** Renvoie la piste de diagnostic correspondant à une entrée de journal, ou null */
export function trouverPiste(entree) {
  for (const p of PISTES) {
    try {
      if (p.test(entree)) return p.piste;
    } catch {
      /* une règle défaillante ne doit jamais casser le logger */
    }
  }
  return null;
}
