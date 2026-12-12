const db = require('../db/database');
const { scoreListing, dedupeKey, normalizeText } = require('../services/jobMatching');
const { fetchPublicJobs } = require('../services/jobProvider');
const { parseJobText } = require('../services/jobParser');
const { generateCvVariant } = require('../services/cvGenerator');
const { generateCvPdf } = require('../services/cvPdf');
const {
  computeJobStats,
  computeLearning,
  computeReminders
} = require('../services/jobStats');
const { ensureHashtags } = require('../services/hashtags');

const JOB_STATUSES = [
  'da_valutare', 'da_candidare', 'inviata', 'risposta', 'call',
  'colloquio_tecnico', 'colloquio_finale', 'offerta', 'assunto',
  'rifiutata', 'nessuna_risposta', 'ritirata', 'scaduta'
];
const WORK_MODES = ['', 'remoto', 'ibrido', 'presenza'];

function cleanText(value, maxLength) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;
  const cleaned = value.trim();
  return cleaned.length <= maxLength ? cleaned : null;
}

function cleanUrl(value) {
  const cleaned = cleanText(value, 2048);
  if (cleaned === null || cleaned === '') return cleaned;
  try {
    const parsed = new URL(cleaned);
    return ['http:', 'https:'].includes(parsed.protocol) ? cleaned : null;
  } catch {
    return null;
  }
}

function cleanEmail(value) {
  const cleaned = cleanText(value, 254);
  if (cleaned === null || cleaned === '') return cleaned;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned) ? cleaned : null;
}

function parseId(value) {
  const id = Number(value);
  return Number.isSafeInteger(id) && id >= 1 ? id : null;
}

function optionalId(value) {
  if (value === undefined || value === null || value === '') return null;
  return parseId(value);
}

function cleanNumber(value, { min = 0, max = 10000000 } = {}) {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= min && number <= max ? number : undefined;
}

function cleanDate(value) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) return undefined;
  return new Date(value).toISOString();
}

function safeParseJson(value, fallback) {
  try {
    const parsed = JSON.parse(value || '');
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch {
    return fallback;
  }
}

function cleanStringArray(value, maxItems = 80, maxLength = 160) {
  const raw = Array.isArray(value)
    ? value
    : typeof value === 'string'
      ? value.split(/[,;\n]/)
      : null;
  if (!raw || raw.length > maxItems) return null;
  const result = [];
  for (const item of raw) {
    const cleaned = cleanText(String(item || ''), maxLength);
    if (cleaned === null) return null;
    if (cleaned && !result.includes(cleaned)) result.push(cleaned);
  }
  return result;
}

function cleanExperiences(value) {
  if (!Array.isArray(value) || value.length > 30) return null;
  const result = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const experience = {
      title: cleanText(item.title, 200),
      company: cleanText(item.company, 240),
      location: cleanText(item.location, 160),
      period: cleanText(item.period, 120),
      bullets: cleanStringArray(item.bullets || [], 30, 1000)
    };
    if (Object.values(experience).some((field) => field === null) || !experience.title) {
      return null;
    }
    result.push(experience);
  }
  return result;
}

function cleanEducation(value) {
  if (!Array.isArray(value) || value.length > 20) return null;
  const result = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const education = {
      title: cleanText(item.title, 300),
      institution: cleanText(item.institution, 240),
      period: cleanText(item.period, 120)
    };
    if (Object.values(education).some((field) => field === null) || !education.title) {
      return null;
    }
    result.push(education);
  }
  return result;
}

function cleanLanguages(value) {
  if (!Array.isArray(value) || value.length > 20) return null;
  const result = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const language = {
      language: cleanText(item.language, 120),
      level: cleanText(item.level, 120)
    };
    if (Object.values(language).some((field) => field === null) || !language.language) {
      return null;
    }
    result.push(language);
  }
  return result;
}

function getCvMaster() {
  const row = db.prepare('SELECT * FROM cv_master WHERE id = 1').get();
  return {
    ...row,
    skills: safeParseJson(row.skills_json, []),
    experiences: safeParseJson(row.experiences_json, []),
    education: safeParseJson(row.education_json, []),
    languages: safeParseJson(row.languages_json, [])
  };
}

function presentCompany(company) {
  return company;
}

function listCompanies() {
  return db.prepare(`
    SELECT c.*,
      (SELECT COUNT(*) FROM job_listings l WHERE l.company_id = c.id) AS listings_count,
      (SELECT COUNT(*) FROM job_contacts k WHERE k.company_id = c.id) AS contacts_count
    FROM job_companies c
    ORDER BY c.name COLLATE NOCASE ASC
  `).all().map(presentCompany);
}

