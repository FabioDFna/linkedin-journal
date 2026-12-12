/* Tab Lavoro: annunci, pipeline, CV mirato PDF, statistiche e learning. */

const JOB_STATUS_LABELS = {
  da_valutare: 'Da valutare',
  da_candidare: 'Da candidare',
  inviata: 'Candidatura inviata',
  risposta: 'Risposta ricevuta',
  call: 'Call conoscitiva',
  colloquio_tecnico: 'Colloquio tecnico',
  colloquio_finale: 'Colloquio finale',
  offerta: 'Offerta',
  assunto: 'Assunto',
  rifiutata: 'Rifiutata',
  nessuna_risposta: 'Nessuna risposta',
  ritirata: 'Ritirata',
  scaduta: 'Scaduta / chiusa'
};
const JOB_MODE_LABELS = {
  remoto: 'Remoto',
  ibrido: 'Ibrido',
  presenza: 'Presenza'
};

const jobsSummaryPill = document.querySelector('#jobs-summary-pill');
const jobsKpis = document.querySelector('#jobs-kpis');
const jobsReminders = document.querySelector('#jobs-reminders');
const jobsSettingsForm = document.querySelector('#jobs-settings-form');
const jobsGoalProgress = document.querySelector('#jobs-goal-progress');
const jobsDailyChartCanvas = document.querySelector('#jobs-daily-chart');
const jobsChartEmpty = document.querySelector('#jobs-chart-empty');
const jobsFunnel = document.querySelector('#jobs-funnel');
const jobsBreakdowns = document.querySelector('#jobs-breakdowns');
const jobsSearchForm = document.querySelector('#jobs-search-form');
const jobsSearchResult = document.querySelector('#jobs-search-result');
const jobsParseForm = document.querySelector('#jobs-parse-form');
const jobsFiltersForm = document.querySelector('#jobs-filters-form');
const jobsListings = document.querySelector('#jobs-listings');
const jobsListingsEmpty = document.querySelector('#jobs-listings-empty');
const jobsListingsCount = document.querySelector('#jobs-listings-count');
const jobsListingForm = document.querySelector('#jobs-listing-form');
const jobsListingFormTitle = document.querySelector('#jobs-listing-form-title');
const jobsDetailPanel = document.querySelector('#jobs-detail-panel');
const jobsDetailTitle = document.querySelector('#jobs-detail-title');
const jobsDetail = document.querySelector('#jobs-detail');
const jobsPipeline = document.querySelector('#jobs-pipeline');
const jobsCvMasterForm = document.querySelector('#jobs-cv-master-form');
const jobsCompanyForm = document.querySelector('#jobs-company-form');
const jobsCompanies = document.querySelector('#jobs-companies');
const jobsContactForm = document.querySelector('#jobs-contact-form');
const jobsContacts = document.querySelector('#jobs-contacts');
const jobsOfferForm = document.querySelector('#jobs-offer-form');
const jobsOffers = document.querySelector('#jobs-offers');
const jobsLearning = document.querySelector('#jobs-learning');
const jobsFiltersSummary = document.querySelector('#jobs-filters-summary');
const jobsFiltersButton = document.querySelector('#jobs-filters-button');
const jobsCvMasterSummary = document.querySelector('#jobs-cv-master-summary');

function jobEl(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null) element.textContent = text;
  return element;
}

function jobButton(label, className, action, id) {
  const button = jobEl('button', className || 'button button-light', label);
  button.type = 'button';
  if (action) button.dataset.jobAction = action;
  if (id !== undefined) button.dataset.jobId = String(id);
  return button;
}

function jobDate(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value).slice(0, 10);
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit', month: 'short', year: 'numeric'
  }).format(date);
}

function jobDateInput(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value).slice(0, 10) : date.toISOString().slice(0, 10);
}

function jobMoney(value, currency = 'EUR') {
  if (value === null || value === undefined || value === '') return '—';
  try {
    return new Intl.NumberFormat('it-IT', {
      style: 'currency', currency: currency || 'EUR', maximumFractionDigits: 0
    }).format(Number(value));
  } catch {
    return `${formatNumber(value)} ${currency || ''}`.trim();
  }
}

function jobSalaryText(listing) {
  if (listing.salary_min === null && listing.salary_max === null) return 'RAL non dichiarata';
  if (listing.salary_min !== null && listing.salary_max !== null &&
      listing.salary_min !== listing.salary_max) {
    return `${jobMoney(listing.salary_min, listing.salary_currency)} – ${jobMoney(listing.salary_max, listing.salary_currency)}`;
  }
  return jobMoney(listing.salary_min ?? listing.salary_max, listing.salary_currency);
}

function jobFormPayload(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function setFormValues(form, values) {
  for (const [name, value] of Object.entries(values)) {
    const field = form.elements[name];
    if (field) field.value = value === null || value === undefined ? '' : value;
  }
}

function populateSelect(select, options, placeholder) {
  if (!select) return;
  const current = select.value;
  select.replaceChildren();
  if (placeholder !== undefined) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = placeholder;
    select.append(option);
  }
  for (const [value, label] of options) {
    const option = document.createElement('option');
    option.value = String(value);
    option.textContent = label;
    select.append(option);
  }
  if ([...select.options].some((option) => option.value === current)) {
    select.value = current;
  }
}

async function reloadJobs() {
  state.jobs = await requestJson('/api/jobs');
  renderJobs();
}

