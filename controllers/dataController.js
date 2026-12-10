const db = require('../db/database');

function clearAllData(req, res) {
  db.transaction(() => {
    db.prepare('DELETE FROM post_metrics').run();
    db.prepare('DELETE FROM posts').run();
    db.prepare('DELETE FROM account_snapshots').run();
    db.prepare('DELETE FROM account_daily_metrics').run();
    db.prepare('DELETE FROM audience_demographics').run();
  })();

  res.status(204).end();
}

module.exports = { clearAllData };
