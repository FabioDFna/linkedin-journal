const db = require('../db/database');

function getAnalytics(req, res) {
  const accountSnapshots = db.prepare(`
    SELECT snapshot_date, total_impressions, members_reached, total_followers
    FROM account_snapshots
    ORDER BY snapshot_date ASC
  `).all();
  const dailyMetrics = db.prepare(`
    SELECT recorded_date, impressions, interactions, new_followers
    FROM account_daily_metrics
    ORDER BY recorded_date ASC
  `).all();
  const latestDemographicDate = db.prepare(`
    SELECT MAX(snapshot_date) AS snapshot_date
    FROM audience_demographics
  `).get().snapshot_date;
  const demographics = latestDemographicDate
    ? db.prepare(`
      SELECT snapshot_date, source, category, label, percentage_label
      FROM audience_demographics
      WHERE snapshot_date = ?
      ORDER BY source, category
    `).all(latestDemographicDate)
    : [];

  res.json({
    account_snapshots: accountSnapshots,
    daily_metrics: dailyMetrics,
    demographics
  });
}

module.exports = { getAnalytics };
