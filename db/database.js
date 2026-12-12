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

module.exports = db;
