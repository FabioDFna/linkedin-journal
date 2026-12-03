const db = require('../db/database');
const { isValidDate } = require('../utils/validation');

function getPostMetrics(req, res) {
  const postId = Number(req.params.id);
  if (!Number.isSafeInteger(postId) || postId < 1) {
    return res.status(400).json({ error: 'ID post non valido.' });
  }

  const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(postId);
  if (!post) {
    return res.status(404).json({ error: 'Post non trovato.' });
  }

  const metrics = db.prepare(`
    SELECT id, post_id, recorded_date, impressions, reactions, comments, engagements
    FROM post_metrics
    WHERE post_id = ?
    ORDER BY recorded_date ASC
  `).all(postId);

  res.json(metrics);
}

function saveMetric(req, res) {
  const body = req.body || {};
  const { post_id, recorded_date, impressions, reactions, comments } = body;
  const engagements = body.engagements ?? null;

  if (!Number.isSafeInteger(post_id) || post_id < 1) {
    return res.status(400).json({ error: 'Seleziona un post valido.' });
  }

  if (!isValidDate(recorded_date)) {
    return res.status(400).json({ error: 'La data deve essere valida e nel formato YYYY-MM-DD.' });
  }

  if (![impressions, reactions, comments].every(
    (value) => Number.isSafeInteger(value) && value >= 0
  )) {
    return res.status(400).json({ error: 'Le metriche devono essere numeri interi non negativi.' });
  }

  if (engagements !== null && (!Number.isSafeInteger(engagements) || engagements < 0)) {
    return res.status(400).json({ error: 'I coinvolgimenti devono essere un intero non negativo.' });
  }

  const post = db.prepare('SELECT id FROM posts WHERE id = ?').get(post_id);
  if (!post) {
    return res.status(404).json({ error: 'Post non trovato.' });
  }

  db.prepare(`
    INSERT INTO post_metrics (
      post_id, recorded_date, impressions, reactions, comments, engagements
    )
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (post_id, recorded_date) DO UPDATE SET
      impressions = excluded.impressions,
      reactions = excluded.reactions,
      comments = excluded.comments,
      engagements = COALESCE(excluded.engagements, post_metrics.engagements)
  `).run(post_id, recorded_date, impressions, reactions, comments, engagements);

  const metric = db.prepare(`
    SELECT id, post_id, recorded_date, impressions, reactions, comments, engagements
    FROM post_metrics
    WHERE post_id = ? AND recorded_date = ?
  `).get(post_id, recorded_date);

  res.json(metric);
}

module.exports = { getPostMetrics, saveMetric };
