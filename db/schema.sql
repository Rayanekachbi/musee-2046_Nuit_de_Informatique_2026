-- Schéma du Musée 2046 : exécuté à chaque démarrage (idempotent)
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,                                  -- ISO 8601 UTC
  level TEXT NOT NULL CHECK (level IN ('debug','info','warn','error','fatal')),
  component TEXT NOT NULL,                           -- front, signalement, serveur, api:<nom>, db, auth, externe, contenu
  source TEXT NOT NULL DEFAULT 'server',             -- 'browser' | 'server' | 'seed'
  message TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  hint TEXT,                                         -- piste de diagnostic
  request_id TEXT, session_id TEXT,
  method TEXT, url TEXT, status INTEGER, duration_ms INTEGER,
  user_agent TEXT, ip_hash TEXT,
  stack TEXT, context TEXT,                          -- context = JSON
  release TEXT
);
CREATE INDEX IF NOT EXISTS idx_logs_ts ON logs(ts);
CREATE INDEX IF NOT EXISTS idx_logs_level_ts ON logs(level, ts);
CREATE INDEX IF NOT EXISTS idx_logs_component_ts ON logs(component, ts);
CREATE INDEX IF NOT EXISTS idx_logs_fp ON logs(fingerprint);
CREATE INDEX IF NOT EXISTS idx_logs_req ON logs(request_id);
CREATE INDEX IF NOT EXISTS idx_logs_session ON logs(session_id);

CREATE TABLE IF NOT EXISTS issue_status (
  fingerprint TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'ouvert' CHECK (status IN ('ouvert','transmis','resolu','ignore')),
  note TEXT, updated_at TEXT
);

CREATE TABLE IF NOT EXISTS souvenirs (
  slug TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS livre_or (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pseudo TEXT NOT NULL CHECK (length(pseudo) BETWEEN 2 AND 40),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 5 AND 500),
  created_at TEXT NOT NULL, ip_hash TEXT, hidden INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS propositions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  titre TEXT NOT NULL CHECK (length(titre) BETWEEN 3 AND 80),
  annee INTEGER NOT NULL CHECK (annee BETWEEN 2027 AND 2046),
  salle TEXT NOT NULL,
  description TEXT NOT NULL CHECK (length(description) BETWEEN 20 AND 800),
  signature TEXT,
  created_at TEXT NOT NULL, ip_hash TEXT, hidden INTEGER NOT NULL DEFAULT 0
);