function renderJobsOverview() {
  const jobs = state.jobs;
  const stats = jobs.stats;
  jobsSummaryPill.textContent =
    `${stats.totals.listings} annunci · ${stats.totals.applications_total} candidature · ${jobs.reminders.length} promemoria`;
  const kpis = [
    ['Annunci salvati', stats.totals.listings, 'Da API, import o manuale'],
    ['Candidature oggi', stats.totals.applications_today, `${stats.totals.applications_week} questa settimana`],
    ['Candidature mese', stats.totals.applications_month, `${stats.totals.applications_total} totali`],
    ['Tasso risposta', stats.conversion.response_rate === null ? '—' : `${stats.conversion.response_rate}%`,
      stats.response_time_days.median === null
        ? 'Tempo risposta non ancora disponibile'
        : `Mediana risposta: ${stats.response_time_days.median} giorni`]
  ];
  jobsKpis.replaceChildren(...kpis.map(([label, value, note]) => {
    const card = jobEl('article', 'jobs-kpi');
    card.append(jobEl('span', '', label), jobEl('strong', '', String(value)), jobEl('small', '', note));
    return card;
  }));

  if (!jobs.reminders.length) {
    jobsReminders.replaceChildren(jobEl('p', 'jobs-empty-inline',
      'Nessun promemoria interno: scadenze, prossime azioni e follow-up compariranno qui.'));
  } else {
    jobsReminders.replaceChildren(...jobs.reminders.map((reminder) => {
      const item = jobEl('article', 'jobs-list-item');
      item.append(
        jobEl('strong', '', `${reminder.title}${reminder.company_name ? ` · ${reminder.company_name}` : ''}`),
        jobEl('p', '', `${jobDate(reminder.date)} — ${reminder.action}`)
      );
      const actions = jobEl('div', 'jobs-actions');
      actions.append(jobButton('Apri dettaglio', 'button button-light', 'detail', reminder.listing_id));
      item.append(actions);
      return item;
    }));
  }

  jobsSettingsForm.elements.weekly_goal.value = jobs.settings.weekly_goal;
  const goal = stats.weekly_goal;
  jobsGoalProgress.replaceChildren();
  const progress = jobEl('div', 'jobs-progress');
  const bar = jobEl('div', 'jobs-progress-bar');
  bar.style.width = `${goal.progress_pct || 0}%`;
  progress.append(bar);
  jobsGoalProgress.append(
    progress,
    jobEl('p', 'form-hint', goal.goal
      ? `${goal.applications} candidature questa settimana su obiettivo ${goal.goal}; restano ${goal.remaining}.`
      : `${goal.applications} candidature questa settimana; nessun obiettivo impostato.`)
  );

  const funnelRows = [
    ['Annunci valutati', stats.funnel.evaluated],
    ['Da candidare', stats.funnel.to_apply],
    ['Inviate', stats.funnel.applied],
    ['Risposte', stats.funnel.responses],
    ['Call', stats.funnel.calls],
    ['Colloqui', stats.funnel.interviews],
    ['Offerte', stats.funnel.offers],
    ['Assunzioni', stats.funnel.hired]
  ];
  const maxFunnel = Math.max(1, ...funnelRows.map((row) => row[1]));
  jobsFunnel.replaceChildren(...funnelRows.map(([label, value]) => {
    const row = jobEl('div', 'jobs-funnel-row');
    const track = jobEl('div', 'jobs-funnel-track');
    const barElement = jobEl('div', 'jobs-funnel-bar');
    barElement.style.width = `${Math.max(2, (value / maxFunnel) * 100)}%`;
    track.append(barElement);
    row.append(jobEl('span', '', label), track, jobEl('strong', '', String(value)));
    return row;
  }));
  const conversion = jobEl('p', 'form-hint',
    `Conversioni: risposta ${stats.conversion.response_rate ?? '—'}% · call ${stats.conversion.call_rate ?? '—'}% · colloquio ${stats.conversion.interview_rate ?? '—'}% · offerta ${stats.conversion.offer_rate ?? '—'}%.`);
  jobsFunnel.append(conversion);

  renderJobsChart();
  renderJobsBreakdowns();
}

