const assert = require('node:assert/strict');
const test = require('node:test');

const { normalizeHashtags, hashtagsForDraft } = require('../services/hashtags');
const {
  localCardMedia,
  fetchOpenverseMedia,
  chooseMedia
} = require('../services/mediaProvider');
const {
  dedupeAndRankTrends,
  fetchPublicTrends
} = require('../services/trendProvider');

function jsonResponse(payload) {
  return {
    ok: true,
    status: 200,
    async json() { return payload; }
  };
}

test('hashtag normalizzati, camelCase e senza duplicati', () => {
  assert.deepEqual(
    normalizeHashtags(['#PHP', 'node js', '#PHP', 'cyber-security', 'SQL']),
    ['#PHP', '#NodeJs', '#CyberSecurity', '#SQL']
  );
  const generated = hashtagsForDraft({ topic: 'ai-coding', tone: 'ironica' });
  assert.ok(generated.length >= 3 && generated.length <= 5);
  assert.ok(generated.includes('#AgenticCoding'));
});

test('media Openverse senza chiave e fallback card locale', async () => {
  const draft = {
    title: 'Test che smaschera un agente',
    topic: 'ai-coding',
    tone: 'provocatoria'
  };
  const calls = [];
  const media = await fetchOpenverseMedia(draft, 0, new Set(), async (url) => {
    calls.push(String(url));
    return jsonResponse({
      results: [{
        title: 'Coding test',
        url: 'https://images.example.test/coding.jpg',
        thumbnail: 'https://images.example.test/coding-thumb.jpg',
        foreign_landing_url: 'https://example.test/coding',
        creator: 'Autore Test',
        license: 'by',
        license_version: '4.0',
        license_url: 'https://creativecommons.org/licenses/by/4.0/',
        attribution: 'Coding test di Autore Test, CC BY 4.0',
        source: 'flickr'
      }]
    });
  });
  assert.match(calls[0], /api\.openverse\.org/);
  assert.match(calls[0], /license=cc0%2Cpdm%2Cby%2Cby-sa/);
  assert.equal(media.type, 'image');
  assert.equal(media.license, 'BY 4.0');
  assert.match(media.attribution, /Autore Test/);

  const previousProvider = process.env.LINKEDIN_JOURNAL_MEDIA_PROVIDER;
  process.env.LINKEDIN_JOURNAL_MEDIA_PROVIDER = 'openverse';
  try {
    const fallback = await chooseMedia(draft, {
      fetchImpl: async () => { throw new Error('offline di test'); }
    });
    assert.equal(fallback.type, 'card');
    assert.ok(fallback.url.startsWith('data:image/svg+xml'));
    assert.ok(fallback.alt_text.includes(draft.title));
  } finally {
    if (previousProvider === undefined) {
      delete process.env.LINKEDIN_JOURNAL_MEDIA_PROVIDER;
    } else {
      process.env.LINKEDIN_JOURNAL_MEDIA_PROVIDER = previousProvider;
    }
  }

  assert.notEqual(localCardMedia(draft, 0).url, localCardMedia(draft, 1).url);
});

test('trend pubblici HN/DEV con fetch simulata, deduplica e ranking', async () => {
  const previousProvider = process.env.LINKEDIN_JOURNAL_TRENDS_PROVIDER;
  process.env.LINKEDIN_JOURNAL_TRENDS_PROVIDER = 'auto';
  try {
    const result = await fetchPublicTrends({
      now: Date.parse('2026-01-15T12:00:00Z'),
      fetchImpl: async (url) => {
        const text = String(url);
        if (text.includes('hn.algolia.com')) {
          return jsonResponse({
            hits: [{
              title: 'PHP 9 performance notes',
              url: 'https://example.test/php-trend',
              points: 80,
              num_comments: 20,
              created_at: '2026-01-14T12:00:00Z',
              objectID: '123'
            }, {
              title: 'Irrelevant cooking story',
              url: 'https://example.test/cooking',
              points: 100,
              num_comments: 50,
              created_at: '2026-01-14T12:00:00Z',
              objectID: '124'
            }]
          });
        }
        if (text.includes('dev.to')) {
          return jsonResponse([{
            title: 'PHP 9 performance notes',
            description: 'Duplicato da deduplicare.',
            url: 'https://example.test/php-trend',
            public_reactions_count: 10,
            comments_count: 2,
            published_at: '2026-01-14T12:00:00Z',
            tag_list: ['php']
          }, {
            title: 'Testing AI coding agents',
            description: 'Guardrail e test.',
            url: 'https://dev.to/example/testing-ai-agents',
            public_reactions_count: 40,
            comments_count: 8,
            published_at: '2026-01-15T10:00:00Z',
            tag_list: ['ai']
          }]);
        }
        throw new Error(`URL inatteso nei test: ${text}`);
      }
    });
    assert.equal(result.warning, null);
    assert.equal(result.trends.length, 2);
    assert.ok(result.trends.every((trend) => trend.source_name && trend.source_url && trend.observed_at));
    assert.ok(!result.trends.some((trend) => /cooking/i.test(trend.title)));
  } finally {
    if (previousProvider === undefined) {
      delete process.env.LINKEDIN_JOURNAL_TRENDS_PROVIDER;
    } else {
      process.env.LINKEDIN_JOURNAL_TRENDS_PROVIDER = previousProvider;
    }
  }

  const deduped = dedupeAndRankTrends([
    {
      title: 'Stesso trend', summary: '', source_name: 'A',
      source_url: 'https://example.test/a', observed_at: '2026-01-15T00:00:00Z', engagement: 1
    },
    {
      title: 'Stesso trend', summary: '', source_name: 'B',
      source_url: 'https://example.test/a/', observed_at: '2026-01-15T00:00:00Z', engagement: 10
    }
  ], 12, Date.parse('2026-01-15T12:00:00Z'));
  assert.equal(deduped.length, 1);
});
