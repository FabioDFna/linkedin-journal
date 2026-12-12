// Annunci da API pubbliche senza chiave:
// - Arbeitnow Job Board API: lavori soprattutto europei, link alla fonte.
// - Himalayas Remote Jobs API: lavori remoti, applicationLink e attribuzione.
//
// Nessuno scraping LinkedIn/Indeed. Vengono inviate solo le parole chiave di
// ricerca scelte dall'utente; nessun CV, contatto o dato personale lascia il PC.
// LINKEDIN_JOURNAL_JOBS_PROVIDER=off disabilita le chiamate esterne.

const { normalizeText, dedupeKey } = require('./jobMatching');

function stripHtml(value, max = 12000) {
  return String(value || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim()
    .slice(0, max);
}

async function fetchJson(url, { fetchImpl = fetch, timeoutMs = 10000 } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      headers: {
        accept: 'application/json',
        'user-agent': 'LinkedInJournal/1.2 (local personal app)'
      },
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function queryTerms(query) {
  return normalizeText(query).split(' ').filter((term) => term.length >= 2);
}

function relevanceScore(listing, query) {
  const terms = queryTerms(query);
  if (!terms.length) return 1;
  const title = normalizeText(listing.title);
  const requirements = normalizeText(listing.requirements);
  const haystack = normalizeText([
    listing.title,
    listing.company_name,
    listing.location,
    listing.description,
    listing.requirements,
    listing.contract_type
  ].join(' '));
  const generic = new Set(['developer', 'engineer', 'software', 'web', 'full', 'stack']);
  const specific = terms.filter((term) => !generic.has(term));
  const containsTerm = (text, term) => ` ${text} `.includes(` ${term} `);
  let score = 0;
  for (const term of terms) {
    if (containsTerm(title, term)) score += generic.has(term) ? 2 : 8;
    else if (containsTerm(requirements, term)) score += generic.has(term) ? 1 : 5;
    else if (containsTerm(haystack, term)) score += generic.has(term) ? 1 : 3;
  }
  // Una ricerca "PHP developer" non deve importare ruoli Rust solo perché
  // contengono la parola developer. Nessun filtro geografico/contrattuale:
  // la pertinenza riguarda solo le parole chiave scelte dall'utente.
  if (specific.length && !specific.some((term) => containsTerm(haystack, term))) {
    return 0;
  }
  return score;
}

function isRelevant(listing, query) {
  return relevanceScore(listing, query) > 0;
}

function rankJobs(jobs, query, limit) {
  return jobs
    .map((job) => ({ job, score: relevanceScore(job, query) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score ||
      String(b.job.published_at || '').localeCompare(String(a.job.published_at || '')))
    .slice(0, limit)
    .map((item) => item.job);
}

function annualSalary(value, period) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return null;
  const multipliers = {
    hourly: 2080,
    weekly: 52,
    fortnightly: 26,
    monthly: 12,
    annual: 1
  };
  return Math.round(number * (multipliers[String(period || 'annual').toLowerCase()] || 1));
}

function normalizeArbeitnowJob(job) {
  const description = stripHtml(job.description);
  return {
    title: String(job.title || '').trim().slice(0, 240),
    company_name: String(job.company_name || '').trim().slice(0, 200),
    location: String(job.location || '').trim().slice(0, 200),
    work_mode: job.remote ? 'remoto' : '',
    contract_type: Array.isArray(job.job_types) ? job.job_types.join(', ').slice(0, 160) : '',
    seniority: Array.isArray(job.tags)
      ? job.tags.filter((tag) => /senior|junior|mid|lead/i.test(tag)).join(', ').slice(0, 120)
      : '',
    salary_min: null,
    salary_max: null,
    salary_currency: 'EUR',
    source: 'Arbeitnow',
    source_url: String(job.url || '').trim(),
    external_id: String(job.slug || ''),
    description,
    requirements: Array.isArray(job.tags) ? job.tags.join(', ').slice(0, 2000) : '',
    published_at: job.created_at
      ? new Date(Number(job.created_at) * 1000).toISOString()
      : null,
    expires_at: null,
    notes: 'Fonte: Arbeitnow Job Board API. Apri il link originale per candidarti.'
  };
}

function normalizeHimalayasJob(job) {
  const restrictions = Array.isArray(job.locationRestrictions)
    ? job.locationRestrictions.filter(Boolean)
    : [];
  const categories = [
    ...(Array.isArray(job.categories) ? job.categories : []),
    ...(Array.isArray(job.parentCategories) ? job.parentCategories : [])
  ];
  const seniority = Array.isArray(job.seniority)
    ? job.seniority.join(', ')
    : String(job.seniority || '');
  return {
    title: String(job.title || '').trim().slice(0, 240),
    company_name: String(job.companyName || '').trim().slice(0, 200),
    location: restrictions.length ? restrictions.join(', ').slice(0, 200) : 'Remoto / worldwide',
    work_mode: 'remoto',
    contract_type: String(job.employmentType || '').slice(0, 160),
    seniority: seniority.slice(0, 120),
    salary_min: annualSalary(job.minSalary, job.salaryPeriod),
    salary_max: annualSalary(job.maxSalary, job.salaryPeriod),
    salary_currency: String(job.currency || 'USD').slice(0, 8),
    source: 'Himalayas',
    source_url: String(job.applicationLink || job.guid || '').trim(),
    external_id: String(job.guid || ''),
    description: stripHtml(job.description || job.excerpt),
    requirements: [...new Set(categories)].join(', ').slice(0, 2000),
    published_at: job.pubDate
      ? new Date(Number(job.pubDate) * 1000).toISOString()
      : null,
    expires_at: job.expiryDate
      ? new Date(Number(job.expiryDate) * 1000).toISOString()
      : null,
    notes: 'Fonte: Himalayas Remote Jobs API. Link di candidatura e attribuzione Himalayas preservati.'
  };
}

async function fetchArbeitnowJobs(query, { fetchImpl = fetch } = {}) {
  const payload = await fetchJson('https://www.arbeitnow.com/api/job-board-api?page=1', { fetchImpl });
  const jobs = Array.isArray(payload.data) ? payload.data : [];
  return rankJobs(
    jobs.map(normalizeArbeitnowJob).filter((job) => job.title && job.source_url),
    query,
    40
  );
}

async function fetchHimalayasJobs(query, { fetchImpl = fetch } = {}) {
  const params = new URLSearchParams({ sort: 'recent', page: '1' });
  if (query) params.set('q', query);
  const payload = await fetchJson(`https://himalayas.app/jobs/api/search?${params}`, { fetchImpl });
  const jobs = Array.isArray(payload.jobs) ? payload.jobs : [];
  return rankJobs(
    jobs.map(normalizeHimalayasJob).filter((job) => job.title && job.source_url),
    query,
    20
  );
}

function dedupeJobs(jobs) {
  const byKey = new Map();
  for (const job of jobs) {
    const key = dedupeKey(job);
    if (!byKey.has(key)) byKey.set(key, job);
  }
  return [...byKey.values()];
}

async function fetchPublicJobs(query, { fetchImpl = fetch } = {}) {
  if (String(process.env.LINKEDIN_JOURNAL_JOBS_PROVIDER || 'auto').toLowerCase() === 'off') {
    return {
      jobs: [],
      sources: [],
      warning: 'Ricerca annunci esterni disabilitata (LINKEDIN_JOURNAL_JOBS_PROVIDER=off). Restano import manuale e annunci già salvati.'
    };
  }

  const results = await Promise.allSettled([
    fetchArbeitnowJobs(query, { fetchImpl }),
    fetchHimalayasJobs(query, { fetchImpl })
  ]);
  const sourceNames = ['Arbeitnow', 'Himalayas'];
  const jobs = dedupeJobs(results.flatMap((result) =>
    result.status === 'fulfilled' ? result.value : []
  ));
  const sources = results.map((result, index) => ({
    name: sourceNames[index],
    ok: result.status === 'fulfilled',
    count: result.status === 'fulfilled' ? result.value.length : 0,
    error: result.status === 'rejected' ? result.reason.message : null
  }));
  const failures = sources.filter((source) => !source.ok);

  return {
    jobs,
    sources,
    warning: jobs.length
      ? (failures.length
        ? `Una fonte non ha risposto (${failures.map((source) => source.name).join(', ')}): importati gli annunci dell’altra fonte.`
        : null)
      : 'Nessun annuncio recuperato dalle API pubbliche: restano quelli già salvati e l’inserimento manuale.'
  };
}

module.exports = {
  stripHtml,
  normalizeArbeitnowJob,
  normalizeHimalayasJob,
  fetchArbeitnowJobs,
  fetchHimalayasJobs,
  dedupeJobs,
  fetchPublicJobs
};