function renderJobsChart() {
  const days = state.jobs.stats.last_30_days;
  const hasData = days.some((day) => day.applications > 0);
  jobsChartEmpty.hidden = hasData;
  jobsDailyChartCanvas.hidden = !hasData || !window.Chart;
  if (state.jobsChart) {
    state.jobsChart.destroy();
    state.jobsChart = null;
  }
  if (!hasData || !window.Chart) return;
  state.jobsChart = new window.Chart(jobsDailyChartCanvas, {
    type: 'bar',
    data: {
      labels: days.map((day) => jobDate(day.date)),
      datasets: [{
        label: 'Candidature inviate',
        data: days.map((day) => day.applications),
        backgroundColor: 'rgba(47, 120, 88, 0.72)',
        borderColor: '#225d43',
        borderWidth: 1,
        borderRadius: 4
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
      plugins: { legend: { display: false } }
    }
  });
}

function breakdownTable(title, rows) {
  const panel = jobEl('article', 'panel');
  const heading = jobEl('div', 'panel-heading');
  const headingText = jobEl('div');
  headingText.append(jobEl('p', 'eyebrow', 'STATISTICHE'), jobEl('h3', '', title));
  heading.append(headingText);
  panel.append(heading);
  if (!rows.length) {
    panel.append(jobEl('p', 'jobs-empty-inline', 'Nessun dato ancora.'));
    return panel;
  }
  const wrap = jobEl('div', 'jobs-table-wrap');
  const table = jobEl('table', 'jobs-table');
  const thead = document.createElement('thead');
  const headRow = document.createElement('tr');
  for (const label of ['Gruppo', 'Annunci', 'Inviate', 'Risposte', 'Call', 'Offerte', 'Risposta %']) {
    headRow.append(jobEl('th', '', label));
  }
  thead.append(headRow);
  const tbody = document.createElement('tbody');
  for (const row of rows.slice(0, 12)) {
    const tr = document.createElement('tr');
    for (const value of [row.label, row.total, row.applied, row.responses, row.calls, row.offers,
      row.response_rate === null ? '—' : `${row.response_rate}%`]) {
      tr.append(jobEl('td', '', String(value)));
    }
    tbody.append(tr);
  }
  table.append(thead, tbody);
  wrap.append(table);
  panel.append(wrap);
  return panel;
}

function renderJobsBreakdowns() {
  const stats = state.jobs.stats;
  jobsBreakdowns.replaceChildren(
    breakdownTable('Per fonte', stats.by_source),
    breakdownTable('Per ruolo / tecnologia', stats.by_role_technology),
    breakdownTable('Per sede / modalità', stats.by_location_mode),
    breakdownTable('Per contratto', stats.by_contract),
    breakdownTable('Motivi scarto / esito', stats.outcome_reasons)
  );
}

function filteredJobListings() {
  const filters = jobFormPayload(jobsFiltersForm);
  const includes = (value, needle) =>
    !needle || String(value || '').toLowerCase().includes(String(needle).toLowerCase());
  let listings = state.jobs.listings.filter((listing) => {
    const text = [listing.title, listing.company_name, listing.description, listing.requirements].join(' ');
    const technology = [listing.title, listing.requirements, listing.description,
      ...(listing.match.requested_skills || [])].join(' ');
    return includes(text, filters.text) &&
      includes(technology, filters.technology) &&
      includes(listing.location, filters.location) &&
      (!filters.work_mode || listing.work_mode === filters.work_mode) &&
      includes(listing.contract_type, filters.contract) &&
      (!filters.source || listing.source === filters.source) &&
      (!filters.status || listing.status === filters.status) &&
      (!filters.salary_min || (listing.salary_max ?? listing.salary_min ?? 0) >= Number(filters.salary_min)) &&
      (!filters.match_min || listing.match.score >= Number(filters.match_min)) &&
      (!filters.published_from || (listing.published_at &&
        listing.published_at.slice(0, 10) >= filters.published_from));
  });
  const sort = filters.sort || 'match';
  listings = [...listings].sort((a, b) => {
    if (sort === 'recent') return String(b.published_at || b.created_at).localeCompare(String(a.published_at || a.created_at));
    if (sort === 'salary') return (b.salary_max ?? b.salary_min ?? -1) - (a.salary_max ?? a.salary_min ?? -1);
    if (sort === 'deadline') return String(a.expires_at || '9999').localeCompare(String(b.expires_at || '9999'));
    if (sort === 'company') return String(a.company_name).localeCompare(String(b.company_name), 'it');
    return b.match.score - a.match.score;
  });
  return listings;
}

function statusSelect(current, className) {
  const select = document.createElement('select');
  select.className = className || '';
  select.setAttribute('aria-label', 'Stato candidatura');
  for (const [value, label] of Object.entries(JOB_STATUS_LABELS)) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    option.selected = value === current;
    select.append(option);
  }
  return select;
}

function renderJobsFiltersSummary() {
  if (!jobsFiltersSummary || !jobsFiltersForm) return;
  const labels = {
    text: 'Testo', technology: 'Tecnologia', location: 'Sede', work_mode: 'Modalità',
    contract: 'Contratto', source: 'Fonte', status: 'Stato', salary_min: 'Salario min.',
    match_min: 'Punteggio min.', published_from: 'Dal'
  };
  const active = [];
  for (const [name, label] of Object.entries(labels)) {
    const field = jobsFiltersForm.elements[name];
    if (!field || !field.value) continue;
    const value = field.tagName === 'SELECT' && field.selectedOptions[0]
      ? field.selectedOptions[0].textContent : field.value;
    active.push(`${label}: ${value}`);
  }
  const sort = jobsFiltersForm.elements.sort;
  const sortLabel = sort && sort.selectedOptions[0] ? sort.selectedOptions[0].textContent : '';
  jobsFiltersSummary.textContent = active.length
    ? `${active.length} filtri attivi: ${active.join(' · ')} · Ordine: ${sortLabel}`
    : `Nessun filtro attivo · Ordine: ${sortLabel}`;
  if (jobsFiltersButton) jobsFiltersButton.textContent = active.length ? `Filtri (${active.length})` : 'Filtri';
}

function renderJobListings() {
  renderJobsFiltersSummary();
  const listings = filteredJobListings();
  jobsListingsCount.textContent = `${listings.length} di ${state.jobs.listings.length} annunci`;
  jobsListingsEmpty.hidden = listings.length > 0;
  jobsListings.replaceChildren(...listings.map((listing) => {
    const card = jobEl('article', 'jobs-card');
    card.dataset.listingId = String(listing.id);
    const head = jobEl('div', 'jobs-card-head');
    const titleBox = jobEl('div');
    titleBox.append(jobEl('h4', '', listing.title));
    titleBox.append(jobEl('div', 'jobs-meta', [
      listing.company_name || 'Azienda non indicata',
      listing.location,
      JOB_MODE_LABELS[listing.work_mode],
      listing.contract_type,
      listing.seniority
    ].filter(Boolean).join(' · ')));
    titleBox.append(jobEl('div', 'jobs-meta',
      `${jobSalaryText(listing)} · Fonte: ${listing.source} · Pubblicato: ${jobDate(listing.published_at)} · Scadenza: ${jobDate(listing.expires_at)}`));
    const match = jobEl('div', 'jobs-match');
    match.append(jobEl('strong', '', String(listing.match.score)), jobEl('span', '', 'compatibilità'));
    head.append(titleBox, match);
    card.append(head);

    const badges = jobEl('div', 'jobs-badges');
    badges.append(jobEl('span', 'jobs-badge good', JOB_STATUS_LABELS[listing.status] || listing.status));
    for (const skill of listing.match.covered_skills || []) {
      badges.append(jobEl('span', 'jobs-badge good', `✓ ${skill}`));
    }
    for (const skill of listing.match.missing_skills || []) {
      badges.append(jobEl('span', 'jobs-badge warning', `Da verificare: ${skill}`));
    }
    for (const flag of listing.match.red_flags || []) {
      badges.append(jobEl('span', 'jobs-badge warning', flag));
    }
    card.append(badges);

    if (listing.description) {
      const description = jobEl('p', 'jobs-description',
        listing.description.length > 650
          ? `${listing.description.slice(0, 650).trim()}…`
          : listing.description);
      card.append(description);
    }

    const details = document.createElement('details');
    details.append(jobEl('summary', '', 'Perché questo punteggio'));
    const breakdown = jobEl('div', 'jobs-breakdown');
    for (const item of listing.match.breakdown) {
      const row = jobEl('div', 'jobs-breakdown-row');
      row.append(
        jobEl('strong', '', item.label),
        jobEl('span', '', `${item.score}/${item.max}`),
        jobEl('span', '', item.note)
      );
      breakdown.append(row);
    }
    details.append(breakdown);
    card.append(details);

    const actions = jobEl('div', 'jobs-actions');
    const select = statusSelect(listing.status, 'jobs-status-select');
    actions.append(select, jobButton('Aggiorna stato', 'button button-light', 'status', listing.id));
    actions.append(jobButton('Dettaglio / CV', 'button button-green', 'detail', listing.id));
    actions.append(jobButton('Modifica', 'button button-light', 'edit', listing.id));
    if (listing.source_url) {
      const link = jobEl('a', 'button button-light', 'Apri annuncio originale ↗');
      link.href = listing.source_url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      actions.append(link);
    }
    actions.append(jobButton('Elimina', 'button button-danger', 'delete', listing.id));
    card.append(actions);
    return card;
  }));
}

function fillListingForm(listing, trigger) {
  setFormValues(jobsListingForm, {
    id: listing.id || '',
    title: listing.title || '',
    company_name: listing.company_name || '',
    location: listing.location || '',
    work_mode: listing.work_mode || '',
    contract_type: listing.contract_type || '',
    seniority: listing.seniority || '',
    salary_min: listing.salary_min ?? '',
    salary_max: listing.salary_max ?? '',
    salary_currency: listing.salary_currency || 'EUR',
    source: listing.source || 'Manuale',
    source_url: listing.source_url || '',
    published_at: jobDateInput(listing.published_at),
    expires_at: jobDateInput(listing.expires_at),
    status: listing.status || 'da_valutare',
    channel: listing.channel || '',
    description: listing.description || '',
    requirements: listing.requirements || '',
    outcome_reason: listing.outcome_reason || '',
    next_action: listing.next_action || '',
    next_action_at: jobDateInput(listing.next_action_at),
    notes: listing.notes || ''
  });
  jobsListingFormTitle.textContent = listing.id
    ? `Modifica: ${listing.title}`
    : 'Nuovo annuncio manuale';
  window.openAppModal('jobs-listing-modal', trigger);
}

function resetListingForm() {
  jobsListingForm.reset();
  jobsListingForm.elements.id.value = '';
  jobsListingForm.elements.salary_currency.value = 'EUR';
  jobsListingForm.elements.source.value = 'Manuale';
  jobsListingForm.elements.status.value = 'da_valutare';
  jobsListingFormTitle.textContent = 'Nuovo annuncio manuale';
}

function renderJobDetail() {
  const listing = state.jobs.listings.find((item) => item.id === state.jobsSelectedId);
  if (!listing) {
    jobsDetail.replaceChildren();
    if (jobsDetailPanel.open) window.closeAppModal(jobsDetailPanel, { force: true });
    return;
  }
  jobsDetailTitle.textContent = `${listing.title}${listing.company_name ? ` · ${listing.company_name}` : ''}`;
  const grid = jobEl('div', 'jobs-detail-grid');

  const pipelineBox = jobEl('section', 'jobs-detail-box');
  pipelineBox.append(jobEl('h4', '', 'Pipeline e prossima azione'));
  pipelineBox.append(jobEl('p', 'jobs-meta',
    `Stato: ${JOB_STATUS_LABELS[listing.status]} · Inviata: ${jobDate(listing.applied_at)} · Risposta: ${jobDate(listing.response_at)} · Canale: ${listing.channel || '—'}`));
  const statusForm = jobEl('form', 'ideas-form');
  statusForm.id = 'jobs-detail-status-form';
  const statusLabel = jobEl('label', 'field');
  statusLabel.append(jobEl('span', '', 'Nuovo stato'), statusSelect(listing.status));
  statusLabel.querySelector('select').name = 'status';
  const channelLabel = jobEl('label', 'field');
  channelLabel.append(jobEl('span', '', 'Canale'));
  const channelInput = document.createElement('input');
  channelInput.name = 'channel';
  channelInput.value = listing.channel || '';
  channelInput.maxLength = 160;
  channelLabel.append(channelInput);
  const notesLabel = jobEl('label', 'field');
  notesLabel.append(jobEl('span', '', 'Motivo esito / note evento'));
  const notesInput = document.createElement('textarea');
  notesInput.name = 'notes';
  notesInput.rows = 3;
  notesInput.maxLength = 1000;
  notesInput.value = listing.outcome_reason || '';
  notesLabel.append(notesInput);
  const nextLabel = jobEl('label', 'field');
  nextLabel.append(jobEl('span', '', 'Prossima azione'));
  const nextInput = document.createElement('input');
  nextInput.name = 'next_action';
  nextInput.value = listing.next_action || '';
  nextInput.maxLength = 500;
  nextLabel.append(nextInput);
  const nextDateLabel = jobEl('label', 'field');
  nextDateLabel.append(jobEl('span', '', 'Data prossima azione'));
  const nextDateInput = document.createElement('input');
  nextDateInput.type = 'date';
  nextDateInput.name = 'next_action_at';
  nextDateInput.value = jobDateInput(listing.next_action_at);
  nextDateLabel.append(nextDateInput);
  const submit = jobEl('button', 'button button-green', 'Registra cambio stato');
  submit.type = 'submit';
  statusForm.append(statusLabel, channelLabel, notesLabel, nextLabel, nextDateLabel, submit);
  pipelineBox.append(statusForm);

  const eventsTitle = jobEl('h4', '', 'Eventi');
  pipelineBox.append(eventsTitle);
  if (!listing.events.length) {
    pipelineBox.append(jobEl('p', 'jobs-empty-inline', 'Nessun evento registrato.'));
  } else {
    const events = jobEl('div', 'jobs-list');
    for (const event of listing.events) {
      const item = jobEl('article', 'jobs-list-item');
      item.append(
        jobEl('strong', '', `${jobDate(event.event_at)} · ${JOB_STATUS_LABELS[event.status_to] || event.event_type}`),
        jobEl('p', '', event.notes || '—')
      );
      events.append(item);
    }
    pipelineBox.append(events);
  }

  const cvBox = jobEl('section', 'jobs-detail-box');
  cvBox.append(jobEl('h4', '', 'CV mirato, lettera e messaggio recruiter'));
  cvBox.append(jobEl('p', 'form-hint',
    state.jobs.ai_provider_configured
      ? 'Provider AI configurato: può rifinire i testi, senza aggiungere competenze o esperienze. Fallback locale in caso di errore.'
      : 'Generatore locale deterministico. Nessuna competenza inventata; i gap vengono segnalati.'));
  const generateButton = jobButton('Genera nuova versione CV', 'button button-green', 'generate-cv', listing.id);
  cvBox.append(generateButton);
  if (!listing.cv_versions.length) {
    cvBox.append(jobEl('p', 'jobs-empty-inline', 'Nessuna versione CV per questo annuncio.'));
  }
  for (const version of listing.cv_versions) {
    cvBox.append(renderCvVersion(version));
  }

  const contactsBox = jobEl('section', 'jobs-detail-box');
  contactsBox.append(jobEl('h4', '', 'Contatti collegati'));
  if (!listing.contacts.length) {
    contactsBox.append(jobEl('p', 'jobs-empty-inline', 'Nessun contatto collegato a questa candidatura.'));
  } else {
    for (const contact of listing.contacts) {
      contactsBox.append(jobEl('p', 'jobs-meta',
        `${contact.name}${contact.role ? ` · ${contact.role}` : ''}${contact.email ? ` · ${contact.email}` : ''}`));
    }
  }

  const offersBox = jobEl('section', 'jobs-detail-box');
  offersBox.append(jobEl('h4', '', 'Offerte collegate'));
  if (!listing.offers.length) {
    offersBox.append(jobEl('p', 'jobs-empty-inline', 'Nessuna offerta registrata.'));
  } else {
    for (const offer of listing.offers) {
      offersBox.append(jobEl('p', 'jobs-meta',
        `RAL ${jobMoney(offer.ral)} · ${offer.contract_type || 'contratto non indicato'} · punteggio confronto ${offer.comparison_score ?? '—'}/100`));
    }
  }

  grid.append(pipelineBox, cvBox, contactsBox, offersBox);
  jobsDetail.replaceChildren(grid);
}

function labeledTextarea(label, name, value, rows, maxLength) {
  const wrapper = jobEl('label', 'field');
  wrapper.append(jobEl('span', '', label));
  const textarea = document.createElement('textarea');
  textarea.name = name;
  textarea.value = value || '';
  textarea.rows = rows;
  if (maxLength) textarea.maxLength = maxLength;
  wrapper.append(textarea);
  return wrapper;
}

function renderCvVersion(version) {
  const card = jobEl('article', 'jobs-cv-version');
  card.dataset.cvVersionId = String(version.id);
  card.append(jobEl('strong', '',
    `${version.title}${version.is_used ? ' · VERSIONE USATA/INVIATA' : ''}`));
  card.append(jobEl('p', 'jobs-meta',
    `${version.generator === 'ai' ? 'Provider AI' : 'Generatore locale'} · ${jobDate(version.created_at)}`));
  if (version.warning) card.append(jobEl('p', 'jobs-message', version.warning));
  card.append(jobEl('p', 'jobs-meta',
    `Keyword coperte: ${(version.covered_keywords || []).join(', ') || 'nessuna riconosciuta'} · Mancanti: ${(version.missing_keywords || []).join(', ') || 'nessuna'}`));

  const form = jobEl('form', 'ideas-form jobs-cv-version-form');
  const titleLabel = jobEl('label', 'field');
  titleLabel.append(jobEl('span', '', 'Titolo versione'));
  const titleInput = document.createElement('input');
  titleInput.name = 'title';
  titleInput.value = version.title;
  titleInput.maxLength = 300;
  titleLabel.append(titleInput);
  const headlineLabel = jobEl('label', 'field');
  headlineLabel.append(jobEl('span', '', 'Headline CV'));
  const headlineInput = document.createElement('input');
  headlineInput.name = 'headline';
  headlineInput.value = version.headline;
  headlineInput.maxLength = 240;
  headlineLabel.append(headlineInput);
  form.append(
    titleLabel,
    headlineLabel,
    labeledTextarea('Sommario', 'summary', version.summary, 4, 3000),
    labeledTextarea('Competenze (virgola)', 'skills', (version.skills || []).join(', '), 3),
    labeledTextarea('Lettera di presentazione', 'cover_letter', version.cover_letter, 9, 8000),
    labeledTextarea('Messaggio recruiter', 'recruiter_message', version.recruiter_message, 4, 2000)
  );
  const actions = jobEl('div', 'jobs-actions');
  const save = jobEl('button', 'button button-green', 'Salva versione');
  save.type = 'submit';
  actions.append(
    save,
    jobButton('Scarica PDF', 'button button-light', 'download-cv', version.id),
    jobButton(version.is_used ? 'Già segnata come usata' : 'Segna come usata/inviata',
      'button button-light', 'use-cv', version.id),
    jobButton('Copia lettera', 'button button-light', 'copy-cover', version.id),
    jobButton('Copia messaggio', 'button button-light', 'copy-recruiter', version.id),
    jobButton('Elimina versione', 'button button-danger', 'delete-cv', version.id)
  );
  form.append(actions);
  card.append(form);
  return card;
}

function renderJobPipeline() {
  jobsPipeline.replaceChildren(...Object.entries(JOB_STATUS_LABELS).map(([status, label]) => {
    const column = jobEl('section', 'jobs-pipeline-column');
    const listings = state.jobs.listings.filter((listing) => listing.status === status);
    column.append(jobEl('h4', '', `${label} (${listings.length})`));
    if (!listings.length) {
      column.append(jobEl('p', 'jobs-empty-inline', '—'));
    }
    for (const listing of listings) {
      const item = jobButton('', 'jobs-pipeline-item', 'detail', listing.id);
      item.append(
        jobEl('strong', '', listing.title),
        jobEl('span', '', `${listing.company_name || 'Azienda non indicata'} · match ${listing.match.score}`)
      );
      column.append(item);
    }
    return column;
  }));
}

function experiencesToText(experiences) {
  return (experiences || []).map((experience) => [
    [experience.title, experience.company, experience.location, experience.period]
      .filter(Boolean).join(' | '),
    ...(experience.bullets || []).map((bullet) => `- ${bullet}`)
  ].join('\n')).join('\n\n');
}

function textToExperiences(text) {
  return String(text || '').split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean)
    .map((block) => {
      const lines = block.split('\n').map((line) => line.trim()).filter(Boolean);
      const [title = '', company = '', location = '', period = ''] =
        (lines[0] || '').split('|').map((part) => part.trim());
      return {
        title,
        company,
        location,
        period,
        bullets: lines.slice(1).map((line) => line.replace(/^[-•]\s*/, '').trim()).filter(Boolean)
      };
    });
}

