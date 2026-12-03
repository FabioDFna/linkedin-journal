//in questo file ci sono le funzioni per connettersi al database e fare le query

const db = require('../db/database');

const { isValidDate } = require('../utils/validation');

function getPostsWithMetrics() {
    return db.prepare(`
      SELECT
        p.id,
        p.title_or_excerpt,
        p.linkedin_url,
        p.topic,
        p.format,
        p.published_at,
        latest.recorded_date AS last_recorded_date,
        latest.impressions,
        latest.reactions,
        latest.comments,
        latest.engagements,
        latest.network_impressions_pct,
        latest.off_network_impressions_pct,
        latest.members_reached,
        latest.followers_gained,
        latest.profile_visitors,
        latest.reposts,
        latest.saves,
        latest.sends,
        latest.custom_button_interactions,
        previous.recorded_date AS previous_recorded_date,
        CASE WHEN previous.id IS NULL THEN NULL
          ELSE latest.impressions - previous.impressions
        END AS delta_impressions,
        CASE WHEN previous.id IS NULL THEN NULL
          ELSE latest.reactions - previous.reactions
        END AS delta_reactions,
        CASE WHEN previous.id IS NULL THEN NULL
          ELSE latest.comments - previous.comments
        END AS delta_comments,
        CASE WHEN previous.id IS NULL OR latest.engagements IS NULL OR previous.engagements IS NULL THEN NULL
          ELSE latest.engagements - previous.engagements
        END AS delta_engagements
      FROM posts p
      LEFT JOIN post_metrics latest ON latest.id = (
        SELECT id
        FROM post_metrics
        WHERE post_id = p.id
        ORDER BY recorded_date DESC
        LIMIT 1
      )
      LEFT JOIN post_metrics previous ON previous.id = (
        SELECT id
        FROM post_metrics
        WHERE post_id = p.id
          AND recorded_date < latest.recorded_date
        ORDER BY recorded_date DESC
        LIMIT 1
      )
      ORDER BY p.published_at DESC, p.id DESC
    `).all();
}

function listPosts(req, res) {
    res.json(getPostsWithMetrics());
}

function getDashboard(req, res) {
    const posts = getPostsWithMetrics();
    const trackedPosts = posts.filter((post) => post.impressions !== null && post.impressions > 0);
    const avgEngagementRate = trackedPosts.length
      ? trackedPosts.reduce(
        (total, post) => {
          const engagements = post.engagements ?? (post.reactions ?? 0) + (post.comments ?? 0);
          return total + (engagements / post.impressions) * 100;
        },
        0
      ) / trackedPosts.length
      : 0;

    res.json({
      total_posts: posts.length,
      total_impressions: posts.reduce((total, post) => total + (post.impressions || 0), 0),
      avg_engagement_rate: avgEngagementRate
    });
}

function normalizePostInput(body) {
    const {
      title_or_excerpt,
      linkedin_url = null,
      topic = null,
      format = null,
      published_at
    } = body;

    if (typeof title_or_excerpt !== 'string' || !title_or_excerpt.trim()) {
      return { error: 'Il titolo o estratto è obbligatorio.' };
    }

    if (title_or_excerpt.trim().length > 5000) {
      return { error: 'Il titolo o estratto non può superare 5000 caratteri.' };
    }

    if (!isValidDate(published_at)) {
      return { error: 'La data di pubblicazione deve essere valida e nel formato YYYY-MM-DD.' };
    }

    const optionalFields = [linkedin_url, topic, format];
    if (optionalFields.some((value) => value !== null && typeof value !== 'string')) {
      return { error: 'URL, argomento e formato devono essere testo.' };
    }

    const normalizedUrl = typeof linkedin_url === 'string' ? linkedin_url.trim() || null : null;
    if (normalizedUrl) {
      try {
        const parsedUrl = new URL(normalizedUrl);
        if (!['http:', 'https:'].includes(parsedUrl.protocol)) {
          return { error: 'Il link deve iniziare con http:// o https://.' };
        }
      } catch {
        return { error: 'Inserisci un link valido.' };
      }
    }

    const normalizedTopic = typeof topic === 'string' ? topic.trim() || null : null;
    const normalizedFormat = typeof format === 'string' ? format.trim() || null : null;
    if ((normalizedTopic && normalizedTopic.length > 120) ||
        (normalizedFormat && normalizedFormat.length > 120) ||
        (normalizedUrl && normalizedUrl.length > 2048)) {
      return { error: 'Argomento e formato devono restare entro 120 caratteri; il link entro 2048.' };
    }

    return {
      data: {
        title_or_excerpt: title_or_excerpt.trim(),
        linkedin_url: normalizedUrl,
        topic: normalizedTopic,
        format: normalizedFormat,
        published_at
      }
    };
}

function createPost(req, res) {
    const normalized = normalizePostInput(req.body || {});
    if (normalized.error) {
      return res.status(400).json({ error: normalized.error });
    }

    const postData = normalized.data;
    const result = db.prepare(`
      INSERT INTO posts (title_or_excerpt, linkedin_url, topic, format, published_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      postData.title_or_excerpt,
      postData.linkedin_url,
      postData.topic,
      postData.format,
      postData.published_at
    );

    const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(post);
}

function updatePost(req, res) {
    const postId = Number(req.params.id);
    if (!Number.isSafeInteger(postId) || postId < 1) {
      return res.status(400).json({ error: 'ID post non valido.' });
    }

    const postData = normalizePostInput(req.body || {});
    if (postData.error) {
      return res.status(400).json({ error: postData.error });
    }

    const result = db.prepare(`
      UPDATE posts
      SET title_or_excerpt = ?, linkedin_url = ?, topic = ?, format = ?, published_at = ?
      WHERE id = ?
    `).run(
      postData.data.title_or_excerpt,
      postData.data.linkedin_url,
      postData.data.topic,
      postData.data.format,
      postData.data.published_at,
      postId
    );

    if (result.changes === 0) {
      return res.status(404).json({ error: 'Post non trovato.' });
    }

    const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId);
    res.json(post);
}

function deletePost(req, res) {
    const postId = Number(req.params.id);
    if (!Number.isSafeInteger(postId) || postId < 1) {
      return res.status(400).json({ error: 'ID post non valido.' });
    }

    const result = db.prepare('DELETE FROM posts WHERE id = ?').run(postId);
    if (result.changes === 0) {
      return res.status(404).json({ error: 'Post non trovato.' });
    }

    res.status(204).end();
}

module.exports = {
    listPosts,
    getDashboard,
      createPost,
      updatePost,
      deletePost
};
