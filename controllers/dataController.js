const db = require('../db/database');

function clearAllData(req, res) {
  db.transaction(() => {
    db.prepare('DELETE FROM post_metrics').run();
    db.prepare('DELETE FROM posts').run();
    db.prepare('DELETE FROM account_snapshots').run();
    db.prepare('DELETE FROM account_daily_metrics').run();
    db.prepare('DELETE FROM audience_demographics').run();
    db.prepare('DELETE FROM post_drafts').run();
    db.prepare('DELETE FROM tech_trends').run();
    db.prepare('DELETE FROM feed_snapshot_posts').run();
    db.prepare('DELETE FROM feed_snapshots').run();
    // Il profilo/voce resta: è una preferenza, non uno storico. Modificalo
    // dalla sezione Idee post se vuoi azzerarlo.
  })();

  res.status(204).end();
}

module.exports = { clearAllData };