function educationToText(education) {
  return (education || []).map((item) =>
    [item.title, item.institution, item.period].filter(Boolean).join(' | ')
  ).join('\n');
}

function textToEducation(text) {
  return String(text || '').split('\n').map((line) => line.trim()).filter(Boolean)
    .map((line) => {
      const [title = '', institution = '', period = ''] =
        line.split('|').map((part) => part.trim());
      return { title, institution, period };
    });
}

function languagesToText(languages) {
  return (languages || []).map((item) =>
    [item.language, item.level].filter(Boolean).join(' | ')
  ).join('\n');
}

function textToLanguages(text) {
  return String(text || '').split('\n').map((line) => line.trim()).filter(Boolean)
    .map((line) => {
      const [language = '', level = ''] = line.split('|').map((part) => part.trim());
      return { language, level };
    });
}

function renderCvMaster() {
  const master = state.jobs.cv_master;
  if (jobsCvMasterSummary) {
    jobsCvMasterSummary.textContent =
      `${master.full_name} · ${master.headline} · ${(master.skills || []).length} competenze · ` +
      `${(master.experiences || []).length} esperienze`;
  }
  setFormValues(jobsCvMasterForm, {
    full_name: master.full_name,
    headline: master.headline,
    email: master.email,
    phone: master.phone,
    location: master.location,
    linkedin_url: master.linkedin_url,
    github_url: master.github_url,
    website: master.website,
    summary: master.summary,
    skills: (master.skills || []).join(', '),
    experiences: experiencesToText(master.experiences),
    education: educationToText(master.education),
    languages: languagesToText(master.languages)
  });
}

