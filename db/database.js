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

module.exports = db;