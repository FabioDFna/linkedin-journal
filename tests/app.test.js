const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const Database = require('better-sqlite3');
const ExcelJS = require('exceljs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const test = require('node:test');

const projectRoot = path.join(__dirname, '..');

test('post, dashboard and daily metric history work end to end', async (t) => {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), 'linkedin-tracker-'));
  const databasePath = path.join(tempDir, 'test.sqlite');
  const legacyDb = new Database(databasePath);
  legacyDb.exec(`
    CREATE TABLE posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title_or_excerpt TEXT NOT NULL,
      linkedin_url TEXT,
      topic TEXT,
      format TEXT,
      published_at TEXT NOT NULL
    );
    CREATE TABLE post_metrics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL,
      recorded_date TEXT NOT NULL,
      impressions INTEGER NOT NULL CHECK (impressions >= 0),
      reactions INTEGER NOT NULL CHECK (reactions >= 0),
      comments INTEGER NOT NULL CHECK (comments >= 0),
      FOREIGN KEY (post_id) REFERENCES posts(id) ON DELETE CASCADE,
      UNIQUE (post_id, recorded_date)
    );
  `);
  const legacyPostId = legacyDb.prepare(`
    INSERT INTO posts (title_or_excerpt, published_at)
    VALUES ('Existing post', '2026-01-01')
  `).run().lastInsertRowid;
  legacyDb.prepare(`
    INSERT INTO post_metrics (post_id, recorded_date, impressions, reactions, comments)
    VALUES (?, '2026-01-02', 45, 4, 2)
  `).run(legacyPostId);
  legacyDb.close();

  const child = spawn(process.execPath, [path.join(projectRoot, 'server.js')], {
    cwd: projectRoot,
    env: {
      ...process.env,
      LINKEDIN_DB_PATH: databasePath,
      PORT: '0'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let output = '';
  let startupError = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (chunk) => {
    output += chunk;
  });
  child.stderr.on('data', (chunk) => {
    startupError += chunk;
  });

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

  const chartResponse = await fetch(`${baseUrl}/vendor/chart.umd.js`);
  assert.equal(chartResponse.status, 200);
  assert.match(await chartResponse.text(), /Chart\.js/);

  const { body: migratedPosts } = await request('/api/posts');
  assert.equal(migratedPosts.length, 1);
  assert.equal(migratedPosts[0].impressions, 45);
  const { body: migratedHistory } = await request(`/api/posts/${legacyPostId}/metrics`);
  assert.equal(migratedHistory[0].reactions, 4);
  assert.equal(migratedHistory[0].engagements, null);
  await request(`/api/posts/${legacyPostId}`, { method: 'DELETE' });

  const { response: createResponse, body: post } = await request('/api/posts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      title_or_excerpt: 'Test post',
      published_at: '2026-01-01',
      topic: 'Testing',
      format: 'Test'
    })
  });
  assert.equal(createResponse.status, 201);

  const metricRequest = (recordedDate, values) => request('/api/metrics', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      post_id: post.id,
      recorded_date: recordedDate,
      ...values
    })
  });

  await metricRequest('2026-01-01', { impressions: 50, reactions: 3, comments: 1 });
  await metricRequest('2026-01-02', { impressions: 100, reactions: 8, comments: 2 });
  const { body: updatedMetric } = await metricRequest(
    '2026-01-02',
    { impressions: 120, reactions: 9, comments: 2 }
  );
  assert.equal(updatedMetric.impressions, 120);

  const { body: history } = await request(`/api/posts/${post.id}/metrics`);
  assert.equal(history.length, 2);
  assert.equal(history[1].impressions, 120);

  const { body: posts } = await request('/api/posts');
  assert.equal(posts[0].delta_impressions, 70);
  assert.equal(posts[0].delta_reactions, 6);
  assert.equal(posts[0].delta_comments, 1);
  assert.equal(posts[0].previous_recorded_date, '2026-01-01');

  const { body: dashboard } = await request('/api/posts/dashboard');
  assert.equal(dashboard.total_posts, 1);
  assert.equal(dashboard.total_impressions, 120);
  assert.ok(Math.abs(dashboard.avg_engagement_rate - ((11 / 120) * 100)) < 0.0001);

  const { response: updateResponse, body: updatedPost } = await request(`/api/posts/${post.id}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      title_or_excerpt: 'Updated test post',
      published_at: '2026-01-01',
      topic: 'Updated topic',
      format: 'Article',
      linkedin_url: null
    })
  });
  assert.equal(updateResponse.status, 200);
  assert.equal(updatedPost.title_or_excerpt, 'Updated test post');

  const { response: deleteResponse } = await request(`/api/posts/${post.id}`, {
    method: 'DELETE'
  });
  assert.equal(deleteResponse.status, 204);

  const { body: emptyDashboard } = await request('/api/posts/dashboard');
  assert.equal(emptyDashboard.total_posts, 0);

  const { response: missingHistoryResponse } = await request(`/api/posts/${post.id}/metrics`);
  assert.equal(missingHistoryResponse.status, 404);

  const { response: invalidResponse } = await request('/api/metrics', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      post_id: post.id,
      recorded_date: '2026-02-30',
      impressions: -1,
      reactions: 0,
      comments: 0
    })
  });
  assert.equal(invalidResponse.status, 400);

  async function createWorkbook(impressions, reactions, engagements) {
    const workbook = new ExcelJS.Workbook();
    const overview = workbook.addWorksheet('SCOPERTA');
    overview.getCell('B1').value = '27/11/2026 - 03/12/2026';
    overview.getCell('A3').value = 'Impressioni';
    overview.getCell('B3').value = 1200;
    overview.getCell('A4').value = 'Utenti raggiunti';
    overview.getCell('B4').value = 750;
    const recent = workbook.addWorksheet('POST PIÙ RECENTI');
    [
      'URL del post',
      'Data di pubblicazione del post',
      'Tipo di post',
      'Impressioni',
      'Reazioni',
      'Commenti',
      'Impressioni nella rete',
      'Impressioni fuori dalla rete',
      'Utenti raggiunti',
      'Follower acquisiti',
      'Visitatori del profilo',
      'Diffusioni post',
      'Salvataggi',
      'Invii',
      'Interazioni con il pulsante personalizzato'
    ].forEach((value, index) => {
      recent.getCell(1, index + 1).value = value;
    });
    [
      'https://www.linkedin.com/feed/update/urn:li:activity:123/',
      '27/11/2026',
      'Immagine',
      impressions,
      reactions,
      2,
      70,
      30,
      65,
      3,
      4,
      5,
      6,
      7,
      8
    ].forEach((value, index) => {
      recent.getCell(2, index + 1).value = value;
    });

    const top = workbook.addWorksheet('POST PRINCIPALI');
    ['URL del post', 'Data di pubblicazione del post', 'Impressioni', 'Interazioni']
      .forEach((value, index) => {
        top.getCell(3, index + 1).value = value;
      });
    [
      'https://www.linkedin.com/feed/update/urn:li:activity:123',
      '27/11/2026',
      impressions,
      engagements
    ].forEach((value, index) => {
      top.getCell(4, index + 1).value = value;
    });
    [
      'https://www.linkedin.com/feed/update/urn:li:activity:456',
      '30/11/2026',
      50,
      7
    ].forEach((value, index) => {
      top.getCell(5, index + 1).value = value;
    });

    const interest = workbook.addWorksheet('INTERESSE');
    ['Data', 'Impressioni', 'Interazioni'].forEach((value, index) => {
      interest.getCell(1, index + 1).value = value;
    });
    [
      ['27/11/2026', 1000, 20],
      ['28/11/2026', 1200, 25]
    ].forEach((values, rowIndex) => {
      values.forEach((value, columnIndex) => {
        interest.getCell(rowIndex + 2, columnIndex + 1).value = value;
      });
    });

    const followers = workbook.addWorksheet('FOLLOWER');
    followers.getCell('A1').value = 'Follower totali (03/12/2026)';
    followers.getCell('B1').value = 100;
    ['Data', 'Nuovi follower'].forEach((value, index) => {
      followers.getCell(3, index + 1).value = value;
    });
    [
      ['27/11/2026', 2],
      ['28/11/2026', 3]
    ].forEach((values, rowIndex) => {
      values.forEach((value, columnIndex) => {
        followers.getCell(rowIndex + 4, columnIndex + 1).value = value;
      });
    });

    const audience = workbook.addWorksheet('DATI DEMOGRAFICI DELL’AUDIENCE');
    ['Principali dati demografici', 'Valore', 'Percentuale'].forEach((value, index) => {
      audience.getCell(1, index + 1).value = value;
    });
    [
      ['Settore', 'Tecnologia', '45%'],
      ['Settore', 'Istruzione', '55%']
    ].forEach((values, rowIndex) => {
      values.forEach((value, columnIndex) => {
        audience.getCell(rowIndex + 2, columnIndex + 1).value = value;
      });
    });
    return workbook.xlsx.writeBuffer();
  }

  const firstWorkbook = await createWorkbook(100, 10, 15);
  const { response: importResponse, body: importResult } = await request('/api/import/linkedin', {
    method: 'POST',
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    },
    body: firstWorkbook
  });
  assert.equal(importResponse.status, 200);
  assert.equal(importResult.snapshot_date, '2026-12-03');
  assert.equal(importResult.created_posts, 2);
  assert.equal(importResult.created_snapshots, 2);

  const secondWorkbook = await createWorkbook(120, 12, 18);
  const { body: reimportResult } = await request('/api/import/linkedin', {
    method: 'POST',
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    },
    body: secondWorkbook
  });
  assert.equal(reimportResult.created_posts, 0);
  assert.equal(reimportResult.updated_snapshots, 2);
  const { body: importedPosts } = await request('/api/posts');
  assert.equal(importedPosts.length, 2);
  const recentPost = importedPosts.find((post) => post.reactions === 12);
  const topOnlyPost = importedPosts.find((post) => post.reactions === null);
  assert.equal(recentPost.impressions, 120);
  assert.equal(recentPost.engagements, 18);
  assert.equal(topOnlyPost.comments, null);
  assert.equal(topOnlyPost.engagements, 7);
  assert.equal(recentPost.network_impressions_pct, 70);
  assert.equal(recentPost.off_network_impressions_pct, 30);
  assert.equal(recentPost.members_reached, 65);
  assert.equal(recentPost.followers_gained, 3);
  assert.equal(recentPost.profile_visitors, 4);
  assert.equal(recentPost.reposts, 5);
  assert.equal(recentPost.saves, 6);
  assert.equal(recentPost.sends, 7);
  assert.equal(recentPost.custom_button_interactions, 8);
  const { body: importedHistory } = await request(`/api/posts/${recentPost.id}/metrics`);
  assert.equal(importedHistory.length, 1);
  assert.equal(importedHistory[0].reactions, 12);

  const { body: analytics } = await request('/api/analytics');
  assert.equal(analytics.account_snapshots.length, 1);
  assert.equal(analytics.account_snapshots[0].total_impressions, 1200);
  assert.equal(analytics.account_snapshots[0].members_reached, 750);
  assert.equal(analytics.account_snapshots[0].total_followers, 100);
  assert.equal(analytics.daily_metrics.length, 2);
  assert.equal(analytics.daily_metrics[0].impressions, 1000);
  assert.equal(analytics.daily_metrics[1].interactions, 25);
  assert.equal(analytics.daily_metrics[1].new_followers, 3);
  assert.equal(analytics.demographics.length, 2);
  assert.equal(analytics.demographics[0].source, 'audience');

  const { response: manualMetricResponse } = await request('/api/metrics', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      post_id: recentPost.id,
      recorded_date: '2026-12-03',
      impressions: 888,
      reactions: 80,
      comments: 4
    })
  });
  assert.equal(manualMetricResponse.status, 200);
  const preservationWorkbook = await createWorkbook(150, 15, 21);
  await request('/api/import/linkedin?preserve_existing_metrics=true', {
    method: 'POST',
    headers: {
      'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    },
    body: preservationWorkbook
  });
  const { body: preservedHistory } = await request(`/api/posts/${recentPost.id}/metrics`);
  assert.equal(preservedHistory[0].impressions, 888);
  assert.equal(preservedHistory[0].reactions, 80);
  assert.equal(preservedHistory[0].comments, 4);

  const { response: clearDataResponse } = await request('/api/data', { method: 'DELETE' });
  assert.equal(clearDataResponse.status, 204);

  const { body: clearedPosts } = await request('/api/posts');
  assert.deepEqual(clearedPosts, []);
  const { body: clearedDashboard } = await request('/api/posts/dashboard');
  assert.equal(clearedDashboard.total_posts, 0);
  assert.equal(clearedDashboard.total_impressions, 0);
  const { body: clearedAnalytics } = await request('/api/analytics');
  assert.deepEqual(clearedAnalytics.account_snapshots, []);
  assert.deepEqual(clearedAnalytics.daily_metrics, []);
  assert.deepEqual(clearedAnalytics.demographics, []);
});
