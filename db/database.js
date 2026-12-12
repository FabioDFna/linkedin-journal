//in questo file ci sono le funzioni per connettersi al database e fare query

const Database = require('better-sqlite3');
const path = require('path');

const dbPath = process.env.LINKEDIN_DB_PATH || path.join(__dirname, 'linkedin-tracker.sqlite');
const db = new Database(dbPath);

db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title_or_excerpt TEXT NOT NULL,
    linkedin_url TEXT,
    topic TEXT,
    format TEXT,
    published_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS post_metrics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    post_id INTEGER NOT NULL,
    recorded_date TEXT NOT NULL,
    impressions INTEGER CHECK (impressions IS NULL OR impressions >= 0),
    reactions INTEGER CHECK (reactions IS NULL OR reactions >= 0),
    comments INTEGER CHECK (comments IS NULL OR comments >= 0),
    engagements INTEGER CHECK (engagements IS NULL OR engagements >= 0),
    network_impressions_pct REAL CHECK (
      network_impressions_pct IS NULL OR network_impressions_pct BETWEEN 0 AND 100
    ),
    off_network_impressions_pct REAL CHECK (
      off_network_impressions_pct IS NULL OR off_network_impressions_pct BETWEEN 0 AND 100
    ),
    members_reached INTEGER CHECK (members_reached IS NULL OR members_reached >= 0),
    followers_gained INTEGER CHECK (followers_gained IS NULL OR followers_gained >= 0),
    profile_visitors INTEGER CHECK (profile_visitors IS NULL OR profile_visitors >= 0),
    reposts INTEGER CHECK (reposts IS NULL OR reposts >= 0),
    saves INTEGER CHECK (saves IS NULL OR saves >= 0),
    sends INTEGER CHECK (sends IS NULL OR sends >= 0),
    custom_button_interactions INTEGER CHECK (
      custom_button_interactions IS NULL OR custom_button_interactions >= 0
    ),
    FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
    UNIQUE (post_id, recorded_date)
  );

  CREATE TABLE IF NOT EXISTS account_snapshots (
    snapshot_date TEXT PRIMARY KEY,
    total_impressions INTEGER CHECK (total_impressions IS NULL OR total_impressions >= 0),
    members_reached INTEGER CHECK (members_reached IS NULL OR members_reached >= 0),
    total_followers INTEGER CHECK (total_followers IS NULL OR total_followers >= 0)
  );

  CREATE TABLE IF NOT EXISTS account_daily_metrics (
    recorded_date TEXT PRIMARY KEY,
    impressions INTEGER CHECK (impressions IS NULL OR impressions >= 0),
    interactions INTEGER CHECK (interactions IS NULL OR interactions >= 0),
    new_followers INTEGER CHECK (new_followers IS NULL OR new_followers >= 0)
  );

  CREATE TABLE IF NOT EXISTS audience_demographics (
    snapshot_date TEXT NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('audience', 'content')),
    category TEXT NOT NULL,
    label TEXT NOT NULL,
    percentage_label TEXT NOT NULL,
    PRIMARY KEY (snapshot_date, source, category, label)
  );
