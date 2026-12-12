const { randomUUID } = require('node:crypto');
const db = require('../db/database');
const { generateDrafts, TOPICS } = require('../services/draftGenerator');
const { normalizeHashtags, ensureHashtags } = require('../services/hashtags');
const { chooseMedia, chooseMediaForDrafts } = require('../services/mediaProvider');
const { fetchPublicTrends } = require('../services/trendProvider');

const MOOD_OPTIONS = {
  intention: ['provocare', 'insegnare', 'far-ridere', 'raccontare'],
  energy: ['carico', 'riflessivo', 'stanco-lucido', 'incazzato-col-codice'],
  exposure: ['prudente', 'diretto', 'senza-filtri'],
  topic: Object.keys(TOPICS)
};
const DRAFT_STATUSES = ['bozza', 'pubblicata', 'scartata'];
const DRAFT_FEEDBACK = ['liked', 'disliked'];

function cleanText(value, maxLength) {
  if (value === undefined || value === null) {
    return '';
  }
  if (typeof value !== 'string') {
    return null;
  }
  const cleaned = value.trim();
  return cleaned.length <= maxLength ? cleaned : null;
}

function cleanUrl(value) {
  const cleaned = cleanText(value, 2048);
  if (cleaned === null || cleaned === '') {
    return cleaned;
  }
  try {
    const parsed = new URL(cleaned);
    return ['http:', 'https:'].includes(parsed.protocol) ? cleaned : null;
  } catch {
    return null;
  }
}

function parseId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id >= 1 ? id : null;
}

function getProfile() {
  return db.prepare('SELECT * FROM idea_profile WHERE id = 1').get();
}

function getLatestSnapshot() {
  const snapshot = db.prepare(`
    SELECT * FROM feed_snapshots ORDER BY checked_at DESC, id DESC LIMIT 1
  `).get();
  if (!snapshot) {
    return null;
  }
  snapshot.posts = db.prepare(`
    SELECT * FROM feed_snapshot_posts WHERE snapshot_id = ? ORDER BY id ASC
  `).all(snapshot.id);
  return snapshot;
}

function listTrends() {
  return db.prepare(`
    SELECT * FROM tech_trends ORDER BY observed_at DESC, id DESC LIMIT 30
  `).all();
}

function presentDraft(draft) {
  const parsedHashtags = safeParseJson(draft.hashtags_json);
  const hashtags = ensureHashtags(Array.isArray(parsedHashtags) ? parsedHashtags : [], {
    topic: draft.topic,
    tone: draft.tone
  });
  const media = safeParseJson(draft.media_json);
  const hashtagsText = hashtags.join(' ');
  return {
    ...draft,
    mood: safeParseJson(draft.mood_json),
    hashtags,
    hashtags_text: hashtagsText,
    media: media && typeof media === 'object' && !Array.isArray(media) ? media : {},
    copy_text: `${draft.title}\n\n${draft.body}\n\n${hashtagsText}`
  };
}

function listDrafts() {
  // Solo il set corrente è visibile: massimo le ultime 3 bozze generate.
  return db.prepare(`
    SELECT d.*, p.title_or_excerpt AS linked_post_title
    FROM post_drafts d
    LEFT JOIN posts p ON p.id = d.linked_post_id
    WHERE d.is_current = 1
    ORDER BY d.id ASC
    LIMIT 3
  `).all().map(presentDraft);
}

function listDraftHistory(limit = 60) {
  return db.prepare(`
    SELECT d.*, p.title_or_excerpt AS linked_post_title
    FROM post_drafts d
    LEFT JOIN posts p ON p.id = d.linked_post_id
    ORDER BY d.created_at DESC, d.id DESC
    LIMIT ?
  `).all(limit).map(presentDraft);
}

function safeParseJson(value) {
  try {
    return JSON.parse(value || '{}');
  } catch {
    return {};
  }
}