function ensureCompany(companyName, companyData = {}) {
  const name = cleanText(companyName, 200);
  if (!name) return null;
  const normalized = normalizeText(name);
  const existing = db.prepare(
    'SELECT * FROM job_companies WHERE normalized_name = ?'
  ).get(normalized);
  if (existing) return existing;
  const result = db.prepare(`
    INSERT INTO job_companies
      (name, normalized_name, website, location, sector, size, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    name,
    normalized,
    cleanUrl(companyData.website) || '',
    cleanText(companyData.location, 200) || '',
    cleanText(companyData.sector, 160) || '',
    cleanText(companyData.size, 120) || '',
    cleanText(companyData.notes, 2000) || ''
  );
  return db.prepare('SELECT * FROM job_companies WHERE id = ?').get(result.lastInsertRowid);
}

function presentContact(contact) {
  return contact;
}

function listContacts() {
  return db.prepare(`
    SELECT k.*, c.name AS company_name, l.title AS listing_title
    FROM job_contacts k
    LEFT JOIN job_companies c ON c.id = k.company_id
    LEFT JOIN job_listings l ON l.id = k.listing_id
    ORDER BY k.name COLLATE NOCASE ASC
  `).all().map(presentContact);
}

function presentCvVersion(version) {
  return {
    ...version,
    skills: safeParseJson(version.skills_json, []),
    experiences: safeParseJson(version.experiences_json, []),
    education: safeParseJson(version.education_json, []),
    languages: safeParseJson(version.languages_json, []),
    covered_keywords: safeParseJson(version.covered_keywords_json, []),
    missing_keywords: safeParseJson(version.missing_keywords_json, []),
    is_used: Boolean(version.is_used)
  };
}

function presentOffer(offer) {
  const scores = safeParseJson(offer.scores_json, {});
  const criteria = ['salary', 'growth', 'location', 'work_life', 'stability'];
  const weights = { salary: 0.3, growth: 0.25, location: 0.15, work_life: 0.15, stability: 0.15 };
  const scored = criteria.filter((key) => Number.isFinite(Number(scores[key])));
  const total = scored.length
    ? Math.round(scored.reduce((sum, key) =>
      sum + Number(scores[key]) * weights[key], 0) /
      scored.reduce((sum, key) => sum + weights[key], 0) * 20)
    : null;
  return { ...offer, scores, comparison_score: total };
}

function listListings() {
  const master = getCvMaster();
  const listings = db.prepare(`
    SELECT l.*, c.website AS company_website, c.sector AS company_sector,
      c.size AS company_size
    FROM job_listings l
    LEFT JOIN job_companies c ON c.id = l.company_id
    ORDER BY l.updated_at DESC, l.id DESC
  `).all();
  const events = db.prepare(
    'SELECT * FROM job_events ORDER BY event_at DESC, id DESC'
  ).all();
  const cvVersions = db.prepare(
    'SELECT * FROM cv_versions ORDER BY created_at DESC, id DESC'
  ).all().map(presentCvVersion);
  const offers = db.prepare(
    'SELECT * FROM job_offers ORDER BY updated_at DESC, id DESC'
  ).all().map(presentOffer);
  const contacts = listContacts();

  return listings.map((listing) => ({
    ...listing,
    match: scoreListing(listing, master.skills),
    events: events.filter((event) => event.listing_id === listing.id),
    cv_versions: cvVersions.filter((version) => version.listing_id === listing.id),
    offers: offers.filter((offer) => offer.listing_id === listing.id),
    contacts: contacts.filter((contact) => contact.listing_id === listing.id)
  }));
}

function getJobs(req, res) {
  const listings = listListings();
  const rawListings = db.prepare('SELECT * FROM job_listings').all();
  const events = db.prepare('SELECT * FROM job_events ORDER BY event_at ASC, id ASC').all();
  const settings = db.prepare('SELECT * FROM job_settings WHERE id = 1').get();
  const master = getCvMaster();
  res.json({
    listings,
    companies: listCompanies(),
    contacts: listContacts(),
    cv_master: master,
    offers: db.prepare(`
      SELECT o.*, l.title AS listing_title, l.company_name
      FROM job_offers o JOIN job_listings l ON l.id = o.listing_id
      ORDER BY o.updated_at DESC, o.id DESC
    `).all().map(presentOffer),
    settings,
    stats: computeJobStats(rawListings, events, settings),
    learning: computeLearning(rawListings, master.skills),
    reminders: computeReminders(rawListings),
    statuses: JOB_STATUSES,
    ai_provider_configured: Boolean(
      process.env.LINKEDIN_JOURNAL_AI_API_KEY && process.env.LINKEDIN_JOURNAL_AI_MODEL
    ),
    jobs_provider: String(process.env.LINKEDIN_JOURNAL_JOBS_PROVIDER || 'auto').toLowerCase()
  });
}

function normalizeListingInput(body, existing = {}) {
  const value = (field, fallback = '') =>
    body[field] === undefined ? (existing[field] ?? fallback) : body[field];
  const listing = {
    title: cleanText(value('title'), 240),
    company_name: cleanText(value('company_name'), 200),
    location: cleanText(value('location'), 200),
    work_mode: cleanText(value('work_mode'), 30),
    contract_type: cleanText(value('contract_type'), 160),
    seniority: cleanText(value('seniority'), 120),
    salary_min: cleanNumber(value('salary_min', null)),
    salary_max: cleanNumber(value('salary_max', null)),
    salary_currency: cleanText(value('salary_currency', 'EUR'), 8) || 'EUR',
    source: cleanText(value('source', 'Manuale'), 120) || 'Manuale',
    source_url: cleanUrl(value('source_url')),
    external_id: cleanText(value('external_id'), 500),
    description: cleanText(value('description'), 30000),
    requirements: cleanText(value('requirements'), 10000),
    published_at: cleanDate(value('published_at', null)),
    expires_at: cleanDate(value('expires_at', null)),
    notes: cleanText(value('notes'), 5000),
    status: cleanText(value('status', 'da_valutare'), 60),
    outcome_reason: cleanText(value('outcome_reason'), 1000),
    channel: cleanText(value('channel'), 160),
    applied_at: cleanDate(value('applied_at', null)),
    response_at: cleanDate(value('response_at', null)),
    next_action: cleanText(value('next_action'), 500),
    next_action_at: cleanDate(value('next_action_at', null))
  };
  const companyId = body.company_id === undefined
    ? existing.company_id ?? null
    : optionalId(body.company_id);
  if (body.company_id !== undefined && body.company_id !== null && body.company_id !== '' && !companyId) {
    return { error: 'ID azienda non valido.' };
  }
  const invalidText = [
    listing.title, listing.company_name, listing.location, listing.work_mode,
    listing.contract_type, listing.seniority, listing.salary_currency,
    listing.source, listing.source_url, listing.external_id,
    listing.description, listing.requirements, listing.notes, listing.status,
    listing.outcome_reason, listing.channel, listing.next_action
  ].some((field) => field === null);
  const invalidNullable = [
    listing.salary_min, listing.salary_max, listing.published_at,
    listing.expires_at, listing.applied_at, listing.response_at,
    listing.next_action_at
  ].some((field) => field === undefined);
  if (!listing.title || invalidText || invalidNullable) {
    return { error: 'Titolo obbligatorio; controlla lunghezze, URL, numeri e date dell’annuncio.' };
  }
  if (!WORK_MODES.includes(listing.work_mode)) {
    return { error: 'Modalità non valida: usa remoto, ibrido, presenza oppure lascia vuoto.' };
  }
  if (!JOB_STATUSES.includes(listing.status)) {
    return { error: `Stato non valido. Valori ammessi: ${JOB_STATUSES.join(', ')}.` };
  }
  if (listing.salary_min !== null && listing.salary_max !== null &&
      listing.salary_max < listing.salary_min) {
    return { error: 'Il salario massimo non può essere inferiore al minimo.' };
  }
  return { listing, companyId };
}

function insertListing(listing, companyId) {
  const company = companyId
    ? db.prepare('SELECT * FROM job_companies WHERE id = ?').get(companyId)
    : ensureCompany(listing.company_name, { location: listing.location });
  const finalCompanyName = listing.company_name || (company ? company.name : '');
  const key = dedupeKey({ ...listing, company_name: finalCompanyName });
  const existing = db.prepare('SELECT * FROM job_listings WHERE dedupe_key = ?').get(key);
  if (existing) {
    return { listing: existing, duplicate: true };
  }
  const result = db.prepare(`
    INSERT INTO job_listings (
      company_id, title, company_name, location, work_mode, contract_type,
      seniority, salary_min, salary_max, salary_currency, source, source_url,
      external_id, description, requirements, published_at, expires_at, notes,
      status, outcome_reason, channel, applied_at, response_at, next_action,
      next_action_at, dedupe_key
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    company ? company.id : null,
    listing.title,
    finalCompanyName,
    listing.location,
    listing.work_mode,
    listing.contract_type,
    listing.seniority,
    listing.salary_min,
    listing.salary_max,
    listing.salary_currency,
    listing.source,
    listing.source_url,
    listing.external_id,
    listing.description,
    listing.requirements,
    listing.published_at,
    listing.expires_at,
    listing.notes,
    listing.status,
    listing.outcome_reason,
    listing.channel,
    listing.applied_at,
    listing.response_at,
    listing.next_action,
    listing.next_action_at,
    key
  );
  const created = db.prepare('SELECT * FROM job_listings WHERE id = ?').get(result.lastInsertRowid);
  db.prepare(`
    INSERT INTO job_events (listing_id, event_type, status_from, status_to, event_at, notes)
    VALUES (?, 'created', NULL, ?, datetime('now'), ?)
  `).run(created.id, created.status, `Annuncio aggiunto da ${created.source}.`);
  return { listing: created, duplicate: false };
}

function createListing(req, res) {
  const normalized = normalizeListingInput(req.body || {});
  if (normalized.error) return res.status(400).json({ error: normalized.error });
  const result = insertListing(normalized.listing, normalized.companyId);
  const listing = listListings().find((item) => item.id === result.listing.id);
  return res.status(result.duplicate ? 200 : 201).json({
    listing,
    duplicate: result.duplicate,
    message: result.duplicate
      ? 'Annuncio già presente: deduplicazione applicata, nessuna copia creata.'
      : 'Annuncio salvato.'
  });
}

function updateListing(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID annuncio non valido.' });
  const existing = db.prepare('SELECT * FROM job_listings WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Annuncio non trovato.' });
  const normalized = normalizeListingInput(req.body || {}, existing);
  if (normalized.error) return res.status(400).json({ error: normalized.error });
  const { listing } = normalized;
  const company = normalized.companyId
    ? db.prepare('SELECT * FROM job_companies WHERE id = ?').get(normalized.companyId)
    : ensureCompany(listing.company_name, { location: listing.location });
  const companyName = listing.company_name || (company ? company.name : '');
  const key = dedupeKey({ ...listing, company_name: companyName });
  const duplicate = db.prepare(
    'SELECT id FROM job_listings WHERE dedupe_key = ? AND id != ?'
  ).get(key, id);
  if (duplicate) {
    return res.status(409).json({ error: 'Esiste già un annuncio con lo stesso URL o azienda+titolo+sede.' });
  }

  db.transaction(() => {
    db.prepare(`
      UPDATE job_listings SET
        company_id = ?, title = ?, company_name = ?, location = ?, work_mode = ?,
        contract_type = ?, seniority = ?, salary_min = ?, salary_max = ?,
        salary_currency = ?, source = ?, source_url = ?, external_id = ?,
        description = ?, requirements = ?, published_at = ?, expires_at = ?,
        notes = ?, status = ?, outcome_reason = ?, channel = ?, applied_at = ?,
        response_at = ?, next_action = ?, next_action_at = ?, dedupe_key = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(
      company ? company.id : null, listing.title, companyName, listing.location,
      listing.work_mode, listing.contract_type, listing.seniority,
      listing.salary_min, listing.salary_max, listing.salary_currency,
      listing.source, listing.source_url, listing.external_id,
      listing.description, listing.requirements, listing.published_at,
      listing.expires_at, listing.notes, listing.status, listing.outcome_reason,
      listing.channel, listing.applied_at, listing.response_at,
      listing.next_action, listing.next_action_at, key, id
    );
    if (existing.status !== listing.status) {
      db.prepare(`
        INSERT INTO job_events (listing_id, event_type, status_from, status_to, event_at, notes)
        VALUES (?, 'status', ?, ?, datetime('now'), ?)
      `).run(id, existing.status, listing.status, listing.outcome_reason || '');
    }
  })();

  return res.json({ listing: listListings().find((item) => item.id === id) });
}

function deleteListing(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID annuncio non valido.' });
  const result = db.prepare('DELETE FROM job_listings WHERE id = ?').run(id);
  if (!result.changes) return res.status(404).json({ error: 'Annuncio non trovato.' });
  return res.status(204).end();
}

function updateListingStatus(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID annuncio non valido.' });
  const existing = db.prepare('SELECT * FROM job_listings WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Annuncio non trovato.' });
  const body = req.body || {};
  const status = cleanText(body.status, 60);
  const eventAt = body.event_at === undefined ? new Date().toISOString() : cleanDate(body.event_at);
  const notes = body.notes === undefined ? existing.outcome_reason : cleanText(body.notes, 1000);
  const nextAction = body.next_action === undefined
    ? existing.next_action
    : cleanText(body.next_action, 500);
  const nextActionAt = body.next_action_at === undefined
    ? existing.next_action_at
    : cleanDate(body.next_action_at);
  const channel = body.channel === undefined ? existing.channel : cleanText(body.channel, 160);
  if (!JOB_STATUSES.includes(status) || eventAt === undefined || eventAt === null ||
      notes === null || nextAction === null || nextActionAt === undefined || channel === null) {
    return res.status(400).json({ error: 'Stato, data evento, note, canale o prossima azione non validi.' });
  }

  let appliedAt = existing.applied_at;
  let responseAt = existing.response_at;
  if (!appliedAt && ['inviata', 'risposta', 'call', 'colloquio_tecnico',
    'colloquio_finale', 'offerta', 'assunto', 'rifiutata', 'nessuna_risposta'].includes(status)) {
    appliedAt = eventAt;
  }
  if (!responseAt && ['risposta', 'call', 'colloquio_tecnico',
    'colloquio_finale', 'offerta', 'assunto', 'rifiutata'].includes(status)) {
    responseAt = eventAt;
  }

  db.transaction(() => {
    db.prepare(`
      UPDATE job_listings SET status = ?, outcome_reason = ?, channel = ?,
        applied_at = ?, response_at = ?, next_action = ?, next_action_at = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(status, notes, channel, appliedAt, responseAt, nextAction, nextActionAt, id);
    db.prepare(`
      INSERT INTO job_events (listing_id, event_type, status_from, status_to, event_at, notes)
      VALUES (?, 'status', ?, ?, ?, ?)
    `).run(id, existing.status, status, eventAt, notes);
  })();

  return res.json({ listing: listListings().find((item) => item.id === id) });
}

async function searchPublicJobs(req, res) {
  const query = cleanText((req.body || {}).query, 160);
  if (query === null) {
    return res.status(400).json({ error: 'La ricerca deve restare entro 160 caratteri.' });
  }
  const result = await fetchPublicJobs(query || 'software developer');
  let imported = 0;
  let duplicates = 0;
  let invalid = 0;
  for (const rawJob of result.jobs) {
    const normalized = normalizeListingInput({
      ...rawJob,
      status: 'da_valutare'
    });
    if (normalized.error) {
      invalid += 1;
      continue;
    }
    const inserted = insertListing(normalized.listing, null);
    if (inserted.duplicate) duplicates += 1;
    else imported += 1;
  }
  return res.json({
    imported,
    duplicates,
    invalid,
    sources: result.sources,
    warning: result.warning,
    attribution: 'Annunci da Arbeitnow e Himalayas, con link originale e fonte mostrati in pagina.'
  });
}

function importJobs(req, res) {
  const rawJobs = Array.isArray((req.body || {}).jobs) ? req.body.jobs : null;
  if (!rawJobs || rawJobs.length === 0 || rawJobs.length > 100) {
    return res.status(400).json({ error: 'jobs deve contenere da 1 a 100 annunci.' });
  }
  const normalizedJobs = [];
  for (const rawJob of rawJobs) {
    if (!rawJob || typeof rawJob !== 'object' || Array.isArray(rawJob)) {
      return res.status(400).json({ error: 'Ogni annuncio importato deve essere un oggetto JSON.' });
    }
    const normalized = normalizeListingInput({
      source: 'Import Muse',
      ...rawJob
    });
    if (normalized.error) return res.status(400).json({ error: normalized.error });
    normalizedJobs.push(normalized);
  }
  let imported = 0;
  let duplicates = 0;
  const ids = [];
  db.transaction(() => {
    for (const normalized of normalizedJobs) {
      const result = insertListing(normalized.listing, normalized.companyId);
      ids.push(result.listing.id);
      if (result.duplicate) duplicates += 1;
      else imported += 1;
    }
  })();
  return res.status(201).json({ imported, duplicates, ids });
}

function parseListingText(req, res) {
  const body = req.body || {};
  const text = cleanText(body.text, 30000);
  const sourceUrl = cleanUrl(body.source_url);
  if (!text || sourceUrl === null) {
    return res.status(400).json({
      error: 'Incolla il testo dell’annuncio (max 30000 caratteri) e, se presente, un URL http/https valido.'
    });
  }
  return res.json({ listing: parseJobText(text, sourceUrl) });
}

function normalizeCompanyInput(body, existing = {}) {
  const value = (field) => body[field] === undefined ? existing[field] || '' : body[field];
  const company = {
    name: cleanText(value('name'), 200),
    website: cleanUrl(value('website')),
    location: cleanText(value('location'), 200),
    sector: cleanText(value('sector'), 160),
    size: cleanText(value('size'), 120),
    notes: cleanText(value('notes'), 3000)
  };
  if (!company.name || Object.values(company).some((field) => field === null)) {
    return { error: 'Nome azienda obbligatorio; controlla sito e lunghezze dei campi.' };
  }
  return { company };
}

function createCompany(req, res) {
  const normalized = normalizeCompanyInput(req.body || {});
  if (normalized.error) return res.status(400).json({ error: normalized.error });
  const { company } = normalized;
  const existing = db.prepare(
    'SELECT * FROM job_companies WHERE normalized_name = ?'
  ).get(normalizeText(company.name));
  if (existing) return res.status(200).json({ company: existing, duplicate: true });
  const result = db.prepare(`
    INSERT INTO job_companies (name, normalized_name, website, location, sector, size, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(company.name, normalizeText(company.name), company.website,
    company.location, company.sector, company.size, company.notes);
  return res.status(201).json({
    company: db.prepare('SELECT * FROM job_companies WHERE id = ?').get(result.lastInsertRowid),
    duplicate: false
  });
}

function updateCompany(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID azienda non valido.' });
  const existing = db.prepare('SELECT * FROM job_companies WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Azienda non trovata.' });
  const normalized = normalizeCompanyInput(req.body || {}, existing);
  if (normalized.error) return res.status(400).json({ error: normalized.error });
  const { company } = normalized;
  const duplicate = db.prepare(
    'SELECT id FROM job_companies WHERE normalized_name = ? AND id != ?'
  ).get(normalizeText(company.name), id);
  if (duplicate) return res.status(409).json({ error: 'Esiste già un’azienda con questo nome.' });
  db.transaction(() => {
    db.prepare(`
      UPDATE job_companies SET name = ?, normalized_name = ?, website = ?,
        location = ?, sector = ?, size = ?, notes = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(company.name, normalizeText(company.name), company.website,
      company.location, company.sector, company.size, company.notes, id);
    db.prepare(
      'UPDATE job_listings SET company_name = ?, updated_at = datetime(\'now\') WHERE company_id = ?'
    ).run(company.name, id);
  })();
  return res.json({ company: db.prepare('SELECT * FROM job_companies WHERE id = ?').get(id) });
}