function renderCompaniesAndContacts() {
  if (!state.jobs.companies.length) {
    jobsCompanies.replaceChildren(jobEl('p', 'jobs-empty-inline',
      'Nessuna azienda salvata: verrà creata anche automaticamente dagli annunci.'));
  } else {
    jobsCompanies.replaceChildren(...state.jobs.companies.map((company) => {
      const item = jobEl('article', 'jobs-list-item');
      item.append(
        jobEl('strong', '', company.name),
        jobEl('p', '', [company.location, company.sector, company.size,
          `${company.listings_count} annunci`, `${company.contacts_count} contatti`]
          .filter(Boolean).join(' · ')),
        jobEl('p', '', company.notes || '')
      );
      const actions = jobEl('div', 'jobs-actions');
      actions.append(
        jobButton('Modifica', 'button button-light', 'edit-company', company.id),
        jobButton('Elimina', 'button button-danger', 'delete-company', company.id)
      );
      if (company.website) {
        const link = jobEl('a', 'button button-light', 'Sito ↗');
        link.href = company.website;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        actions.append(link);
      }
      item.append(actions);
      return item;
    }));
  }

  if (!state.jobs.contacts.length) {
    jobsContacts.replaceChildren(jobEl('p', 'jobs-empty-inline', 'Nessun contatto salvato.'));
  } else {
    jobsContacts.replaceChildren(...state.jobs.contacts.map((contact) => {
      const item = jobEl('article', 'jobs-list-item');
      item.append(
        jobEl('strong', '', contact.name),
        jobEl('p', '', [contact.role, contact.company_name, contact.listing_title,
          contact.email, contact.last_contact_at ? `Ultimo contatto ${jobDate(contact.last_contact_at)}` : '']
          .filter(Boolean).join(' · ')),
        jobEl('p', '', contact.notes || '')
      );
      const actions = jobEl('div', 'jobs-actions');
      actions.append(
        jobButton('Modifica', 'button button-light', 'edit-contact', contact.id),
        jobButton('Elimina', 'button button-danger', 'delete-contact', contact.id)
      );
      if (contact.linkedin_url) {
        const link = jobEl('a', 'button button-light', 'LinkedIn ↗');
        link.href = contact.linkedin_url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        actions.append(link);
      }
      item.append(actions);
      return item;
    }));
  }
}

