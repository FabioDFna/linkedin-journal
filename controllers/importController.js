const db = require('../db/database');
const {
  WorkbookImportError,
  normalizeLinkedInUrl,
  parseLinkedInWorkbook
} = require('../services/linkedinWorkbook');

function displayDate(isoDate) {
  const [year, month, day] = isoDate.split('-');
  return `${day}/${month}/${year}`;
}

function importLinkedInWorkbook(req, res, next) {
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ error: 'Seleziona un file XLSX valido.' });
  }

  const preserveExistingMetrics = req.query.preserve_existing_metrics === 'true';
  parseLinkedInWorkbook(req.body)
    .then(({
      snapshotDate,
      posts,
      skippedRows,
      accountSnapshots,
      dailyMetrics,
      demographics
    }) => {
      const importWorkbook = db.transaction(() => {
        const metricColumns = [
          'impressions',
          'reactions',
          'comments',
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
        const metricUpdates = metricColumns.map((column) => {
          const currentValue = `post_metrics.${column}`;
          return `${column} = COALESCE(${
            preserveExistingMetrics ? currentValue : `excluded.${column}`
          }, ${preserveExistingMetrics ? `excluded.${column}` : currentValue})`;
        });
        const existingPosts = db.prepare(`
          SELECT id, title_or_excerpt, linkedin_url, published_at, format
          FROM posts
          WHERE linkedin_url IS NOT NULL
        `).all();
        const postsByUrl = new Map();
        for (const post of existingPosts) {
          const key = normalizeLinkedInUrl(post.linkedin_url);
          if (key && !postsByUrl.has(key)) {
            postsByUrl.set(key, post);
          }
        }

        const insertPost = db.prepare(`
          INSERT INTO posts (title_or_excerpt, linkedin_url, topic, format, published_at)
          VALUES (?, ?, NULL, ?, ?)
        `);
        const updatePost = db.prepare(`
          UPDATE posts SET published_at = ?, format = COALESCE(?, format)
          WHERE id = ?
        `);
        const findSnapshot = db.prepare(`
          SELECT id FROM post_metrics WHERE post_id = ? AND recorded_date = ?
        `);
        const saveSnapshot = db.prepare(`
          INSERT INTO post_metrics (
            post_id, recorded_date, ${metricColumns.join(', ')}
          )
          VALUES (?, ?, ${metricColumns.map(() => '?').join(', ')})
          ON CONFLICT (post_id, recorded_date) DO UPDATE SET
            ${metricUpdates.join(', ')}
        `);
        const saveAccountSnapshot = db.prepare(`
          INSERT INTO account_snapshots (
            snapshot_date, total_impressions, members_reached, total_followers
          )
          VALUES (?, ?, ?, ?)
          ON CONFLICT (snapshot_date) DO UPDATE SET
            total_impressions = COALESCE(excluded.total_impressions, account_snapshots.total_impressions),
            members_reached = COALESCE(excluded.members_reached, account_snapshots.members_reached),
            total_followers = COALESCE(excluded.total_followers, account_snapshots.total_followers)
        `);
        const saveDailyMetric = db.prepare(`
          INSERT INTO account_daily_metrics (
            recorded_date, impressions, interactions, new_followers
          )
          VALUES (?, ?, ?, ?)
          ON CONFLICT (recorded_date) DO UPDATE SET
            impressions = COALESCE(excluded.impressions, account_daily_metrics.impressions),
            interactions = COALESCE(excluded.interactions, account_daily_metrics.interactions),
            new_followers = COALESCE(excluded.new_followers, account_daily_metrics.new_followers)
        `);
        const deleteDemographicSource = db.prepare(`
          DELETE FROM audience_demographics
          WHERE snapshot_date = ? AND source = ?
        `);
        const saveDemographic = db.prepare(`
          INSERT INTO audience_demographics (
            snapshot_date, source, category, label, percentage_label
          )
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT (snapshot_date, source, category, label)
          DO UPDATE SET percentage_label = excluded.percentage_label
        `);

        let createdPosts = 0;
        let updatedPosts = 0;
        let createdSnapshots = 0;
        let updatedSnapshots = 0;

        for (const imported of posts) {
          let existing = postsByUrl.get(imported.normalizedUrl);
          let postId;

          if (existing) {
            postId = existing.id;
            if (existing.published_at !== imported.publishedAt ||
                (imported.format && imported.format !== existing.format)) {
              updatePost.run(imported.publishedAt, imported.format, postId);
              updatedPosts += 1;
            }
          } else {
            const result = insertPost.run(
              `Post LinkedIn del ${displayDate(imported.publishedAt)}`,
              imported.url,
              imported.format,
              imported.publishedAt
            );
            postId = result.lastInsertRowid;
            existing = {
              id: postId,
              title_or_excerpt: `Post LinkedIn del ${displayDate(imported.publishedAt)}`,
              linkedin_url: imported.url,
              published_at: imported.publishedAt,
              format: imported.format
            };
            postsByUrl.set(imported.normalizedUrl, existing);
            createdPosts += 1;
          }

          if (metricColumns.every((column) => imported[column] === null)) {
            continue;
          }

          if (findSnapshot.get(postId, snapshotDate)) {
            updatedSnapshots += 1;
          } else {
            createdSnapshots += 1;
          }
          saveSnapshot.run(postId, snapshotDate, ...metricColumns.map((column) => imported[column]));
        }

        for (const snapshot of accountSnapshots) {
          saveAccountSnapshot.run(
            snapshot.snapshotDate,
            snapshot.totalImpressions,
            snapshot.membersReached,
            snapshot.totalFollowers
          );
        }

        for (const metric of dailyMetrics) {
          saveDailyMetric.run(
            metric.recordedDate,
            metric.impressions,
            metric.interactions,
            metric.newFollowers
          );
        }

        const demographicSources = new Set(demographics.map((item) => item.source));
        for (const source of demographicSources) {
          deleteDemographicSource.run(snapshotDate, source);
        }
        for (const item of demographics) {
          saveDemographic.run(
            item.snapshotDate,
            item.source,
            item.category,
            item.label,
            item.percentageLabel
          );
        }

        return {
          created_posts: createdPosts,
          updated_posts: updatedPosts,
          created_snapshots: createdSnapshots,
          updated_snapshots: updatedSnapshots,
          account_snapshots: accountSnapshots.length,
          daily_metrics: dailyMetrics.length,
          demographic_items: demographics.length
        };
      });

      const result = importWorkbook();
      res.json({ ...result, snapshot_date: snapshotDate, skipped_rows: skippedRows });
    })
    .catch((error) => {
      if (error instanceof WorkbookImportError) {
        return res.status(400).json({ error: error.message });
      }
      next(error);
    });
}

module.exports = { importLinkedInWorkbook };
