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
    // Dati personali del tab Lavoro: annunci/candidature, eventi, contatti,
    // aziende, versioni CV e offerte vengono cancellati.
    db.prepare('DELETE FROM job_offers').run();
    db.prepare('DELETE FROM cv_versions').run();
    db.prepare('DELETE FROM job_contacts').run();
    db.prepare('DELETE FROM job_events').run();
    db.prepare('DELETE FROM job_listings').run();
    db.prepare('DELETE FROM job_companies').run();
    // Restano solo preferenze/profili modificabili: profilo/voce Nuovi post,
    // CV master e obiettivo settimanale. Non contengono storico candidature.
  })();

  res.status(204).end();
}

module.exports = { clearAllData };