function renderOffers() {
  if (!state.jobs.offers.length) {
    jobsOffers.replaceChildren(jobEl('p', 'jobs-empty-inline',
      'Nessuna offerta ancora: quando arriverà, potrai confrontarla qui.'));
    return;
  }
  const wrap = jobEl('div', 'jobs-table-wrap');
  const table = jobEl('table', 'jobs-table');
  const thead = document.createElement('thead');
  const head = document.createElement('tr');
  for (const label of ['Candidatura', 'RAL', 'Contratto', 'Sede', 'Presenza', 'Benefit', 'Decisione entro', 'Punteggio', 'Azioni']) {
    head.append(jobEl('th', '', label));
  }
  thead.append(head);
  const tbody = document.createElement('tbody');
  for (const offer of state.jobs.offers) {
    const row = document.createElement('tr');
    const values = [
      `${offer.listing_title}${offer.company_name ? ` · ${offer.company_name}` : ''}`,
      jobMoney(offer.ral),
      offer.contract_type || '—',
      offer.location || '—',
      offer.presence_days === null ? '—' : `${offer.presence_days} gg/sett.`,
      offer.benefits || '—',
      jobDate(offer.decision_deadline),
      offer.comparison_score === null ? '—' : `${offer.comparison_score}/100`
    ];
    for (const value of values) row.append(jobEl('td', '', String(value)));
    const actionsCell = document.createElement('td');
    const actions = jobEl('div', 'jobs-actions');
    actions.append(
      jobButton('Modifica', 'button button-light', 'edit-offer', offer.id),
      jobButton('Elimina', 'button button-danger', 'delete-offer', offer.id)
    );
    actionsCell.append(actions);
    row.append(actionsCell);
    tbody.append(row);
  }
  table.append(thead, tbody);
  wrap.append(table);
  jobsOffers.replaceChildren(wrap);
}

function renderLearning() {
  const topics = state.jobs.learning.topics || [];
  if (!topics.length) {
    jobsLearning.replaceChildren(jobEl('p', 'jobs-empty-inline',
      'Ancora nessun gap ricorrente: importa o inserisci annunci e registra gli esiti per far emergere pattern utili.'));
    return;
  }
  jobsLearning.replaceChildren(...topics.map((topic) => {
    const card = jobEl('article', 'jobs-learning-card');
    card.append(
      jobEl('h4', '', topic.skill),
      jobEl('p', '', `Richiesta in ${topic.total} annunci; ${topic.negative} con esito negativo/nessuna risposta; priorità ${topic.priority_score}.`),
      jobEl('p', '', topic.suggestion),
      jobEl('p', '', topic.caveat)
    );
    if (topic.examples.length) {
      card.append(jobEl('p', '', `Esempi: ${topic.examples.map((example) =>
        `${example.title}${example.company_name ? ` (${example.company_name})` : ''}`).join('; ')}`));
    }
    const actions = jobEl('div', 'jobs-actions');
    const button = jobButton('Crea bozza in Nuovi post', 'button button-green', 'learning-draft');
    button.dataset.skill = topic.skill;
    actions.append(button);
    card.append(actions);
    return card;
  }));
}

function populateJobSelects() {
  const statusOptions = Object.entries(JOB_STATUS_LABELS);
  populateSelect(jobsFiltersForm.elements.status, statusOptions, 'Tutti');
  populateSelect(jobsListingForm.elements.status, statusOptions);
  const sources = [...new Set(state.jobs.listings.map((listing) => listing.source).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'it'));
  populateSelect(jobsFiltersForm.elements.source, sources.map((source) => [source, source]), 'Tutte');
  populateSelect(jobsContactForm.elements.company_id,
    state.jobs.companies.map((company) => [company.id, company.name]), 'Nessuna');
  const listingOptions = state.jobs.listings.map((listing) => [
    listing.id,
    `${listing.title}${listing.company_name ? ` · ${listing.company_name}` : ''}`
  ]);
  populateSelect(jobsContactForm.elements.listing_id, listingOptions, 'Nessuno');
  populateSelect(jobsOfferForm.elements.listing_id, listingOptions, 'Seleziona candidatura');
}

function renderJobs() {
  if (!state.jobs) return;
  populateJobSelects();
  renderJobsOverview();
  renderJobListings();
  renderJobDetail();
  renderJobPipeline();
  renderCvMaster();
  renderCompaniesAndContacts();
  renderOffers();
  renderLearning();
}

async function downloadCvPdf(versionId) {
  const url = `/api/jobs/cv-versions/${versionId}/pdf`;
  let blob;
  if (isDesktopApp && window.linkedinJournalDesktop.requestBinary) {
    const result = await window.linkedinJournalDesktop.requestBinary(url);
    if (!result.ok) throw new Error('Download PDF non riuscito.');
    blob = result.blob;
  } else {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Download PDF non riuscito.');
    blob = await response.blob();
  }
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = 'CV-mirato.pdf';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

async function copyJobText(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(message);
  } catch {
    showToast('Copia automatica non riuscita: seleziona il testo e usa Ctrl+C.', true);
  }
}

jobsSettingsForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await requestJson('/api/jobs/settings', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ weekly_goal: Number(jobsSettingsForm.elements.weekly_goal.value) })
    });
    await reloadJobs();
    window.closeAppModal('jobs-settings-modal', { force: true });
    showToast('Obiettivo settimanale salvato.');
  } catch (error) {
    if (!window.showModalError(jobsSettingsForm, error.message)) showToast(error.message, true);
  }
});

jobsSearchForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = jobsSearchForm.querySelector('button[type="submit"]');
  button.disabled = true;
  jobsSearchResult.textContent = 'Ricerca in corso su Arbeitnow e Himalayas…';
  try {
    const result = await requestJson('/api/jobs/search', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: jobsSearchForm.elements.query.value })
    });
    await reloadJobs();
    jobsSearchResult.textContent =
      `${result.imported} nuovi annunci importati, ${result.duplicates} duplicati ignorati. ` +
      result.sources.map((source) => `${source.name}: ${source.ok ? source.count : 'non disponibile'}`).join(' · ') +
      (result.warning ? ` ${result.warning}` : '');
    window.closeAppModal('jobs-search-modal', { force: true });
    showToast(result.warning || 'Annunci aggiornati dalle API pubbliche.');
  } catch (error) {
    jobsSearchResult.textContent = error.message;
    if (!window.showModalError(jobsSearchForm, error.message)) showToast(error.message, true);
  } finally {
    button.disabled = false;
  }
});

jobsParseForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const payload = jobFormPayload(jobsParseForm);
    const result = await requestJson('/api/jobs/parse', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    });
    window.closeAppModal('jobs-parse-modal', { force: true });
    resetListingForm();
    fillListingForm(result.listing);
    showToast(`Bozza annuncio compilata. Competenze rilevate: ${(result.listing.detected_skills || []).join(', ') || 'nessuna'}. Verifica prima di salvare.`);
  } catch (error) {
    if (!window.showModalError(jobsParseForm, error.message)) showToast(error.message, true);
  }
});

jobsFiltersForm.addEventListener('input', renderJobListings);
jobsFiltersForm.addEventListener('change', renderJobListings);
jobsFiltersForm.addEventListener('reset', () => {
  window.setTimeout(renderJobListings, 0);
});

jobsListingForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const payload = jobFormPayload(jobsListingForm);
  const id = payload.id;
  delete payload.id;
  for (const field of ['salary_min', 'salary_max']) {
    payload[field] = payload[field] === '' ? null : Number(payload[field]);
  }
  try {
    const result = await requestJson(id ? `/api/jobs/listings/${id}` : '/api/jobs/listings', {
      method: id ? 'PUT' : 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    });
    state.jobsSelectedId = result.listing.id;
    await reloadJobs();
    resetListingForm();
    window.closeAppModal('jobs-listing-modal', { force: true });
    showToast(result.message || 'Annuncio salvato.');
  } catch (error) {
    if (!window.showModalError(jobsListingForm, error.message)) showToast(error.message, true);
  }
});

document.querySelector('#jobs-listing-reset').addEventListener('click', () => window.closeAppModal('jobs-listing-modal'));

jobsCvMasterForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const payload = jobFormPayload(jobsCvMasterForm);
  payload.skills = payload.skills.split(',').map((skill) => skill.trim()).filter(Boolean);
  payload.experiences = textToExperiences(payload.experiences);
  payload.education = textToEducation(payload.education);
  payload.languages = textToLanguages(payload.languages);
  try {
    await requestJson('/api/jobs/cv-master', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    });
    await reloadJobs();
    window.closeAppModal('jobs-cv-master-modal', { force: true });
    showToast('CV master salvato localmente.');
  } catch (error) {
    if (!window.showModalError(jobsCvMasterForm, error.message)) showToast(error.message, true);
  }
});

jobsCompanyForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const payload = jobFormPayload(jobsCompanyForm);
  const id = payload.id;
  delete payload.id;
  try {
    await requestJson(id ? `/api/jobs/companies/${id}` : '/api/jobs/companies', {
      method: id ? 'PUT' : 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    });
    jobsCompanyForm.reset();
    jobsCompanyForm.elements.id.value = '';
    document.querySelector('#jobs-company-form-title').textContent = 'Nuova azienda';
    await reloadJobs();
    window.closeAppModal('jobs-company-modal', { force: true });
    showToast('Scheda azienda salvata.');
  } catch (error) {
    if (!window.showModalError(jobsCompanyForm, error.message)) showToast(error.message, true);
  }
});
document.querySelector('#jobs-company-reset').addEventListener('click', () => window.closeAppModal('jobs-company-modal'));

jobsContactForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const payload = jobFormPayload(jobsContactForm);
  const id = payload.id;
  delete payload.id;
  payload.company_id = payload.company_id === '' ? null : Number(payload.company_id);
  payload.listing_id = payload.listing_id === '' ? null : Number(payload.listing_id);
  payload.last_contact_at = payload.last_contact_at || null;
  try {
    await requestJson(id ? `/api/jobs/contacts/${id}` : '/api/jobs/contacts', {
      method: id ? 'PUT' : 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    });
    jobsContactForm.reset();
    jobsContactForm.elements.id.value = '';
    document.querySelector('#jobs-contact-form-title').textContent = 'Nuovo contatto';
    await reloadJobs();
    window.closeAppModal('jobs-contact-modal', { force: true });
    showToast('Contatto salvato localmente.');
  } catch (error) {
    if (!window.showModalError(jobsContactForm, error.message)) showToast(error.message, true);
  }
});
document.querySelector('#jobs-contact-reset').addEventListener('click', () => window.closeAppModal('jobs-contact-modal'));

jobsOfferForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const raw = jobFormPayload(jobsOfferForm);
  const id = raw.id;
  const payload = {
    listing_id: Number(raw.listing_id),
    ral: raw.ral === '' ? null : Number(raw.ral),
    contract_type: raw.contract_type,
    location: raw.location,
    presence_days: raw.presence_days === '' ? null : Number(raw.presence_days),
    benefits: raw.benefits,
    start_date: raw.start_date || null,
    decision_deadline: raw.decision_deadline || null,
    notes: raw.notes,
    scores: {}
  };
  for (const key of ['salary', 'growth', 'location', 'work_life', 'stability']) {
    const value = raw[`score_${key}`];
    if (value !== '') payload.scores[key] = Number(value);
  }
  try {
    await requestJson(id ? `/api/jobs/offers/${id}` : '/api/jobs/offers', {
      method: id ? 'PUT' : 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    });
    jobsOfferForm.reset();
    jobsOfferForm.elements.id.value = '';
    document.querySelector('#jobs-offer-form-title').textContent = 'Nuova offerta';
    await reloadJobs();
    window.closeAppModal('jobs-offer-modal', { force: true });
    showToast('Offerta salvata e confronto aggiornato.');
  } catch (error) {
    if (!window.showModalError(jobsOfferForm, error.message)) showToast(error.message, true);
  }
});
document.querySelector('#jobs-offer-reset').addEventListener('click', () => window.closeAppModal('jobs-offer-modal'));

document.querySelector('#jobs-new-listing-button').addEventListener('click', (event) => {
  resetListingForm();
  window.openAppModal('jobs-listing-modal', event.currentTarget);
});
document.querySelector('#jobs-new-company-button').addEventListener('click', (event) => {
  jobsCompanyForm.reset();
  jobsCompanyForm.elements.id.value = '';
  document.querySelector('#jobs-company-form-title').textContent = 'Nuova azienda';
  window.openAppModal('jobs-company-modal', event.currentTarget);
});
document.querySelector('#jobs-new-contact-button').addEventListener('click', (event) => {
  jobsContactForm.reset();
  jobsContactForm.elements.id.value = '';
  document.querySelector('#jobs-contact-form-title').textContent = 'Nuovo contatto';
  window.openAppModal('jobs-contact-modal', event.currentTarget);
});
document.querySelector('#jobs-new-offer-button').addEventListener('click', (event) => {
  jobsOfferForm.reset();
  jobsOfferForm.elements.id.value = '';
  document.querySelector('#jobs-offer-form-title').textContent = 'Nuova offerta';
  window.openAppModal('jobs-offer-modal', event.currentTarget);
});

