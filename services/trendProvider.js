// Trend tech da fonti pubbliche senza chiave:
// - Hacker News via Algolia API
// - DEV Community via DEV.to API
//
// Vengono inviate solo parole chiave generiche rilevanti per Fabio
// (PHP, JavaScript/Node, Python, SQL, AI coding, cyber security).
// Nessun dato personale, snapshot o bozza lascia il PC per i trend.
// LINKEDIN_JOURNAL_TRENDS_PROVIDER=off disabilita le chiamate esterne.

const TREND_QUERIES = [
  { label: 'PHP', hn: 'PHP', devTag: 'php', keywords: ['php', 'laravel', 'symfony', 'wordpress'] },
  { label: 'JavaScript/Node', hn: 'Node.js JavaScript', devTag: 'javascript', keywords: ['javascript', 'node', 'typescript', 'deno', 'bun'] },
  { label: 'Python', hn: 'Python', devTag: 'python', keywords: ['python', 'django', 'fastapi'] },
  { label: 'SQL/database', hn: 'SQL database', devTag: 'sql', keywords: ['sql', 'postgres', 'mysql', 'sqlite', 'database'] },
  { label: 'AI coding', hn: 'AI coding agent', devTag: 'ai', keywords: ['ai', 'llm', 'agent', 'coding', 'claude', 'openai', 'copilot'] },
  { label: 'Cyber security', hn: 'cybersecurity vulnerability', devTag: 'security', keywords: ['security', 'vulnerab', 'cyber', 'xss', 'injection', 'authentication'] }
];

async function fetchJson(url, { fetchImpl = fetch, timeoutMs = 6000 } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      headers: {
        accept: 'application/json',
        'user-agent': 'LinkedInJournal/1.0 (local personal app)'
      },
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function cleanSummary(value, max = 500) {
  return String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function isRelevant(title, summary, keywords) {
  const haystack = `${title} ${summary}`.toLowerCase();
  return keywords.some((keyword) => {
    if (keyword.length <= 3) {
      return new RegExp(`(^|[^a-z0-9])${keyword}([^a-z0-9]|$)`).test(haystack);
    }
    return haystack.includes(keyword);
  });
}

function scoreTrend(trend, now = Date.now()) {
  const ageDays = Math.max(0, (now - Date.parse(trend.observed_at)) / 86400000);
  const recency = Math.max(0, 14 - ageDays);
  return recency * 2 + Math.log1p(trend.engagement || 0) * 4;
}

async function fetchHackerNewsTrends({ fetchImpl = fetch, now = Date.now() } = {}) {
  const since = Math.floor((now - 14 * 86400000) / 1000);
  const batches = await Promise.allSettled(TREND_QUERIES.map(async (query) => {
    const params = new URLSearchParams({
      query: query.hn,
      tags: 'story',
      hitsPerPage: '8',
      numericFilters: `created_at_i>${since}`
    });
    const payload = await fetchJson(`https://hn.algolia.com/api/v1/search?${params}`, { fetchImpl });
    return (payload.hits || [])
      .filter((hit) => hit.title && (hit.url || hit.objectID))
      .map((hit) => ({
        title: cleanSummary(hit.title, 240),
        summary: cleanSummary(
          `${query.label} · Hacker News: ${hit.points || 0} punti, ${hit.num_comments || 0} commenti.`
        ),
        source_name: 'Hacker News',
        source_url: hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`,
        observed_at: hit.created_at || new Date(now).toISOString(),
        engagement: (hit.points || 0) + (hit.num_comments || 0),
        _keywords: query.keywords
      }))
      .filter((trend) => trend.engagement >= 8 && isRelevant(trend.title, '', trend._keywords));
  }));
  return batches.flatMap((batch) => batch.status === 'fulfilled' ? batch.value : []);
}

async function fetchDevTrends({ fetchImpl = fetch } = {}) {
  const batches = await Promise.allSettled(TREND_QUERIES.map(async (query) => {
    const params = new URLSearchParams({ tag: query.devTag, per_page: '6', top: '7' });
    const payload = await fetchJson(`https://dev.to/api/articles?${params}`, { fetchImpl });
    const articles = Array.isArray(payload) ? payload : [];
    return articles
      .filter((article) => article.title && article.url)
      .map((article) => ({
        title: cleanSummary(article.title, 240),
        summary: cleanSummary(
          `${query.label} · DEV Community: ${article.description || ''} ` +
          `(${article.public_reactions_count || 0} reazioni, ${article.comments_count || 0} commenti).`
        ),
        source_name: 'DEV Community',
        source_url: article.url,
        observed_at: article.published_at || article.created_at || new Date().toISOString(),
        engagement: (article.public_reactions_count || 0) + (article.comments_count || 0),
        _keywords: query.keywords,
        _tags: article.tag_list || []
      }))
      .filter((trend) =>
        trend.engagement >= 8 &&
        isRelevant(trend.title, '', trend._keywords) &&
        !/badge|zombie|stratagem|apocalypse/i.test(trend.title)
      );
  }));
  return batches.flatMap((batch) => batch.status === 'fulfilled' ? batch.value : []);
}

function dedupeAndRankTrends(trends, limit = 12, now = Date.now()) {
  const byKey = new Map();
  for (const trend of trends) {
    if (!trend.title || !trend.source_url) continue;
    const key = trend.source_url.replace(/\/$/, '').toLowerCase() ||
      trend.title.toLowerCase();
    const existing = byKey.get(key);
    if (!existing || scoreTrend(trend, now) > scoreTrend(existing, now)) {
      byKey.set(key, trend);
    }
  }
  return [...byKey.values()]
    .sort((a, b) => scoreTrend(b, now) - scoreTrend(a, now))
    .slice(0, limit)
    .map(({ engagement, _keywords, _tags, ...trend }) => trend);
}

async function fetchPublicTrends({ fetchImpl = fetch, now = Date.now() } = {}) {
  if (String(process.env.LINKEDIN_JOURNAL_TRENDS_PROVIDER || 'auto').toLowerCase() === 'off') {
    return { trends: [], warning: 'Aggiornamento trend esterni disabilitato (LINKEDIN_JOURNAL_TRENDS_PROVIDER=off).' };
  }
  const [hn, dev] = await Promise.allSettled([
    fetchHackerNewsTrends({ fetchImpl, now }),
    fetchDevTrends({ fetchImpl })
  ]);
  // Bilancia le fonti: massimo 6 HN + 6 DEV prima del ranking finale.
  const trends = dedupeAndRankTrends([
    ...dedupeAndRankTrends(hn.status === 'fulfilled' ? hn.value : [], 6, now),
    ...dedupeAndRankTrends(dev.status === 'fulfilled' ? dev.value : [], 6, now)
  ], 12, now);
  const failures = [hn, dev].filter((result) => result.status === 'rejected').length;
  return {
    trends,
    warning: trends.length
      ? (failures ? 'Una fonte trend non ha risposto: mostrati i trend salvati dall’altra fonte.' : null)
      : 'Nessun trend recuperato dalle fonti pubbliche: restano quelli già salvati.'
  };
}

module.exports = {
  TREND_QUERIES,
  fetchHackerNewsTrends,
  fetchDevTrends,
  dedupeAndRankTrends,
  fetchPublicTrends
};