function trackedPostSignals() {
  const rows = db.prepare(`
    SELECT
      p.id, p.title_or_excerpt, p.topic, p.format, p.published_at,
      latest.impressions, latest.reactions, latest.comments, latest.engagements
    FROM posts p
    LEFT JOIN post_metrics latest ON latest.id = (
      SELECT id FROM post_metrics
      WHERE post_id = p.id
      ORDER BY recorded_date DESC
      LIMIT 1
    )
    ORDER BY p.published_at DESC, p.id DESC
  `).all();

  const tracked = rows.filter((row) => row.impressions > 0);
  const rate = (row) => {
    const engagements = row.engagements ?? ((row.reactions ?? 0) + (row.comments ?? 0));
    return (engagements / row.impressions) * 100;
  };
  const bestBy = (key) => {
    const groups = new Map();
    for (const row of tracked) {
      const value = String(row[key] || '').trim();
      if (!value) continue;
      const group = groups.get(value) || { total: 0, count: 0 };
      group.total += rate(row);
      group.count += 1;
      groups.set(value, group);
    }
    let best = null;
    for (const [value, group] of groups) {
      const average = group.total / group.count;
      if (!best || average > best.average) {
        best = { value, average };
      }
    }
    return best ? best.value : null;
  };

  const feedbackRows = db.prepare(`
    SELECT tone, feedback, COUNT(*) AS total
    FROM post_drafts
    WHERE feedback IS NOT NULL
    GROUP BY tone, feedback
  `).all();
  const tonesFor = (feedback) => feedbackRows
    .filter((row) => row.feedback === feedback)
    .sort((a, b) => b.total - a.total)
    .map((row) => row.tone);

  return {
    trackedCount: tracked.length,
    bestTopic: bestBy('topic'),
    bestFormat: bestBy('format'),
    avgEngagementRate: tracked.length
      ? tracked.reduce((total, row) => total + rate(row), 0) / tracked.length
      : null,
    likedTones: tonesFor('liked'),
    dislikedTones: tonesFor('disliked'),
    trackedPosts: rows.map((row) => ({
      id: row.id,
      title_or_excerpt: row.title_or_excerpt,
      topic: row.topic,
      format: row.format,
      published_at: row.published_at,
      impressions: row.impressions,
      engagements: row.engagements ??
        (row.impressions === null ? null : (row.reactions ?? 0) + (row.comments ?? 0))
    }))
  };
}

function getIdeas(req, res) {
  const signals = trackedPostSignals();
  res.json({
    profile: getProfile(),
    latest_snapshot: getLatestSnapshot(),
    trends: listTrends(),
    drafts: listDrafts(),
    tracked_posts: signals.trackedPosts,
    signals: {
      tracked_count: signals.trackedCount,
      best_topic: signals.bestTopic,
      best_format: signals.bestFormat,
      avg_engagement_rate: signals.avgEngagementRate,
      liked_tones: signals.likedTones,
      disliked_tones: signals.dislikedTones
    },
    archived_drafts_count: db.prepare(
      'SELECT COUNT(*) AS total FROM post_drafts WHERE is_current = 0'
    ).get().total,
    ai_provider_configured: Boolean(
      process.env.LINKEDIN_JOURNAL_AI_API_KEY && process.env.LINKEDIN_JOURNAL_AI_MODEL
    ),
    media_provider: String(process.env.LINKEDIN_JOURNAL_MEDIA_PROVIDER || 'auto').toLowerCase(),
    giphy_configured: Boolean(process.env.LINKEDIN_JOURNAL_GIPHY_API_KEY),
    trends_provider: String(process.env.LINKEDIN_JOURNAL_TRENDS_PROVIDER || 'auto').toLowerCase()
  });
}

function updateProfile(req, res) {
  const body = req.body || {};
  const fields = {
    display_name: cleanText(body.display_name, 120),
    role: cleanText(body.role, 160),
    skills: cleanText(body.skills, 1000),
    voice: cleanText(body.voice, 1500),
    avoid: cleanText(body.avoid, 1500)
  };
  if (Object.values(fields).some((value) => value === null || value === '')) {
    return res.status(400).json({
      error: 'Nome, ruolo, competenze, voce e cose da evitare sono obbligatori e devono restare entro i limiti indicati.'
    });
  }

  db.prepare(`
    UPDATE idea_profile
    SET display_name = ?, role = ?, skills = ?, voice = ?, avoid = ?,
        updated_at = datetime('now')
    WHERE id = 1
  `).run(fields.display_name, fields.role, fields.skills, fields.voice, fields.avoid);

  return res.json(getProfile());
}