document.querySelector('#panel-lavoro').addEventListener('submit', async (event) => {
  const form = event.target;
  if (form.id === 'jobs-detail-status-form') {
    event.preventDefault();
    const payload = jobFormPayload(form);
    payload.next_action_at = payload.next_action_at || null;
    try {
      await requestJson(`/api/jobs/listings/${state.jobsSelectedId}/status`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload)
      });
      await reloadJobs();
      showToast('Stato candidatura registrato con evento datato.');
    } catch (error) {
      if (!window.showModalError(form, error.message)) showToast(error.message, true);
    }
  }
  if (form.classList.contains('jobs-cv-version-form')) {
    event.preventDefault();
    const card = form.closest('.jobs-cv-version');
    const versionId = card.dataset.cvVersionId;
    const listing = state.jobs.listings.find((item) => item.id === state.jobsSelectedId);
    const existing = listing.cv_versions.find((version) => String(version.id) === versionId);
    const payload = jobFormPayload(form);
    payload.skills = payload.skills.split(',').map((skill) => skill.trim()).filter(Boolean);
    payload.experiences = existing.experiences;
    payload.education = existing.education;
    payload.languages = existing.languages;
    try {
      await requestJson(`/api/jobs/cv-versions/${versionId}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload)
      });
      await reloadJobs();
      showToast('Versione CV salvata.');
    } catch (error) {
      if (!window.showModalError(form, error.message)) showToast(error.message, true);
    }
  }
});

document.querySelector('#panel-lavoro').addEventListener('click', async (event) => {
  const button = event.target instanceof Element
    ? event.target.closest('button[data-job-action]')
    : null;
  if (!button) return;
  const action = button.dataset.jobAction;
  const id = Number(button.dataset.jobId);
  const listing = state.jobs.listings.find((item) => item.id === id);

  try {
    if (action === 'detail') {
      state.jobsSelectedId = id;
      renderJobDetail();
      window.openAppModal(jobsDetailPanel, button);
      return;
    }
    if (action === 'edit' && listing) {
      fillListingForm(listing, button);
      return;
    }
    if (action === 'status' && listing) {
      const card = button.closest('.jobs-card');
      const status = card.querySelector('.jobs-status-select').value;
      await requestJson(`/api/jobs/listings/${id}/status`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status })
      });
      await reloadJobs();
      showToast('Stato aggiornato nella pipeline.');
      return;
    }
    if (action === 'delete') {
      if (!window.confirm('Eliminare annuncio, eventi, versioni CV e offerte collegate?')) return;
      await requestJson(`/api/jobs/listings/${id}`, { method: 'DELETE' });
      if (state.jobsSelectedId === id) state.jobsSelectedId = null;
      await reloadJobs();
      showToast('Annuncio eliminato.');
      return;
    }
    if (action === 'generate-cv') {
      button.disabled = true;
      const result = await requestJson(`/api/jobs/listings/${id}/cv/generate`, { method: 'POST' });
      await reloadJobs();
      showToast(result.warning || 'CV mirato generato: controlla gap, lettera e messaggio prima di usarlo.');
      return;
    }
    if (action === 'download-cv') {
      await downloadCvPdf(id);
      showToast('PDF CV scaricato.');
      return;
    }
    if (action === 'use-cv') {
      await requestJson(`/api/jobs/cv-versions/${id}/use`, { method: 'POST' });
      await reloadJobs();
      showToast('Versione CV segnata come usata/inviata.');
      return;
    }
    if (action === 'delete-cv') {
      if (!window.confirm('Eliminare questa versione CV?')) return;
      await requestJson(`/api/jobs/cv-versions/${id}`, { method: 'DELETE' });
      await reloadJobs();
      showToast('Versione CV eliminata.');
      return;
    }
    if (action === 'copy-cover' || action === 'copy-recruiter') {
      const selected = state.jobs.listings.find((item) => item.id === state.jobsSelectedId);
      const version = selected && selected.cv_versions.find((item) => item.id === id);
      if (version) {
        await copyJobText(
          action === 'copy-cover' ? version.cover_letter : version.recruiter_message,
          action === 'copy-cover' ? 'Lettera copiata.' : 'Messaggio recruiter copiato.'
        );
      }
      return;
    }
    if (action === 'edit-company') {
      const company = state.jobs.companies.find((item) => item.id === id);
      if (company) {
        setFormValues(jobsCompanyForm, company);
        document.querySelector('#jobs-company-form-title').textContent = `Modifica: ${company.name}`;
        window.openAppModal('jobs-company-modal', button);
      }
      return;
    }
    if (action === 'delete-company') {
      if (!window.confirm('Eliminare la scheda azienda? Annunci e contatti resteranno, senza collegamento.')) return;
      await requestJson(`/api/jobs/companies/${id}`, { method: 'DELETE' });
      await reloadJobs();
      showToast('Azienda eliminata.');
      return;
    }
    if (action === 'edit-contact') {
      const contact = state.jobs.contacts.find((item) => item.id === id);
      if (contact) {
        setFormValues(jobsContactForm, {
          ...contact,
          last_contact_at: jobDateInput(contact.last_contact_at)
        });
        document.querySelector('#jobs-contact-form-title').textContent = `Modifica: ${contact.name}`;
        window.openAppModal('jobs-contact-modal', button);
      }
      return;
    }
    if (action === 'delete-contact') {
      if (!window.confirm('Eliminare questo contatto locale?')) return;
      await requestJson(`/api/jobs/contacts/${id}`, { method: 'DELETE' });
      await reloadJobs();
      showToast('Contatto eliminato.');
      return;
    }
    if (action === 'edit-offer') {
      const offer = state.jobs.offers.find((item) => item.id === id);
      if (offer) {
        setFormValues(jobsOfferForm, {
          id: offer.id,
          listing_id: offer.listing_id,
          ral: offer.ral ?? '',
          contract_type: offer.contract_type,
          location: offer.location,
          presence_days: offer.presence_days ?? '',
          benefits: offer.benefits,
          start_date: jobDateInput(offer.start_date),
          decision_deadline: jobDateInput(offer.decision_deadline),
          notes: offer.notes,
          score_salary: offer.scores.salary || '',
          score_growth: offer.scores.growth || '',
          score_location: offer.scores.location || '',
          score_work_life: offer.scores.work_life || '',
          score_stability: offer.scores.stability || ''
        });
        document.querySelector('#jobs-offer-form-title').textContent = 'Modifica offerta';
        window.openAppModal('jobs-offer-modal', button);
      }
      return;
    }
    if (action === 'delete-offer') {
      if (!window.confirm('Eliminare questa offerta dal confronto?')) return;
      await requestJson(`/api/jobs/offers/${id}`, { method: 'DELETE' });
      await reloadJobs();
      showToast('Offerta eliminata.');
      return;
    }
    if (action === 'learning-draft') {
      const result = await requestJson('/api/jobs/learning/draft', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ skill: button.dataset.skill })
      });
      await reloadIdeas();
      activateMainTab('nuovi-post');
      showToast(result.message);
    }
  } catch (error) {
    showToast(error.message, true);
  } finally {
    button.disabled = false;
  }
});