function deleteCompany(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID azienda non valido.' });
  const result = db.prepare('DELETE FROM job_companies WHERE id = ?').run(id);
  if (!result.changes) return res.status(404).json({ error: 'Azienda non trovata.' });
  return res.status(204).end();
}

function normalizeContactInput(body, existing = {}) {
  const value = (field, fallback = '') =>
    body[field] === undefined ? (existing[field] ?? fallback) : body[field];
  const contact = {
    company_id: optionalId(value('company_id', null)),
    listing_id: optionalId(value('listing_id', null)),
    name: cleanText(value('name'), 200),
    role: cleanText(value('role'), 200),
    email: cleanEmail(value('email')),
    linkedin_url: cleanUrl(value('linkedin_url')),
    notes: cleanText(value('notes'), 3000),
    last_contact_at: cleanDate(value('last_contact_at', null))
  };
  if ((body.company_id && !contact.company_id) || (body.listing_id && !contact.listing_id)) {
    return { error: 'ID azienda o annuncio non valido.' };
  }
  if (!contact.name ||
      [contact.role, contact.email, contact.linkedin_url, contact.notes]
        .some((field) => field === null) ||
      contact.last_contact_at === undefined) {
    return { error: 'Nome contatto obbligatorio; controlla email, URL, data e lunghezze.' };
  }
  if (contact.company_id &&
      !db.prepare('SELECT id FROM job_companies WHERE id = ?').get(contact.company_id)) {
    return { error: 'Azienda collegata non trovata.' };
  }
  if (contact.listing_id &&
      !db.prepare('SELECT id FROM job_listings WHERE id = ?').get(contact.listing_id)) {
    return { error: 'Annuncio collegato non trovato.' };
  }
  return { contact };
}