`);

const metricColumns = db.pragma('table_info(post_metrics)');
const metricColumnNames = new Set(metricColumns.map((column) => column.name));
const optionalMetricColumns = [
  'engagements',
  'network_impressions_pct',
  'off_network_impressions_pct',
  'members_reached',
  'followers_gained',
  'profile_visitors',
  'reposts',
  'saves',
  'sends',
  'custom_button_interactions'
];
const needsMetricMigration = optionalMetricColumns.some((name) => !metricColumnNames.has(name)) ||
  ['impressions', 'reactions', 'comments'].some((name) => {
    const column = metricColumns.find((item) => item.name === name);
    return column && column.notnull === 1;
  });

if (needsMetricMigration) {
  const preservedMetricColumns = optionalMetricColumns
    .map((name) => metricColumnNames.has(name) ? name : 'NULL')
    .join(', ');
  db.transaction(() => {
    db.exec(`
      CREATE TABLE post_metrics_migration (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        post_id INTEGER NOT NULL,
        recorded_date TEXT NOT NULL,
        impressions INTEGER CHECK (impressions IS NULL OR impressions >= 0),
        reactions INTEGER CHECK (reactions IS NULL OR reactions >= 0),
        comments INTEGER CHECK (comments IS NULL OR comments >= 0),
        engagements INTEGER CHECK (engagements IS NULL OR engagements >= 0),
        network_impressions_pct REAL CHECK (
          network_impressions_pct IS NULL OR network_impressions_pct BETWEEN 0 AND 100
        ),
        off_network_impressions_pct REAL CHECK (
          off_network_impressions_pct IS NULL OR off_network_impressions_pct BETWEEN 0 AND 100
        ),
        members_reached INTEGER CHECK (members_reached IS NULL OR members_reached >= 0),
        followers_gained INTEGER CHECK (followers_gained IS NULL OR followers_gained >= 0),
        profile_visitors INTEGER CHECK (profile_visitors IS NULL OR profile_visitors >= 0),
        reposts INTEGER CHECK (reposts IS NULL OR reposts >= 0),
        saves INTEGER CHECK (saves IS NULL OR saves >= 0),
        sends INTEGER CHECK (sends IS NULL OR sends >= 0),
        custom_button_interactions INTEGER CHECK (
          custom_button_interactions IS NULL OR custom_button_interactions >= 0
        ),
        FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
        UNIQUE (post_id, recorded_date)
      );

      INSERT INTO post_metrics_migration (
        id, post_id, recorded_date, impressions, reactions, comments, ${optionalMetricColumns.join(', ')}
      )
      SELECT id, post_id, recorded_date, impressions, reactions, comments, ${preservedMetricColumns}
      FROM post_metrics;

      DROP TABLE post_metrics;
      ALTER TABLE post_metrics_migration RENAME TO post_metrics;
    `);
  })();
}

// --- Idee post: profilo, snapshot del feed, trend e bozze -----------------
// Migrazioni idempotenti: CREATE TABLE IF NOT EXISTS + seed con INSERT OR IGNORE.
db.exec(`
  CREATE TABLE IF NOT EXISTS idea_profile (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    display_name TEXT NOT NULL,
    role TEXT NOT NULL,
    skills TEXT NOT NULL,
    voice TEXT NOT NULL,
    avoid TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS feed_snapshots (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    checked_at TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    source TEXT NOT NULL DEFAULT 'Controllo browser in sola lettura',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS feed_snapshot_posts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    snapshot_id INTEGER NOT NULL,
    author TEXT NOT NULL DEFAULT '',
    headline TEXT NOT NULL DEFAULT '',
    theme TEXT NOT NULL DEFAULT '',
    hook TEXT NOT NULL DEFAULT '',
    style TEXT NOT NULL DEFAULT '',
    excerpt TEXT NOT NULL,
    url TEXT NOT NULL DEFAULT '',
    FOREIGN KEY (snapshot_id) REFERENCES feed_snapshots(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_feed_snapshot_posts_snapshot
    ON feed_snapshot_posts (snapshot_id);

  CREATE TABLE IF NOT EXISTS tech_trends (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    source_name TEXT NOT NULL DEFAULT '',
    source_url TEXT NOT NULL DEFAULT '',
    observed_at TEXT NOT NULL DEFAULT (datetime('now')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (title, source_url)
  );

  CREATE TABLE IF NOT EXISTS post_drafts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tone TEXT NOT NULL CHECK (tone IN ('provocatoria', 'ironica', 'educativa')),
    topic TEXT NOT NULL DEFAULT '',
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    rationale TEXT NOT NULL DEFAULT '',
    risk TEXT NOT NULL DEFAULT '',
    mood_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'bozza'
      CHECK (status IN ('bozza', 'pubblicata', 'scartata')),
    feedback TEXT CHECK (feedback IS NULL OR feedback IN ('liked', 'disliked')),
    linked_post_id INTEGER,
    generator TEXT NOT NULL DEFAULT 'locale',
    hashtags_json TEXT NOT NULL DEFAULT '[]',
    media_json TEXT NOT NULL DEFAULT '{}',
    media_variant INTEGER NOT NULL DEFAULT 0,
    generation_batch TEXT NOT NULL DEFAULT '',
    is_current INTEGER NOT NULL DEFAULT 1 CHECK (is_current IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (linked_post_id) REFERENCES posts(id) ON DELETE SET NULL
  );

  CREATE INDEX IF NOT EXISTS idx_post_drafts_created ON post_drafts (created_at DESC, id DESC);
`);

db.prepare(`
  INSERT OR IGNORE INTO idea_profile (id, display_name, role, skills, voice, avoid)
  VALUES (1, ?, ?, ?, ?, ?)
`).run(
  'Fabio Di Fusco',
  'Full-Stack Web Developer',
  'PHP, JavaScript/Node.js, Python, SQL, agentic coding e testing assistiti da AI, percorso in cyber security',
  'Originale e personale, concreto, con esempi reali da developer. A volte provocatorio, altre ironico, altre educativo e serio. Bozze da rifinire personalmente prima della pubblicazione.',
  'Cliché copia-incolla, autocelebrazione vuota, hook basati sulla paura, lead magnet “commenta per la guida”, certificati senza risultato applicato, frasi fatte da LinkedIn.'
);

// Migrazione v2 Idee post: hashtag, media e set corrente delle bozze.
// Idempotente per database già creati con la prima integrazione.
const draftColumnNames = new Set(
  db.pragma('table_info(post_drafts)').map((column) => column.name)
);
const draftMigrations = [
  ['hashtags_json', "TEXT NOT NULL DEFAULT '[]'"],
  ['media_json', "TEXT NOT NULL DEFAULT '{}'"],
  ['media_variant', 'INTEGER NOT NULL DEFAULT 0'],
  ['generation_batch', "TEXT NOT NULL DEFAULT ''"],
  ['is_current', 'INTEGER NOT NULL DEFAULT 1 CHECK (is_current IN (0, 1))']
];
let addedCurrentColumn = false;
for (const [name, definition] of draftMigrations) {
  if (!draftColumnNames.has(name)) {
    db.exec(`ALTER TABLE post_drafts ADD COLUMN ${name} ${definition}`);
    if (name === 'is_current') addedCurrentColumn = true;
  }
}
db.exec('CREATE INDEX IF NOT EXISTS idx_post_drafts_current ON post_drafts (is_current, created_at DESC, id DESC)');
if (addedCurrentColumn) {
  // Al primo aggiornamento mostra solo le ultime 3 bozze non archiviate:
  // le altre restano nel DB come storico, senza allungare l'interfaccia.
  db.exec(`
    UPDATE post_drafts SET is_current = 0
    WHERE id NOT IN (
      SELECT id FROM post_drafts
      WHERE status != 'pubblicata' AND linked_post_id IS NULL
      ORDER BY created_at DESC, id DESC LIMIT 3
    )
  `);
}

// --- Lavoro: annunci, aziende, contatti, pipeline, CV e offerte --------
// Tutti i dati personali di questa sezione restano nel SQLite locale.
// Le migrazioni sono idempotenti e non inseriscono annunci o candidature
// fittizie: viene predisposto solo il CV master con dati professionali noti
// e contatti vuoti, modificabili dall'utente.
db.exec(`
  CREATE TABLE IF NOT EXISTS job_companies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL UNIQUE,
    website TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    sector TEXT NOT NULL DEFAULT '',
    size TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS job_listings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER,
    title TEXT NOT NULL,
    company_name TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    work_mode TEXT NOT NULL DEFAULT ''
      CHECK (work_mode IN ('', 'remoto', 'ibrido', 'presenza')),
    contract_type TEXT NOT NULL DEFAULT '',
    seniority TEXT NOT NULL DEFAULT '',
    salary_min REAL CHECK (salary_min IS NULL OR salary_min >= 0),
    salary_max REAL CHECK (salary_max IS NULL OR salary_max >= 0),
    salary_currency TEXT NOT NULL DEFAULT 'EUR',
    source TEXT NOT NULL DEFAULT 'Manuale',
    source_url TEXT NOT NULL DEFAULT '',
    external_id TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    requirements TEXT NOT NULL DEFAULT '',
    published_at TEXT,
    expires_at TEXT,
    notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'da_valutare'
      CHECK (status IN (
        'da_valutare', 'da_candidare', 'inviata', 'risposta', 'call',
        'colloquio_tecnico', 'colloquio_finale', 'offerta', 'assunto',
        'rifiutata', 'nessuna_risposta', 'ritirata', 'scaduta'
      )),
    outcome_reason TEXT NOT NULL DEFAULT '',
    channel TEXT NOT NULL DEFAULT '',
    applied_at TEXT,
    response_at TEXT,
    next_action TEXT NOT NULL DEFAULT '',
    next_action_at TEXT,
    dedupe_key TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (company_id) REFERENCES job_companies(id) ON DELETE SET NULL
  );

  CREATE INDEX IF NOT EXISTS idx_job_listings_status
    ON job_listings (status, updated_at DESC);
  CREATE INDEX IF NOT EXISTS idx_job_listings_company
    ON job_listings (company_id);

  CREATE TABLE IF NOT EXISTS job_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    listing_id INTEGER NOT NULL,
    event_type TEXT NOT NULL DEFAULT 'status',
    status_from TEXT,
    status_to TEXT,
    event_at TEXT NOT NULL DEFAULT (datetime('now')),
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (listing_id) REFERENCES job_listings(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_job_events_listing
    ON job_events (listing_id, event_at DESC, id DESC);

  CREATE TABLE IF NOT EXISTS job_contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    company_id INTEGER,
    listing_id INTEGER,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT '',
    email TEXT NOT NULL DEFAULT '',
    linkedin_url TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    last_contact_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (company_id) REFERENCES job_companies(id) ON DELETE SET NULL,
    FOREIGN KEY (listing_id) REFERENCES job_listings(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS cv_master (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    full_name TEXT NOT NULL,
    headline TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    linkedin_url TEXT NOT NULL DEFAULT '',
    github_url TEXT NOT NULL DEFAULT '',
    website TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    skills_json TEXT NOT NULL DEFAULT '[]',
    experiences_json TEXT NOT NULL DEFAULT '[]',
    education_json TEXT NOT NULL DEFAULT '[]',
    languages_json TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS cv_versions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    listing_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    headline TEXT NOT NULL DEFAULT '',
    summary TEXT NOT NULL DEFAULT '',
    skills_json TEXT NOT NULL DEFAULT '[]',
    experiences_json TEXT NOT NULL DEFAULT '[]',
    education_json TEXT NOT NULL DEFAULT '[]',
    languages_json TEXT NOT NULL DEFAULT '[]',
    covered_keywords_json TEXT NOT NULL DEFAULT '[]',
    missing_keywords_json TEXT NOT NULL DEFAULT '[]',
    cover_letter TEXT NOT NULL DEFAULT '',
    recruiter_message TEXT NOT NULL DEFAULT '',
    generator TEXT NOT NULL DEFAULT 'locale',
    warning TEXT NOT NULL DEFAULT '',
    is_used INTEGER NOT NULL DEFAULT 0 CHECK (is_used IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (listing_id) REFERENCES job_listings(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_cv_versions_listing
    ON cv_versions (listing_id, created_at DESC, id DESC);

  CREATE TABLE IF NOT EXISTS job_offers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    listing_id INTEGER NOT NULL,
    ral REAL CHECK (ral IS NULL OR ral >= 0),
    contract_type TEXT NOT NULL DEFAULT '',
    location TEXT NOT NULL DEFAULT '',
    presence_days REAL CHECK (presence_days IS NULL OR presence_days BETWEEN 0 AND 7),
    benefits TEXT NOT NULL DEFAULT '',
    start_date TEXT,
    decision_deadline TEXT,
    notes TEXT NOT NULL DEFAULT '',
    scores_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (listing_id) REFERENCES job_listings(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS job_settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    weekly_goal INTEGER NOT NULL DEFAULT 10 CHECK (weekly_goal BETWEEN 0 AND 100),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

db.prepare(`
  INSERT OR IGNORE INTO job_settings (id, weekly_goal) VALUES (1, 10)
`).run();

db.prepare(`
  INSERT OR IGNORE INTO cv_master (
    id, full_name, headline, email, phone, location, linkedin_url,
    github_url, website, summary, skills_json, experiences_json,
    education_json, languages_json
  ) VALUES (1, ?, ?, '', '', '', '', '', '', ?, ?, ?, ?, ?)
`).run(
  'Fabio Di Fusco',
  'Full-Stack Web Developer',
  'Full-Stack Web Developer con esperienza nello sviluppo di applicazioni web con PHP, JavaScript/Node.js, Python e database SQL. Lavora sull’intero ciclo di vita del software, dal confronto con il committente al rilascio e alla manutenzione, con attenzione a testing, refactoring e code review anche assistiti da AI.',
  JSON.stringify([
    'PHP',
    'JavaScript',
    'Node.js',
    'Python',
    'SQL',
    'Sviluppo full-stack',
    'Agentic coding',
    'Testing assistito da AI',
    'Refactoring assistito da AI',
    'Code review',
    'Cyber security (percorso di studio)'
  ]),
  JSON.stringify([
    {
      title: 'Full-Stack / PHP Web Developer',
      company: 'Ideainnova srl',
      location: 'Napoli',
      period: '02/2022 – 11/2026',
      bullets: [
        'Sviluppo full-stack di applicazioni web con PHP, JavaScript/Node.js, Python e database SQL.',
        'Gestione dell’intero ciclo di vita del software, dal confronto con il committente al rilascio e alla manutenzione.',
        'Testing, refactoring e code review anche con supporto di strumenti AI e agentic coding.'
      ]
    },
    {
      title: 'Coordinamento, vendite e relazione con il cliente',
      company: 'Esperienze precedenti, anche in ambito turistico e immobiliare',
      location: '',
      period: '2012 – 2021',
      bullets: [
        'Coordinamento operativo, attività di vendita e gestione della relazione con il cliente.'
      ]
    }
  ]),
  JSON.stringify([
    {
      title: 'Diploma di Istituto Tecnico e Professionale, indirizzo Economia',
      institution: 'I.I.S.S. Nitti',
      period: ''
    }
  ]),
  JSON.stringify([
    { language: 'Italiano', level: 'Madrelingua' },
    { language: 'Inglese', level: 'B2' }
  ])
);

module.exports = db;
