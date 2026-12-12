const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { mkdtempSync, rmSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const test = require('node:test');

const { scoreListing, dedupeKey } = require('../services/jobMatching');
const { fetchPublicJobs } = require('../services/jobProvider');
const { parseJobText } = require('../services/jobParser');
const { localCvVariant } = require('../services/cvGenerator');
const { generateCvPdf } = require('../services/cvPdf');

const projectRoot = path.join(__dirname, '..');

async function startTestServer(t) {
  const tempDir = mkdtempSync(path.join(os.tmpdir(), 'linkedin-journal-jobs-'));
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
      LINKEDIN_JOURNAL_TRENDS_PROVIDER: 'off',
      LINKEDIN_JOURNAL_JOBS_PROVIDER: 'off'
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
    const timeout = setTimeout(() => reject(new Error(`Server startup timed out. ${startupError}`)), 5000);
    const check = () => {
      const match = output.match(/Server avviato su (http:\/\/127\.0\.0\.1:\d+)/);
      if (match) {
        clearTimeout(timeout);
        resolve(match[1]);
      }
    };
    child.stdout.on('data', check);
    child.once('error', reject);
    child.once('exit', (code) => reject(new Error(`Server exited ${code}. ${startupError}`)));
    check();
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

function jsonResponse(payload) {
  return { ok: true, status: 200, async json() { return payload; } };
}

test('matching trasparente, dedupe e parsing annuncio incollato', () => {
  const listing = {
    title: 'Full-Stack PHP Developer',
    company_name: 'Esempio SRL',
    location: 'Napoli',
    work_mode: 'ibrido',
    contract_type: 'Tempo indeterminato',
    seniority: 'mid',
    salary_min: 32000,
    salary_max: 42000,
    source_url: 'https://example.test/jobs/1',
    description: 'Sviluppo applicazioni PHP, JavaScript, Node.js e SQL. Richiesti testing, React e inglese.',
    requirements: 'PHP, Node.js, SQL, React'
  };
  const match = scoreListing(listing, ['PHP', 'JavaScript', 'Node.js', 'Python', 'SQL', 'Testing']);
  assert.ok(match.score > 65);
  assert.equal(match.breakdown.reduce((sum, item) => sum + item.score, 0), match.score);
  assert.deepEqual(match.covered_skills.sort(), ['JavaScript', 'Node.js', 'PHP', 'SQL', 'Testing']);
  assert.deepEqual(match.missing_skills, ['React']);
  assert.equal(dedupeKey(listing), 'url:https://example.test/jobs/1');
  assert.equal(
    dedupeKey({ title: 'Developer', company_name: 'ACME', location: 'Napoli' }),
    dedupeKey({ title: ' developer ', company_name: 'acme', location: 'napoli' })
  );

  const parsed = parseJobText([
    'Senior Full-Stack Developer',
    'Azienda: Esempio Tech',
    'Sede: Milano, ibrido',
    'Contratto: tempo indeterminato',
    'RAL: 38.000 - 48.000 EUR',
    'Requisiti:',
    'PHP, Node.js, SQL, Docker'
  ].join('\n'), 'https://example.test/job');
  assert.equal(parsed.title, 'Senior Full-Stack Developer');
  assert.equal(parsed.company_name, 'Esempio Tech');
  assert.equal(parsed.work_mode, 'ibrido');
  assert.equal(parsed.salary_min, 38000);
  assert.equal(parsed.salary_max, 48000);
  assert.ok(parsed.detected_skills.includes('Docker'));
});

test('provider annunci Arbeitnow/Himalayas simulati, dedupe e offline', async () => {
  const previous = process.env.LINKEDIN_JOURNAL_JOBS_PROVIDER;
  process.env.LINKEDIN_JOURNAL_JOBS_PROVIDER = 'auto';
  try {
    const result = await fetchPublicJobs('PHP developer', {
      fetchImpl: async (url) => {
        const text = String(url);
        if (text.includes('arbeitnow.com')) {
          return jsonResponse({
            data: [{
              slug: 'php-dev',
              company_name: 'Euro Tech',
              title: 'PHP Developer',
              description: '<p>PHP e SQL in Europa.</p>',
              remote: true,
              url: 'https://www.arbeitnow.com/jobs/php-dev',
              tags: ['PHP', 'mid'],
              job_types: ['full-time'],
              location: 'Europe',
              created_at: 1767225600
            }, {
              slug: 'chef',
              company_name: 'Food',
              title: 'Chef',
              description: 'Cucina',
              remote: false,
              url: 'https://www.arbeitnow.com/jobs/chef',
              tags: [],
              job_types: [],
              location: 'Berlin',
              created_at: 1767225600
            }]
          });
        }
        if (text.includes('himalayas.app')) {
          return jsonResponse({
            jobs: [{
              title: 'Node.js Developer',
              companyName: 'Remote Co',
              employmentType: 'Full Time',
              locationRestrictions: ['Italy'],
              categories: ['Node.js'],
              minSalary: 4000,
              maxSalary: 5500,
              salaryPeriod: 'monthly',
              currency: 'EUR',
              description: '<p>Node.js, PHP, JavaScript e SQL.</p>',
              pubDate: 1767225600,
              expiryDate: 1770000000,
              applicationLink: 'https://himalayas.app/companies/remote-co/jobs/node',
              guid: 'https://himalayas.app/companies/remote-co/jobs/node'
            }]
          });
        }
        throw new Error(`URL inatteso: ${text}`);
      }
    });
    assert.equal(result.jobs.length, 2);
    assert.equal(result.sources.length, 2);
    assert.ok(result.jobs.every((job) => job.source && job.source_url && job.published_at));
    assert.equal(result.jobs.find((job) => job.source === 'Himalayas').salary_min, 48000);

    const offline = await fetchPublicJobs('PHP', {
      fetchImpl: async () => { throw new Error('offline di test'); }
    });
    assert.equal(offline.jobs.length, 0);
    assert.match(offline.warning, /Nessun annuncio recuperato/);
  } finally {
    if (previous === undefined) delete process.env.LINKEDIN_JOURNAL_JOBS_PROVIDER;
    else process.env.LINKEDIN_JOURNAL_JOBS_PROVIDER = previous;
  }
});

test('CV locale non inventa competenze e PDF reale con accenti', async () => {
  const master = {
    full_name: 'Fabio Di Fusco',
    headline: 'Full-Stack Web Developer',
    email: '',
    phone: '',
    location: '',
    linkedin_url: '',
    github_url: '',
    website: '',
    summary: 'Developer con esperienza in città e progetti web: qualità, responsabilità e testing.',
    skills: ['PHP', 'JavaScript', 'Node.js', 'SQL'],
    experiences: [{
      title: 'Full-Stack Developer',
      company: 'Ideainnova srl',
      location: 'Napoli',
      period: '2022–2026',
      bullets: ['Sviluppo PHP e Node.js con database SQL.']
    }],
    education: [{ title: 'Diploma tecnico', institution: 'I.I.S.S. Nitti', period: '' }],
    languages: [{ language: 'Italiano', level: 'Madrelingua' }]
  };
  const variant = localCvVariant(master, {
    title: 'PHP Developer',
    company_name: 'Esempio',
    description: 'PHP, SQL e React richiesti.',
    requirements: 'PHP, React'
  });
  assert.deepEqual(variant.covered_keywords.sort(), ['PHP', 'SQL']);
  assert.deepEqual(variant.missing_keywords, ['React']);
  assert.ok(!variant.skills.includes('React'));
  assert.match(variant.cover_letter, /non risultano tra le competenze già consolidate/);
  const pdf = await generateCvPdf(master, variant);
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
  assert.ok(pdf.length > 2500);
});

test('tab Lavoro end-to-end: CRUD, pipeline, statistiche, CV, offerte, learning', async (t) => {
  const { baseUrl, request, jsonRequest } = await startTestServer(t);

  const home = await (await fetch(`${baseUrl}/`)).text();
  assert.match(home, /id="tab-lavoro"/);
  assert.match(home, /id="panel-lavoro"[^>]*hidden/);
  assert.match(home, /Arbeitnow/);
  assert.match(home, /Himalayas/);

  const { body: initial } = await request('/api/jobs');
  assert.equal(initial.listings.length, 0);
  assert.equal(initial.cv_master.full_name, 'Fabio Di Fusco');
  assert.equal(initial.cv_master.email, '');
  assert.equal(initial.cv_master.phone, '');
  assert.equal(initial.settings.weekly_goal, 10);
  assert.equal(initial.stats.funnel.applied, 0);

  const listingPayload = {
    title: 'Full-Stack PHP / Node.js Developer',
    company_name: 'Esempio Tech',
    location: 'Napoli',
    work_mode: 'ibrido',
    contract_type: 'Tempo indeterminato',
    seniority: 'mid',
    salary_min: 34000,
    salary_max: 45000,
    salary_currency: 'EUR',
    source: 'Manuale',
    source_url: 'https://example.test/jobs/full-stack',
    description: 'Applicazioni web PHP, JavaScript, Node.js e SQL. Testing, code review e inglese B2. React è un plus.',
    requirements: 'PHP, JavaScript, Node.js, SQL, Testing, React',
    published_at: new Date().toISOString(),
    status: 'da_candidare'
  };
  const { response: createResponse, body: created } = await jsonRequest(
    '/api/jobs/listings', 'POST', listingPayload
  );
  assert.equal(createResponse.status, 201);
  assert.equal(created.duplicate, false);
  assert.ok(created.listing.match.score > 60);
  assert.ok(created.listing.match.missing_skills.includes('React'));
  const listingId = created.listing.id;
  const companyId = created.listing.company_id;
  assert.ok(companyId);

  const { body: duplicate } = await jsonRequest('/api/jobs/listings', 'POST', listingPayload);
  assert.equal(duplicate.duplicate, true);
  assert.equal(duplicate.listing.id, listingId);

  const { body: parsed } = await jsonRequest('/api/jobs/parse', 'POST', {
    text: 'Python Developer\nAzienda: Data Esempio\nSede: Remoto\nContratto: full-time\nRequisiti:\nPython, SQL, Docker',
    source_url: 'https://example.test/jobs/python'
  });
  assert.equal(parsed.listing.company_name, 'Data Esempio');
  assert.equal(parsed.listing.work_mode, 'remoto');

  const { response: importResponse, body: imported } = await jsonRequest('/api/jobs/import', 'POST', {
    jobs: [{
      title: 'React Developer',
      company_name: 'Frontend Esempio',
      location: 'Remote Europe',
      work_mode: 'remoto',
      contract_type: 'Full Time',
      source: 'Import Muse',
      source_url: 'https://example.test/jobs/react',
      description: 'React, TypeScript e JavaScript per prodotti web.',
      requirements: 'React, TypeScript, JavaScript',
      status: 'rifiutata',
      outcome_reason: 'Requisiti frontend non in linea'
    }, listingPayload]
  });
  assert.equal(importResponse.status, 201);
  assert.equal(imported.imported, 1);
  assert.equal(imported.duplicates, 1);

  const { body: searchOff } = await jsonRequest('/api/jobs/search', 'POST', { query: 'PHP' });
  assert.equal(searchOff.imported, 0);
  assert.match(searchOff.warning, /disabilitata/);

  const { body: companyUpdated } = await jsonRequest(`/api/jobs/companies/${companyId}`, 'PUT', {
    name: 'Esempio Tech',
    website: 'https://example.test',
    location: 'Napoli',
    sector: 'Software',
    size: '51-200',
    notes: 'Scheda base di test.'
  });
  assert.equal(companyUpdated.company.sector, 'Software');

  const { response: contactResponse, body: contactCreated } = await jsonRequest('/api/jobs/contacts', 'POST', {
    name: 'Recruiter Test',
    role: 'Talent Acquisition',
    company_id: companyId,
    listing_id: listingId,
    email: 'recruiter@example.test',
    linkedin_url: 'https://www.linkedin.com/in/example-test',
    notes: 'Contatto solo locale di test.',
    last_contact_at: new Date().toISOString()
  });
  assert.equal(contactResponse.status, 201);
  const contactId = contactCreated.contact.id;
  const { body: contactUpdated } = await jsonRequest(`/api/jobs/contacts/${contactId}`, 'PUT', {
    name: 'Recruiter Test',
    role: 'Senior Talent Acquisition',
    company_id: companyId,
    listing_id: listingId,
    email: 'recruiter@example.test',
    linkedin_url: '',
    notes: 'Aggiornato.',
    last_contact_at: null
  });
  assert.equal(contactUpdated.contact.role, 'Senior Talent Acquisition');

  const now = new Date();
  const appliedAt = new Date(now.getTime() - 2 * 86400000).toISOString();
  const responseAt = now.toISOString();
  const { body: sent } = await jsonRequest(`/api/jobs/listings/${listingId}/status`, 'POST', {
    status: 'inviata',
    event_at: appliedAt,
    channel: 'Sito aziendale',
    notes: 'Candidatura inviata manualmente.'
  });
  assert.equal(sent.listing.applied_at, appliedAt);
  const { body: call } = await jsonRequest(`/api/jobs/listings/${listingId}/status`, 'POST', {
    status: 'call',
    event_at: responseAt,
    channel: 'Sito aziendale',
    notes: 'Call conoscitiva fissata.',
    next_action: 'Preparare esempi PHP e Node.js',
    next_action_at: new Date(now.getTime() + 86400000).toISOString()
  });
  assert.equal(call.listing.response_at, responseAt);
  assert.ok(call.listing.events.length >= 3);

  const oldApplied = new Date(now.getTime() - 10 * 86400000).toISOString();
  await jsonRequest('/api/jobs/listings', 'POST', {
    title: 'Backend Developer',
    company_name: 'Silenzio SRL',
    location: 'Italia',
    work_mode: 'remoto',
    contract_type: 'Tempo indeterminato',
    source: 'Manuale',
    source_url: 'https://example.test/jobs/backend-silenzio',
    description: 'PHP, SQL e API REST per applicazioni web.',
    requirements: 'PHP, SQL, REST API',
    status: 'inviata',
    applied_at: oldApplied
  });

  const { response: cvResponse, body: cvCreated } = await jsonRequest(
    `/api/jobs/listings/${listingId}/cv/generate`, 'POST', {}
  );
  assert.equal(cvResponse.status, 201);
  assert.equal(cvCreated.cv_version.generator, 'locale');
  assert.ok(cvCreated.cv_version.covered_keywords.includes('PHP'));
  assert.ok(cvCreated.cv_version.missing_keywords.includes('React'));
  assert.match(cvCreated.cv_version.cover_letter, /Esempio Tech/);
  const cvId = cvCreated.cv_version.id;

  const { body: cvUpdated } = await jsonRequest(`/api/jobs/cv-versions/${cvId}`, 'PUT', {
    title: cvCreated.cv_version.title,
    headline: 'Full-Stack Web Developer · PHP · Node.js · SQL',
    summary: cvCreated.cv_version.summary,
    skills: cvCreated.cv_version.skills,
    experiences: cvCreated.cv_version.experiences,
    education: cvCreated.cv_version.education,
    languages: cvCreated.cv_version.languages,
    cover_letter: cvCreated.cv_version.cover_letter,
    recruiter_message: cvCreated.cv_version.recruiter_message
  });
  assert.match(cvUpdated.cv_version.headline, /PHP/);
  const { body: cvUsed } = await jsonRequest(`/api/jobs/cv-versions/${cvId}/use`, 'POST', {});
  assert.equal(cvUsed.cv_version.is_used, true);

  const pdfResponse = await fetch(`${baseUrl}/api/jobs/cv-versions/${cvId}/pdf`);
  assert.equal(pdfResponse.status, 200);
  assert.match(pdfResponse.headers.get('content-type'), /application\/pdf/);
  const pdf = Buffer.from(await pdfResponse.arrayBuffer());
  assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
  assert.ok(pdf.length > 2500);

  const { response: offerResponse, body: offerCreated } = await jsonRequest('/api/jobs/offers', 'POST', {
    listing_id: listingId,
    ral: 42000,
    contract_type: 'Tempo indeterminato',
    location: 'Napoli',
    presence_days: 2,
    benefits: 'Buoni pasto e formazione',
    start_date: null,
    decision_deadline: new Date(now.getTime() + 7 * 86400000).toISOString(),
    notes: 'Offerta di test.',
    scores: { salary: 4, growth: 5, location: 5, work_life: 4, stability: 5 }
  });
  assert.equal(offerResponse.status, 201);
  assert.ok(offerCreated.offer.comparison_score >= 90);
  const offerId = offerCreated.offer.id;
  const { body: offerUpdated } = await jsonRequest(`/api/jobs/offers/${offerId}`, 'PUT', {
    listing_id: listingId,
    ral: 44000,
    contract_type: 'Tempo indeterminato',
    location: 'Napoli',
    presence_days: 2,
    benefits: 'Buoni pasto, formazione, welfare',
    start_date: null,
    decision_deadline: null,
    notes: 'Aggiornata.',
    scores: { salary: 5, growth: 5, location: 5, work_life: 4, stability: 5 }
  });
  assert.equal(offerUpdated.offer.ral, 44000);

  await jsonRequest('/api/jobs/settings', 'PUT', { weekly_goal: 5 });
  const { body: jobs } = await request('/api/jobs');
  assert.equal(jobs.listings.length, 3);
  assert.equal(jobs.stats.funnel.applied, 2);
  assert.equal(jobs.stats.funnel.responses, 1);
  assert.equal(jobs.stats.funnel.calls, 1);
  assert.equal(jobs.stats.conversion.response_rate, 50);
  assert.equal(jobs.stats.response_time_days.median, 2);
  assert.equal(jobs.stats.last_30_days.length, 30);
  assert.ok(jobs.stats.by_source.some((row) => row.label === 'Import Muse'));
  assert.ok(jobs.reminders.some((reminder) => reminder.type === 'follow_up'));
  assert.ok(jobs.learning.topics.some((topic) => topic.skill === 'React'));
  assert.equal(jobs.settings.weekly_goal, 5);
  assert.equal(jobs.offers.length, 1);
  assert.equal(jobs.contacts.length, 1);
  assert.equal(jobs.companies.length, 3);

  const { response: draftResponse, body: draftCreated } = await jsonRequest(
    '/api/jobs/learning/draft', 'POST', { skill: 'React' }
  );
  assert.equal(draftResponse.status, 201);
  assert.ok(draftCreated.draft_id);
  const { body: ideas } = await request('/api/ideas');
  assert.equal(ideas.drafts.length, 1);
  assert.match(ideas.drafts[0].title, /React/);
  assert.equal(ideas.drafts[0].status, 'bozza');

  const { response: deleteOfferResponse } = await request(`/api/jobs/offers/${offerId}`, { method: 'DELETE' });
  assert.equal(deleteOfferResponse.status, 204);
  const { response: deleteContactResponse } = await request(`/api/jobs/contacts/${contactId}`, { method: 'DELETE' });
  assert.equal(deleteContactResponse.status, 204);

  const { response: clearResponse } = await request('/api/data', { method: 'DELETE' });
  assert.equal(clearResponse.status, 204);
  const { body: afterClear } = await request('/api/jobs');
  assert.equal(afterClear.listings.length, 0);
  assert.equal(afterClear.companies.length, 0);
  assert.equal(afterClear.contacts.length, 0);
  assert.equal(afterClear.offers.length, 0);
  assert.equal(afterClear.cv_master.full_name, 'Fabio Di Fusco');
  assert.equal(afterClear.settings.weekly_goal, 5);
});