function createContact(req, res) {
  const normalized = normalizeContactInput(req.body || {});
  if (normalized.error) return res.status(400).json({ error: normalized.error });
  const { contact } = normalized;
  const result = db.prepare(`
    INSERT INTO job_contacts
      (company_id, listing_id, name, role, email, linkedin_url, notes, last_contact_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(contact.company_id, contact.listing_id, contact.name, contact.role,
    contact.email, contact.linkedin_url, contact.notes, contact.last_contact_at);
  return res.status(201).json({
    contact: listContacts().find((item) => item.id === result.lastInsertRowid)
  });
}

function updateContact(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID contatto non valido.' });
  const existing = db.prepare('SELECT * FROM job_contacts WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Contatto non trovato.' });
  const normalized = normalizeContactInput(req.body || {}, existing);
  if (normalized.error) return res.status(400).json({ error: normalized.error });
  const { contact } = normalized;
  db.prepare(`
    UPDATE job_contacts SET company_id = ?, listing_id = ?, name = ?, role = ?,
      email = ?, linkedin_url = ?, notes = ?, last_contact_at = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(contact.company_id, contact.listing_id, contact.name, contact.role,
    contact.email, contact.linkedin_url, contact.notes, contact.last_contact_at, id);
  return res.json({ contact: listContacts().find((item) => item.id === id) });
}

function deleteContact(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID contatto non valido.' });
  const result = db.prepare('DELETE FROM job_contacts WHERE id = ?').run(id);
  if (!result.changes) return res.status(404).json({ error: 'Contatto non trovato.' });
  return res.status(204).end();
}

function updateCvMaster(req, res) {
  const body = req.body || {};
  const existing = getCvMaster();
  const value = (field) => body[field] === undefined ? existing[field] : body[field];
  const master = {
    full_name: cleanText(value('full_name'), 160),
    headline: cleanText(value('headline'), 240),
    email: cleanEmail(value('email')),
    phone: cleanText(value('phone'), 80),
    location: cleanText(value('location'), 160),
    linkedin_url: cleanUrl(value('linkedin_url')),
    github_url: cleanUrl(value('github_url')),
    website: cleanUrl(value('website')),
    summary: cleanText(value('summary'), 3000),
    skills: cleanStringArray(value('skills')),
    experiences: cleanExperiences(value('experiences')),
    education: cleanEducation(value('education')),
    languages: cleanLanguages(value('languages'))
  };
  if (!master.full_name || !master.headline ||
      Object.values(master).some((field) => field === null)) {
    return res.status(400).json({
      error: 'CV master non valido: nome/headline obbligatori; controlla contatti, URL e sezioni strutturate.'
    });
  }
  db.prepare(`
    UPDATE cv_master SET full_name = ?, headline = ?, email = ?, phone = ?,
      location = ?, linkedin_url = ?, github_url = ?, website = ?, summary = ?,
      skills_json = ?, experiences_json = ?, education_json = ?,
      languages_json = ?, updated_at = datetime('now')
    WHERE id = 1
  `).run(
    master.full_name, master.headline, master.email, master.phone,
    master.location, master.linkedin_url, master.github_url, master.website,
    master.summary, JSON.stringify(master.skills),
    JSON.stringify(master.experiences), JSON.stringify(master.education),
    JSON.stringify(master.languages)
  );
  return res.json({ cv_master: getCvMaster() });
}

async function generateCvForListing(req, res) {
  const listingId = parseId(req.params.id);
  if (!listingId) return res.status(400).json({ error: 'ID annuncio non valido.' });
  const listing = db.prepare('SELECT * FROM job_listings WHERE id = ?').get(listingId);
  if (!listing) return res.status(404).json({ error: 'Annuncio non trovato.' });
  const master = getCvMaster();
  const variant = await generateCvVariant(master, listing);
  const result = db.prepare(`
    INSERT INTO cv_versions (
      listing_id, title, headline, summary, skills_json, experiences_json,
      education_json, languages_json, covered_keywords_json,
      missing_keywords_json, cover_letter, recruiter_message, generator, warning
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    listingId, variant.title, variant.headline, variant.summary,
    JSON.stringify(variant.skills), JSON.stringify(variant.experiences),
    JSON.stringify(variant.education), JSON.stringify(variant.languages),
    JSON.stringify(variant.covered_keywords),
    JSON.stringify(variant.missing_keywords), variant.cover_letter,
    variant.recruiter_message, variant.generator, variant.warning || ''
  );
  const version = presentCvVersion(
    db.prepare('SELECT * FROM cv_versions WHERE id = ?').get(result.lastInsertRowid)
  );
  return res.status(201).json({ cv_version: version, warning: variant.warning || null });
}

function updateCvVersion(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID versione CV non valido.' });
  const existingRow = db.prepare('SELECT * FROM cv_versions WHERE id = ?').get(id);
  if (!existingRow) return res.status(404).json({ error: 'Versione CV non trovata.' });
  const existing = presentCvVersion(existingRow);
  const body = req.body || {};
  const value = (field) => body[field] === undefined ? existing[field] : body[field];
  const version = {
    title: cleanText(value('title'), 300),
    headline: cleanText(value('headline'), 240),
    summary: cleanText(value('summary'), 3000),
    skills: cleanStringArray(value('skills')),
    experiences: cleanExperiences(value('experiences')),
    education: cleanEducation(value('education')),
    languages: cleanLanguages(value('languages')),
    cover_letter: cleanText(value('cover_letter'), 8000),
    recruiter_message: cleanText(value('recruiter_message'), 2000)
  };
  if (!version.title || Object.values(version).some((field) => field === null)) {
    return res.status(400).json({ error: 'Versione CV non valida: controlla testi e sezioni strutturate.' });
  }
  db.prepare(`
    UPDATE cv_versions SET title = ?, headline = ?, summary = ?, skills_json = ?,
      experiences_json = ?, education_json = ?, languages_json = ?,
      cover_letter = ?, recruiter_message = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(
    version.title, version.headline, version.summary,
    JSON.stringify(version.skills), JSON.stringify(version.experiences),
    JSON.stringify(version.education), JSON.stringify(version.languages),
    version.cover_letter, version.recruiter_message, id
  );
  return res.json({
    cv_version: presentCvVersion(db.prepare('SELECT * FROM cv_versions WHERE id = ?').get(id))
  });
}

function markCvVersionUsed(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID versione CV non valido.' });
  const version = db.prepare('SELECT * FROM cv_versions WHERE id = ?').get(id);
  if (!version) return res.status(404).json({ error: 'Versione CV non trovata.' });
  db.transaction(() => {
    db.prepare('UPDATE cv_versions SET is_used = 0 WHERE listing_id = ?').run(version.listing_id);
    db.prepare(
      'UPDATE cv_versions SET is_used = 1, updated_at = datetime(\'now\') WHERE id = ?'
    ).run(id);
  })();
  return res.json({
    cv_version: presentCvVersion(db.prepare('SELECT * FROM cv_versions WHERE id = ?').get(id))
  });
}

function deleteCvVersion(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID versione CV non valido.' });
  const result = db.prepare('DELETE FROM cv_versions WHERE id = ?').run(id);
  if (!result.changes) return res.status(404).json({ error: 'Versione CV non trovata.' });
  return res.status(204).end();
}

async function downloadCvPdf(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID versione CV non valido.' });
  const row = db.prepare('SELECT * FROM cv_versions WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'Versione CV non trovata.' });
  const master = getCvMaster();
  const version = presentCvVersion(row);
  const pdf = await generateCvPdf(master, version);
  const safeName = `${master.full_name}-${version.title}`
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 100) || 'CV';
  res.setHeader('content-type', 'application/pdf');
  res.setHeader('content-disposition', `attachment; filename="${safeName}.pdf"`);
  res.setHeader('content-length', String(pdf.length));
  return res.send(pdf);
}

function normalizeOfferInput(body, existing = {}) {
  const value = (field, fallback = '') =>
    body[field] === undefined ? (existing[field] ?? fallback) : body[field];
  const rawScores = body.scores === undefined
    ? safeParseJson(existing.scores_json, {})
    : body.scores;
  if (!rawScores || typeof rawScores !== 'object' || Array.isArray(rawScores)) {
    return { error: 'I punteggi offerta devono essere un oggetto.' };
  }
  const scores = {};
  for (const key of ['salary', 'growth', 'location', 'work_life', 'stability']) {
    if (rawScores[key] !== undefined && rawScores[key] !== null && rawScores[key] !== '') {
      const score = cleanNumber(rawScores[key], { min: 1, max: 5 });
      if (score === undefined || score === null) {
        return { error: 'Ogni punteggio offerta deve essere tra 1 e 5.' };
      }
      scores[key] = score;
    }
  }
  const offer = {
    listing_id: optionalId(value('listing_id', null)),
    ral: cleanNumber(value('ral', null)),
    contract_type: cleanText(value('contract_type'), 160),
    location: cleanText(value('location'), 200),
    presence_days: cleanNumber(value('presence_days', null), { min: 0, max: 7 }),
    benefits: cleanText(value('benefits'), 3000),
    start_date: cleanDate(value('start_date', null)),
    decision_deadline: cleanDate(value('decision_deadline', null)),
    notes: cleanText(value('notes'), 3000),
    scores
  };
  if (!offer.listing_id ||
      [offer.contract_type, offer.location, offer.benefits, offer.notes]
        .some((field) => field === null) ||
      offer.ral === undefined || offer.presence_days === undefined ||
      offer.start_date === undefined || offer.decision_deadline === undefined) {
    return { error: 'Offerta non valida: annuncio obbligatorio; controlla RAL, date e punteggi.' };
  }
  if (!db.prepare('SELECT id FROM job_listings WHERE id = ?').get(offer.listing_id)) {
    return { error: 'Annuncio collegato all’offerta non trovato.' };
  }
  return { offer };
}

function createOffer(req, res) {
  const normalized = normalizeOfferInput(req.body || {});
  if (normalized.error) return res.status(400).json({ error: normalized.error });
  const { offer } = normalized;
  const result = db.prepare(`
    INSERT INTO job_offers (
      listing_id, ral, contract_type, location, presence_days, benefits,
      start_date, decision_deadline, notes, scores_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(offer.listing_id, offer.ral, offer.contract_type, offer.location,
    offer.presence_days, offer.benefits, offer.start_date,
    offer.decision_deadline, offer.notes, JSON.stringify(offer.scores));
  return res.status(201).json({
    offer: presentOffer(db.prepare('SELECT * FROM job_offers WHERE id = ?').get(result.lastInsertRowid))
  });
}

function updateOffer(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID offerta non valido.' });
  const existing = db.prepare('SELECT * FROM job_offers WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Offerta non trovata.' });
  const normalized = normalizeOfferInput(req.body || {}, existing);
  if (normalized.error) return res.status(400).json({ error: normalized.error });
  const { offer } = normalized;
  db.prepare(`
    UPDATE job_offers SET listing_id = ?, ral = ?, contract_type = ?, location = ?,
      presence_days = ?, benefits = ?, start_date = ?, decision_deadline = ?,
      notes = ?, scores_json = ?, updated_at = datetime('now')
    WHERE id = ?
  `).run(offer.listing_id, offer.ral, offer.contract_type, offer.location,
    offer.presence_days, offer.benefits, offer.start_date,
    offer.decision_deadline, offer.notes, JSON.stringify(offer.scores), id);
  return res.json({
    offer: presentOffer(db.prepare('SELECT * FROM job_offers WHERE id = ?').get(id))
  });
}

function deleteOffer(req, res) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID offerta non valido.' });
  const result = db.prepare('DELETE FROM job_offers WHERE id = ?').run(id);
  if (!result.changes) return res.status(404).json({ error: 'Offerta non trovata.' });
  return res.status(204).end();
}

function updateJobSettings(req, res) {
  const weeklyGoal = cleanNumber((req.body || {}).weekly_goal, { min: 0, max: 100 });
  if (weeklyGoal === undefined || weeklyGoal === null || !Number.isInteger(weeklyGoal)) {
    return res.status(400).json({ error: 'Obiettivo settimanale: intero tra 0 e 100.' });
  }
  db.prepare(`
    UPDATE job_settings SET weekly_goal = ?, updated_at = datetime('now') WHERE id = 1
  `).run(weeklyGoal);
  return res.json({ settings: db.prepare('SELECT * FROM job_settings WHERE id = 1').get() });
}

function createLearningDraft(req, res) {
  const topic = cleanText((req.body || {}).topic, 160);
  const skill = cleanText((req.body || {}).skill, 120);
  const label = topic || skill;
  if (!label || topic === null || skill === null) {
    return res.status(400).json({ error: 'Indica competenza o tema da trasformare in bozza.' });
  }
  const title = `Sto imparando ${label}: cosa voglio dimostrare, non solo studiare`;
  const body = [
    `Negli annunci che sto valutando, ${label} torna spesso.`,
    '',
    'Invece di limitarmi a un corso o a un certificato, voglio costruire un mini-progetto verificabile: problema reale, scelte tecniche, test e cosa si è rotto lungo la strada.',
    '',
    '[Aggiungi qui il progetto, il repository o l’esperimento concreto.]',
    '',
    'Per me la domanda utile non è “ho studiato questa tecnologia?”, ma “riesco a usarla per risolvere un problema e a spiegare i compromessi?”.'
  ].join('\n');
  const hashtags = ensureHashtags(
    ['#BuildInPublic', '#SoftwareDevelopment', '#CareerGrowth'],
    { topic: 'lavoro-developer', tone: 'educativa' }
  );

  const draftId = db.transaction(() => {
    db.prepare(`
      UPDATE post_drafts SET is_current = 0, updated_at = datetime('now')
      WHERE is_current = 1
        AND (status = 'pubblicata' OR linked_post_id IS NOT NULL OR feedback IS NOT NULL)
    `).run();
    db.prepare(`
      DELETE FROM post_drafts
      WHERE is_current = 1
        AND status != 'pubblicata' AND linked_post_id IS NULL AND feedback IS NULL
    `).run();
    const result = db.prepare(`
      INSERT INTO post_drafts (
        tone, topic, title, body, rationale, risk, mood_json, status, generator,
        hashtags_json, media_json, media_variant, generation_batch, is_current
      ) VALUES ('educativa', 'lavoro-developer', ?, ?, ?, ?, '{}', 'bozza',
        'lavoro-learning', ?, '{}', 0, ?, 1)
    `).run(
      title,
      body,
      `Tema collegato all’apprendimento dai rifiuti/annunci nel tab Lavoro: ${label}.`,
      'Personalizza con un progetto reale prima di pubblicare; non presentare come acquisita una competenza ancora in studio.',
      JSON.stringify(hashtags),
      `learning-${Date.now()}`
    );
    return result.lastInsertRowid;
  })();

  return res.status(201).json({
    draft_id: draftId,
    message: 'Bozza creata in Nuovi post. È modificabile e non è stata pubblicata automaticamente.'
  });
}

module.exports = {
  JOB_STATUSES,
  getJobs,
  searchPublicJobs,
  importJobs,
  parseListingText,
  createListing,
  updateListing,
  deleteListing,
  updateListingStatus,
  createCompany,
  updateCompany,
  deleteCompany,
  createContact,
  updateContact,
  deleteContact,
  updateCvMaster,
  generateCvForListing,
  updateCvVersion,
  markCvVersionUsed,
  deleteCvVersion,
  downloadCvPdf,
  createOffer,
  updateOffer,
  deleteOffer,
  updateJobSettings,
  createLearningDraft
};