function importFeedSnapshot(req, res) {
  const body = req.body || {};
  const checkedAt = cleanText(body.checked_at, 64);
  const summary = cleanText(body.summary, 4000);
  const source = cleanText(body.source, 200) || 'Controllo browser in sola lettura';
  if (!checkedAt || Number.isNaN(Date.parse(checkedAt)) || summary === null) {
    return res.status(400).json({
      error: 'checked_at deve essere una data/ora ISO valida; summary deve essere testo entro 4000 caratteri.'
    });
  }
  if (!Array.isArray(body.posts) || body.posts.length === 0 || body.posts.length > 25) {
    return res.status(400).json({ error: 'posts deve contenere da 1 a 25 post dello snapshot.' });
  }

  const posts = [];
  for (const rawPost of body.posts) {
    if (!rawPost || typeof rawPost !== 'object' || Array.isArray(rawPost)) {
      return res.status(400).json({ error: 'Ogni post dello snapshot deve essere un oggetto JSON.' });
    }
    const post = {
      author: cleanText(rawPost.author, 160),
      headline: cleanText(rawPost.headline, 240),
      theme: cleanText(rawPost.theme, 160),
      hook: cleanText(rawPost.hook, 400),
      style: cleanText(rawPost.style, 160),
      excerpt: cleanText(rawPost.excerpt, 4000),
      url: cleanUrl(rawPost.url)
    };
    if (Object.values(post).some((value) => value === null) || !post.excerpt) {
      return res.status(400).json({
        error: 'Ogni post richiede excerpt; gli altri campi devono essere testo entro i limiti e url http/https.'
      });
    }
    posts.push(post);
  }

  const snapshotId = db.transaction(() => {
    const result = db.prepare(`
      INSERT INTO feed_snapshots (checked_at, summary, source) VALUES (?, ?, ?)
    `).run(new Date(checkedAt).toISOString(), summary, source);
    const insertPost = db.prepare(`
      INSERT INTO feed_snapshot_posts
        (snapshot_id, author, headline, theme, hook, style, excerpt, url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const post of posts) {
      insertPost.run(
        result.lastInsertRowid, post.author, post.headline, post.theme,
        post.hook, post.style, post.excerpt, post.url
      );
    }
    return result.lastInsertRowid;
  })();

  const snapshot = db.prepare('SELECT * FROM feed_snapshots WHERE id = ?').get(snapshotId);
  snapshot.posts = db.prepare(
    'SELECT * FROM feed_snapshot_posts WHERE snapshot_id = ? ORDER BY id ASC'
  ).all(snapshotId);
  return res.status(201).json(snapshot);
}

function normalizeTrend(rawTrend) {
  if (!rawTrend || typeof rawTrend !== 'object' || Array.isArray(rawTrend)) {
    return null;
  }
  const observedAt = cleanText(rawTrend.observed_at, 64);
  const trend = {
    title: cleanText(rawTrend.title, 240),
    summary: cleanText(rawTrend.summary, 1500),
    source_name: cleanText(rawTrend.source_name, 200),
    source_url: cleanUrl(rawTrend.source_url),
    observed_at: observedAt ? new Date(observedAt).toISOString() : new Date().toISOString()
  };
  if (!trend.title || trend.summary === null || trend.source_name === null ||
      trend.source_url === null || (observedAt && Number.isNaN(Date.parse(observedAt)))) {
    return null;
  }
  return trend;
}

function importTrends(req, res) {
  const body = req.body || {};
  const rawTrends = Array.isArray(body.trends) ? body.trends : [body];
  if (rawTrends.length === 0 || rawTrends.length > 30) {
    return res.status(400).json({ error: 'Invia da 1 a 30 trend.' });
  }
  const trends = rawTrends.map(normalizeTrend);
  if (trends.some((trend) => trend === null)) {
    return res.status(400).json({
      error: 'Ogni trend richiede title; summary/source_name entro i limiti, source_url http/https, observed_at ISO se presente.'
    });
  }

  db.transaction(() => {
    const upsert = db.prepare(`
      INSERT INTO tech_trends (title, summary, source_name, source_url, observed_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(title, source_url) DO UPDATE SET
        summary = excluded.summary,
        source_name = excluded.source_name,
        observed_at = excluded.observed_at,
        updated_at = datetime('now')
    `);
    for (const trend of trends) {
      upsert.run(trend.title, trend.summary, trend.source_name, trend.source_url, trend.observed_at);
    }
  })();

  return res.status(201).json({ trends: listTrends() });
}

async function refreshTrends(req, res) {
  const { trends, warning } = await fetchPublicTrends();
  if (trends.length) {
    db.transaction(() => {
      const upsert = db.prepare(`
        INSERT INTO tech_trends (title, summary, source_name, source_url, observed_at)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(title, source_url) DO UPDATE SET
          summary = excluded.summary,
          source_name = excluded.source_name,
          observed_at = excluded.observed_at,
          updated_at = datetime('now')
      `);
      for (const trend of trends) {
        upsert.run(trend.title, trend.summary, trend.source_name, trend.source_url, trend.observed_at);
      }
    })();
  }
  return res.json({
    imported: trends.length,
    warning,
    trends: listTrends()
  });
}

function deleteTrend(req, res) {
  const trendId = parseId(req.params.id);
  if (!trendId) {
    return res.status(400).json({ error: 'ID trend non valido.' });
  }
  const result = db.prepare('DELETE FROM tech_trends WHERE id = ?').run(trendId);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Trend non trovato.' });
  }
  return res.status(204).end();
}

function normalizeMood(body) {
  const rawMood = body && typeof body.mood === 'object' && !Array.isArray(body.mood)
    ? body.mood
    : body || {};
  const mood = {
    intention: rawMood.intention,
    energy: rawMood.energy,
    exposure: rawMood.exposure,
    topic: rawMood.topic || 'generale',
    note: cleanText(rawMood.note, 500)
  };
  for (const field of ['intention', 'energy', 'exposure', 'topic']) {
    if (!MOOD_OPTIONS[field].includes(mood[field])) {
      return { error: `Valore non valido per ${field}. Valori ammessi: ${MOOD_OPTIONS[field].join(', ')}.` };
    }
  }
  if (mood.note === null) {
    return { error: 'La nota personale deve restare entro 500 caratteri.' };
  }
  return { mood };
}

async function generateIdeaDrafts(req, res) {
  const normalized = normalizeMood(req.body || {});
  if (normalized.error) {
    return res.status(400).json({ error: normalized.error });
  }

  const signals = trackedPostSignals();
  const context = {
    profile: getProfile(),
    mood: normalized.mood,
    snapshot: getLatestSnapshot(),
    trends: listTrends().slice(0, 10),
    history: listDraftHistory(20).map((draft) => ({
      tone: draft.tone,
      topic: draft.topic,
      title: draft.title,
      status: draft.status,
      feedback: draft.feedback
    })),
    signals: {
      trackedCount: signals.trackedCount,
      bestTopic: signals.bestTopic,
      bestFormat: signals.bestFormat,
      avgEngagementRate: signals.avgEngagementRate,
      likedTones: signals.likedTones,
      dislikedTones: signals.dislikedTones
    }
  };

  const generated = await generateDrafts(context);
  const media = await chooseMediaForDrafts(generated.drafts);
  const generationBatch = randomUUID();

  const replacement = db.transaction(() => {
    // Sostituzione del set visibile, senza accumuli 3/6/9:
    // - bozze correnti mai pubblicate/collegate e senza feedback: eliminate;
    // - pubblicate, collegate a metriche o con feedback: archiviate
    //   (is_current = 0), così storico e segnali non vengono distrutti.
    const archived = db.prepare(`
      UPDATE post_drafts SET is_current = 0, updated_at = datetime('now')
      WHERE is_current = 1
        AND (status = 'pubblicata' OR linked_post_id IS NOT NULL OR feedback IS NOT NULL)
    `).run().changes;
    const deleted = db.prepare(`
      DELETE FROM post_drafts
      WHERE is_current = 1
        AND status != 'pubblicata' AND linked_post_id IS NULL AND feedback IS NULL
    `).run().changes;

    const insert = db.prepare(`
      INSERT INTO post_drafts
        (tone, topic, title, body, rationale, risk, mood_json, generator,
         hashtags_json, media_json, media_variant, generation_batch, is_current)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 1)
    `);
    const draftIds = generated.drafts.map((draft, index) => insert.run(
      draft.tone, draft.topic, draft.title, draft.body, draft.rationale,
      draft.risk, JSON.stringify(normalized.mood), generated.generator,
      JSON.stringify(ensureHashtags(draft.hashtags, { topic: draft.topic, tone: draft.tone })),
      JSON.stringify(media[index] || {}),
      generationBatch
    ).lastInsertRowid);
    return { draftIds, archived, deleted };
  })();

  const drafts = listDrafts();
  return res.status(201).json({
    generator: generated.generator,
    warning: generated.warning,
    generation_batch: generationBatch,
    replaced: {
      deleted_previous: replacement.deleted,
      archived_previous: replacement.archived
    },
    drafts
  });
}

function updateDraft(req, res) {
  const draftId = parseId(req.params.id);
  if (!draftId) {
    return res.status(400).json({ error: 'ID bozza non valido.' });
  }
  const existing = db.prepare('SELECT * FROM post_drafts WHERE id = ?').get(draftId);
  if (!existing) {
    return res.status(404).json({ error: 'Bozza non trovata.' });
  }

  const body = req.body || {};
  const title = body.title === undefined ? existing.title : cleanText(body.title, 300);
  const draftBody = body.body === undefined ? existing.body : cleanText(body.body, 8000);
  const status = body.status === undefined ? existing.status : body.status;
  const feedback = body.feedback === undefined ? existing.feedback : body.feedback;
  const hashtags = body.hashtags === undefined
    ? ensureHashtags(safeParseJson(existing.hashtags_json), { topic: existing.topic, tone: existing.tone })
    : normalizeHashtags(body.hashtags, { min: 3, max: 5 });
  if (!hashtags) {
    return res.status(400).json({ error: 'Servono da 3 a 5 hashtag validi, senza duplicati.' });
  }
  const media = safeParseJson(existing.media_json);
  if (body.media_alt_text !== undefined) {
    const altText = cleanText(body.media_alt_text, 500);
    if (!altText) {
      return res.status(400).json({ error: 'Il testo alternativo media deve contenere da 1 a 500 caratteri.' });
    }
    media.alt_text = altText;
  }
  let linkedPostId = existing.linked_post_id;
  if (body.linked_post_id !== undefined) {
    linkedPostId = body.linked_post_id === null || body.linked_post_id === ''
      ? null
      : parseId(body.linked_post_id);
    if (body.linked_post_id !== null && body.linked_post_id !== '' && !linkedPostId) {
      return res.status(400).json({ error: 'ID post collegato non valido.' });
    }
    if (linkedPostId &&
        !db.prepare('SELECT id FROM posts WHERE id = ?').get(linkedPostId)) {
      return res.status(400).json({ error: 'Il post tracciato da collegare non esiste.' });
    }
  }

  if (!title || !draftBody) {
    return res.status(400).json({ error: 'Titolo e testo della bozza sono obbligatori (titolo max 300, testo max 8000 caratteri).' });
  }
  if (!DRAFT_STATUSES.includes(status)) {
    return res.status(400).json({ error: `Stato non valido. Valori ammessi: ${DRAFT_STATUSES.join(', ')}.` });
  }
  if (feedback !== null && !DRAFT_FEEDBACK.includes(feedback)) {
    return res.status(400).json({ error: 'Feedback non valido: usa liked, disliked oppure null.' });
  }

  db.prepare(`
    UPDATE post_drafts
    SET title = ?, body = ?, status = ?, feedback = ?, linked_post_id = ?,
        hashtags_json = ?, media_json = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(title, draftBody, status, feedback, linkedPostId,
    JSON.stringify(hashtags), JSON.stringify(media), draftId);

  return res.json(presentDraft(db.prepare(`
    SELECT d.*, p.title_or_excerpt AS linked_post_title
    FROM post_drafts d LEFT JOIN posts p ON p.id = d.linked_post_id
    WHERE d.id = ?
  `).get(draftId)));
}

async function refreshDraftMedia(req, res) {
  const draftId = parseId(req.params.id);
  if (!draftId) {
    return res.status(400).json({ error: 'ID bozza non valido.' });
  }
  const existing = db.prepare('SELECT * FROM post_drafts WHERE id = ?').get(draftId);
  if (!existing) {
    return res.status(404).json({ error: 'Bozza non trovata.' });
  }
  const variant = (existing.media_variant || 0) + 1;
  const usedUrls = new Set(listDrafts()
    .filter((draft) => draft.id !== draftId && draft.media && draft.media.url)
    .map((draft) => draft.media.url));
  const media = await chooseMedia(existing, { variant, usedUrls });
  db.prepare(`
    UPDATE post_drafts
    SET media_json = ?, media_variant = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(JSON.stringify(media), variant, draftId);
  return res.json(presentDraft(db.prepare(`
    SELECT d.*, p.title_or_excerpt AS linked_post_title
    FROM post_drafts d LEFT JOIN posts p ON p.id = d.linked_post_id
    WHERE d.id = ?
  `).get(draftId)));
}

function deleteDraft(req, res) {
  const draftId = parseId(req.params.id);
  if (!draftId) {
    return res.status(400).json({ error: 'ID bozza non valido.' });
  }
  const result = db.prepare('DELETE FROM post_drafts WHERE id = ?').run(draftId);
  if (result.changes === 0) {
    return res.status(404).json({ error: 'Bozza non trovata.' });
  }
  return res.status(204).end();
}

module.exports = {
  getIdeas,
  updateProfile,
  importFeedSnapshot,
  importTrends,
  refreshTrends,
  deleteTrend,
  generateIdeaDrafts,
  updateDraft,
  refreshDraftMedia,
  deleteDraft
};
