const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const test = require('node:test');

const projectRoot = path.join(__dirname, '..');

async function startTestServer(t) {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), 'linkedin-journal-ideas-'));
  const databasePath = path.join(tempDir, 'test.sqlite');
  const child = spawn(process.execPath, [path.join(projectRoot, 'server.js')], {
    cwd: projectRoot,
    env: {
      ...process.env,
      LINKEDIN_DB_PATH: databasePath,
      PORT: '0',
      LINKEDIN_JOURNAL_AI_API_KEY: '',
      LINKEDIN_JOURNAL_AI_MODEL: '',
      LINKEDIN_JOURNAL_MEDIA_PROVIDER: 'local',
      LINKEDIN_JOURNAL_TRENDS_PROVIDER: 'off'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let output = '';
  let startupError = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk) => { output += chunk; });
  child.stderr.on('data', (chunk) => { startupError += chunk; });

  t.after(async () => {
    if (child.exitCode === null) {
      child.kill();
      await once(child, 'exit');
    }
    rmSync(tempDir, { recursive: true, force: true });
  });

  const baseUrl = await new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error(`Server startup timed out. ${startupError}`)),
      5000
    );
    const checkOutput = () => {
      const match = output.match(/Server avviato su (http:\/\/127\.0\.0\.1:\d+)/);
      if (match) {
        clearTimeout(timeout);
        resolve(match[1]);
      }
    };
    child.stdout.on('data', checkOutput);
    child.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
    child.once('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error(`Server exited with code ${code}. ${startupError}`));
    });
    checkOutput();
  });

  async function request(url, options) {
    const response = await fetch(`${baseUrl}${url}`, options);
    const body = response.status === 204 ? null : await response.json();
    return { response, body };
  }

  function jsonRequest(url, method, payload) {
    return request(url, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    });
  }

  return { baseUrl, request, jsonRequest };
}

test('idee post: profilo, snapshot, trend, bozze e collegamento alle metriche', async (t) => {
  const { baseUrl, request, jsonRequest } = await startTestServer(t);

  const homeResponse = await fetch(`${baseUrl}/`);
  assert.equal(homeResponse.status, 200);
  const homeHtml = await homeResponse.text();
  assert.match(homeHtml, /Nuovi post/);
  assert.match(homeHtml, /role="tablist"/);
  assert.match(homeHtml, /id="tab-statistiche"[^>]*aria-selected="true"/);
  assert.match(homeHtml, /id="panel-nuovi-post"[^>]*hidden/);
  assert.match(homeHtml, /Aggiorna trend/);

  const { body: initial } = await request('/api/ideas');
  assert.equal(initial.profile.display_name, 'Fabio Di Fusco');
  assert.match(initial.profile.skills, /PHP/);
  assert.match(initial.profile.skills, /cyber security/i);
  assert.equal(initial.latest_snapshot, null);
  assert.deepEqual(initial.trends, []);
  assert.deepEqual(initial.drafts, []);
  assert.equal(initial.ai_provider_configured, false);

  const { response: profileResponse, body: profile } = await jsonRequest(
    '/api/ideas/profile',
    'PUT',
    {
      display_name: 'Fabio Di Fusco',
      role: 'Full-Stack Web Developer',
      skills: 'PHP, JavaScript/Node.js, Python, SQL, agentic coding, cyber security',
      voice: 'Diretto, concreto, originale.',
      avoid: 'Cliché copia-incolla.'
    }
  );
  assert.equal(profileResponse.status, 200);
  assert.equal(profile.voice, 'Diretto, concreto, originale.');

  const { response: invalidSnapshotResponse } = await jsonRequest(
    '/api/ideas/feed-snapshot',
    'POST',
    { checked_at: 'non-una-data', summary: '', posts: [] }
  );
  assert.equal(invalidSnapshotResponse.status, 400);

  const { response: snapshotResponse, body: snapshot } = await jsonRequest(
    '/api/ideas/feed-snapshot',
    'POST',
    {
      checked_at: '2026-01-10T10:00:00+01:00',
      summary: 'Snapshot di test: AI e traguardi di carriera dominano il feed.',
      source: 'Controllo browser in sola lettura (test)',
      posts: [
        {
          author: 'Autore Test',
          theme: 'AI',
          hook: 'Nuovo modello',
          style: 'Educativo',
          excerpt: 'Post di esempio usato solo nei test automatici.'
        },
        {
          author: 'Altro Autore Test',
          theme: 'Carriera',
          hook: 'Nuovo ruolo',
          style: 'Celebrativo',
          excerpt: 'Secondo post di esempio per i test.'
        }
      ]
    }
  );
  assert.equal(snapshotResponse.status, 201);
  assert.equal(snapshot.posts.length, 2);
  assert.equal(snapshot.checked_at, '2026-01-10T09:00:00.000Z');

  const { response: trendResponse, body: trendResult } = await jsonRequest(
    '/api/ideas/trends',
    'POST',
    {
      trends: [{
        title: 'Trend di test sugli agenti AI',
        summary: 'Trend fittizio dichiarato, usato solo per verificare API e UI.',
        source_name: 'Fonte di test',
        source_url: 'https://example.com/trend-di-test',
        observed_at: '2026-01-10T10:00:00+01:00'
      }]
    }
  );
  assert.equal(trendResponse.status, 201);
  assert.equal(trendResult.trends.length, 1);
  const trendId = trendResult.trends[0].id;

  const { response: invalidMoodResponse } = await jsonRequest(
    '/api/ideas/generate',
    'POST',
    { mood: { intention: 'urlare', energy: 'carico', exposure: 'diretto', topic: 'ai-coding' } }
  );
  assert.equal(invalidMoodResponse.status, 400);

  const { response: generateResponse, body: generated } = await jsonRequest(
    '/api/ideas/generate',
    'POST',
    {
      mood: {
        intention: 'provocare',
        energy: 'riflessivo',
        exposure: 'diretto',
        topic: 'ai-coding',
        note: 'un test ha smascherato una soluzione generata'
      }
    }
  );
  assert.equal(generateResponse.status, 201);
  assert.equal(generated.generator, 'locale');
  assert.equal(generated.warning, null);
  assert.deepEqual(
    generated.drafts.map((draft) => draft.tone),
    ['provocatoria', 'ironica', 'educativa']
  );
  assert.ok(generated.drafts.every((draft) => draft.title && draft.body && draft.rationale));
  assert.ok(generated.drafts.every((draft) =>
    draft.hashtags.length >= 3 && draft.hashtags.length <= 5 &&
    new Set(draft.hashtags.map((tag) => tag.toLowerCase())).size === draft.hashtags.length &&
    draft.hashtags.every((tag) => /^#[A-Za-z][A-Za-z0-9]+$/.test(tag)) &&
    draft.copy_text.endsWith(draft.hashtags.join(' ')) &&
    draft.media && draft.media.type === 'card' &&
    draft.media.url.startsWith('data:image/svg+xml') &&
    draft.media.alt_text && draft.media.license
  ));
  assert.deepEqual(generated.replaced, { deleted_previous: 0, archived_previous: 0 });
  assert.match(generated.drafts[0].rationale, /Snapshot feed/);
  assert.match(generated.drafts[2].body, /Trend di test/);

  // Un post tracciato con metriche: la bozza pubblicata si collega e chiude il cerchio.
  const { body: trackedPost } = await jsonRequest('/api/posts', 'POST', {
    title_or_excerpt: 'Post pubblicato di test',
    published_at: '2026-01-11',
    topic: 'AI',
    format: 'Testo'
  });
  await jsonRequest('/api/metrics', 'POST', {
    post_id: trackedPost.id,
    recorded_date: '2026-01-12',
    impressions: 200,
    reactions: 10,
    comments: 4,
    engagements: 18
  });

  const draft = generated.drafts[0];
  const { response: updateResponse, body: updatedDraft } = await jsonRequest(
    `/api/ideas/drafts/${draft.id}`,
    'PUT',
    {
      title: 'Titolo rifinito da Fabio',
      body: 'Testo rifinito personalmente.',
      status: 'pubblicata',
      feedback: 'liked',
      linked_post_id: trackedPost.id
    }
  );
  assert.equal(updateResponse.status, 200);
  assert.equal(updatedDraft.status, 'pubblicata');
  assert.equal(updatedDraft.feedback, 'liked');
  assert.equal(updatedDraft.linked_post_id, trackedPost.id);
  assert.equal(updatedDraft.linked_post_title, 'Post pubblicato di test');

  const { response: hashtagResponse, body: hashtagDraft } = await jsonRequest(
    `/api/ideas/drafts/${draft.id}`,
    'PUT',
    { hashtags: ['#PHP', 'node js', '#PHP', 'cyber-security'] }
  );
  assert.equal(hashtagResponse.status, 200);
  assert.deepEqual(hashtagDraft.hashtags, ['#PHP', '#NodeJs', '#CyberSecurity']);
  assert.ok(hashtagDraft.copy_text.endsWith('#PHP #NodeJs #CyberSecurity'));

  const { response: invalidHashtagResponse } = await jsonRequest(
    `/api/ideas/drafts/${draft.id}`,
    'PUT',
    { hashtags: ['#SoloUno'] }
  );
  assert.equal(invalidHashtagResponse.status, 400);

  const { response: mediaRefreshResponse, body: refreshedMediaDraft } = await request(
    `/api/ideas/drafts/${draft.id}/media/refresh`,
    { method: 'POST' }
  );
  assert.equal(mediaRefreshResponse.status, 200);
  assert.equal(refreshedMediaDraft.media_variant, 1);
  assert.equal(refreshedMediaDraft.media.type, 'card');
  assert.notEqual(refreshedMediaDraft.media.url, draft.media.url);

  // Seconda generazione: sostituisce il set visibile, niente accumulo 3+3.
  // La bozza pubblicata/collegata/con feedback viene archiviata, le altre due eliminate.
  const { response: secondGenerateResponse, body: secondGenerated } = await jsonRequest(
    '/api/ideas/generate',
    'POST',
    { mood: { intention: 'insegnare', energy: 'carico', exposure: 'diretto', topic: 'php' } }
  );
  assert.equal(secondGenerateResponse.status, 201);
  assert.equal(secondGenerated.drafts.length, 3);
  assert.deepEqual(secondGenerated.replaced, { deleted_previous: 2, archived_previous: 1 });
  assert.ok(secondGenerated.drafts.every((item) => item.is_current === 1));
  assert.ok(!secondGenerated.drafts.some((item) => item.id === draft.id));

  const { response: invalidLinkResponse } = await jsonRequest(
    `/api/ideas/drafts/${draft.id}`,
    'PUT',
    { linked_post_id: 999999 }
  );
  assert.equal(invalidLinkResponse.status, 400);

  const { body: ideasAfter } = await request('/api/ideas');
  assert.equal(ideasAfter.latest_snapshot.posts.length, 2);
  assert.equal(ideasAfter.trends.length, 1);
  assert.equal(ideasAfter.drafts.length, 3);
  assert.equal(ideasAfter.archived_drafts_count, 1);
  assert.equal(ideasAfter.signals.tracked_count, 1);
  assert.equal(ideasAfter.signals.best_topic, 'AI');
  assert.deepEqual(ideasAfter.signals.liked_tones, ['provocatoria']);
  assert.equal(ideasAfter.tracked_posts[0].impressions, 200);

  const { response: deleteDraftResponse } = await request(
    `/api/ideas/drafts/${secondGenerated.drafts[1].id}`,
    { method: 'DELETE' }
  );
  assert.equal(deleteDraftResponse.status, 204);

  const { response: refreshTrendsResponse, body: refreshedTrends } = await request(
    '/api/ideas/trends/refresh',
    { method: 'POST' }
  );
  assert.equal(refreshTrendsResponse.status, 200);
  assert.equal(refreshedTrends.imported, 0);
  assert.match(refreshedTrends.warning, /disabilitato/);
  assert.equal(refreshedTrends.trends.length, 1);

  const { response: deleteTrendResponse } = await request(
    `/api/ideas/trends/${trendId}`,
    { method: 'DELETE' }
  );
  assert.equal(deleteTrendResponse.status, 204);

  const { response: clearResponse } = await request('/api/data', { method: 'DELETE' });
  assert.equal(clearResponse.status, 204);
  const { body: cleared } = await request('/api/ideas');
  assert.equal(cleared.latest_snapshot, null);
  assert.deepEqual(cleared.trends, []);
  assert.deepEqual(cleared.drafts, []);
  assert.deepEqual(cleared.tracked_posts, []);
  // Il profilo/voce è una preferenza e sopravvive alla cancellazione dati.
  assert.equal(cleared.profile.voice, 'Diretto, concreto, originale.');
});
