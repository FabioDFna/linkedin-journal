const numberFormatter = new Intl.NumberFormat('it-IT');
const TOTALS_VIEW = 'totals';
const state = {
  posts: [],
  chart: null,
  accountChart: null,
  accountPeriod: 'week',
  analytics: null,
  demographics: [],
  ideas: null,
  jobs: null,
  jobsChart: null,
  jobsSelectedId: null,
  toastTimeout: null,
  installPrompt: null
};

const chartPostSelect = document.querySelector('#chart-post');
const chartLegend = document.querySelector('#chart-legend');
const chartCanvas = document.querySelector('#metrics-chart');
const chartTotals = document.querySelector('#chart-totals');
const chartTotalsBody = document.querySelector('#chart-totals-body');
const postsTableBody = document.querySelector('#posts-table-body');
const postsEmpty = document.querySelector('#posts-empty');
const chartEmpty = document.querySelector('#chart-empty');
const accountChartCanvas = document.querySelector('#account-metrics-chart');
const accountChartEmpty = document.querySelector('#account-chart-empty');
const demographicSourceSelect = document.querySelector('#demographic-source');
const demographicCategorySelect = document.querySelector('#demographic-category');
const demographicsList = document.querySelector('#demographics-list');
const demographicsEmpty = document.querySelector('#demographics-empty');
const toast = document.querySelector('#toast');
const editMetricsDialog = document.querySelector('#edit-metrics-dialog');
const editMetricsForm = document.querySelector('#edit-metrics-form');
const importFileButton = document.querySelector('#import-xlsx-button');
const importFileInput = document.querySelector('#linkedin-xlsx-file');
const clearDataButton = document.querySelector('#clear-data-button');
const installAppButton = document.querySelector('#install-app-button');
const ideasSnapshotPill = document.querySelector('#ideas-snapshot-pill');
const ideasSnapshot = document.querySelector('#ideas-snapshot');
const ideasTrends = document.querySelector('#ideas-trends');
const ideasQuizForm = document.querySelector('#ideas-quiz-form');
const ideasProfileForm = document.querySelector('#ideas-profile-form');
const ideasDrafts = document.querySelector('#ideas-drafts');
const ideasDraftsEmpty = document.querySelector('#ideas-drafts-empty');
const ideasDraftsCount = document.querySelector('#ideas-drafts-count');
const ideasRefreshTrendsButton = document.querySelector('#ideas-refresh-trends');
const ideasQuizSummary = document.querySelector('#ideas-quiz-summary');
const ideasGenerateToolbarButton = document.querySelector('#ideas-generate-toolbar');
const mainTabButtons = [...document.querySelectorAll('[data-main-tab]')];
const mainTabPanels = [...document.querySelectorAll('[data-main-panel]')];
const isDesktopApp = Boolean(window.linkedinJournalDesktop);
const MAIN_TAB_STORAGE_KEY = 'linkedin-journal-main-tab';

function resizeStatisticsCharts() {
  window.requestAnimationFrame(() => {
    for (const chart of [state.chart, state.accountChart]) {
      if (chart) {
        chart.resize();
        chart.update();
      }
    }
  });
}

function activateMainTab(tabName, { focus = false, remember = true } = {}) {
  const validTab = mainTabButtons.some((button) => button.dataset.mainTab === tabName)
    ? tabName
    : 'statistiche';
  for (const button of mainTabButtons) {
    const selected = button.dataset.mainTab === validTab;
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
    if (selected && focus) button.focus();
  }
  for (const panel of mainTabPanels) {
    panel.hidden = panel.dataset.mainPanel !== validTab;
  }
  if (remember) {
    try { window.localStorage.setItem(MAIN_TAB_STORAGE_KEY, validTab); } catch { /* storage non disponibile */ }
  }
  if (validTab === 'statistiche') resizeStatisticsCharts();
  if (validTab === 'lavoro' && typeof renderJobsChart === 'function' && state.jobs) {
    window.requestAnimationFrame(() => renderJobsChart());
  }
  return validTab;
}

function initMainTabs() {
  let savedTab = 'statistiche';
  try { savedTab = window.localStorage.getItem(MAIN_TAB_STORAGE_KEY) || savedTab; } catch { /* default */ }
  activateMainTab(savedTab, { remember: false });
  for (const button of mainTabButtons) {
    button.addEventListener('click', () => activateMainTab(button.dataset.mainTab));
    button.addEventListener('keydown', (event) => {
      const currentIndex = mainTabButtons.indexOf(button);
      let nextIndex = null;
      if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % mainTabButtons.length;
      if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + mainTabButtons.length) % mainTabButtons.length;
      if (event.key === 'Home') nextIndex = 0;
      if (event.key === 'End') nextIndex = mainTabButtons.length - 1;
      if (nextIndex !== null) {
        event.preventDefault();
        activateMainTab(mainTabButtons[nextIndex].dataset.mainTab, { focus: true });
      }
    });
  }
}

function localDateValue() {
  const date = new Date();
  date.setMinutes(date.getMinutes() - date.getTimezoneOffset());
  return date.toISOString().slice(0, 10);
}

function formatNumber(value) {
  return value === null || value === undefined ? '—' : numberFormatter.format(value);
}

function formatDate(value) {
  if (!value) {
    return '—';
  }

  const [year, month, day] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(new Date(year, month - 1, day));
}

function dateDaysBefore(value, days) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - days);
  return date.toISOString().slice(0, 10);
}

async function requestJson(url, options) {
  let response;
  try {
    response = isDesktopApp
      ? await window.linkedinJournalDesktop.requestJson(url, options)
      : await fetch(url, options);
  } catch {
    throw new Error('Server locale non raggiungibile. Controlla che LinkedIn Journal sia avviato (npm start oppure Avvia LinkedIn Journal.bat), poi ricarica la pagina e riprova.');
  }
  let body;
  try {
    body = await response.json();
  } catch {
    body = {};
  }

  if (!response.ok) {
    throw new Error(body.error || 'La richiesta non è riuscita.');
  }
  return body;
}

function showToast(message, isError = false) {
  window.clearTimeout(state.toastTimeout);
  toast.textContent = message;
  toast.classList.toggle('error', isError);
  toast.classList.add('visible');
  state.toastTimeout = window.setTimeout(() => toast.classList.remove('visible'), 3500);
}

function makeCell(text, className) {
  const cell = document.createElement('td');
  if (className) {
    cell.className = className;
  }
  cell.textContent = text;
  return cell;
}

function createPostCell(post) {
  const cell = document.createElement('td');
  const title = document.createElement('div');
  title.className = 'post-title';
  title.textContent = post.title_or_excerpt;
  cell.append(title);

  const metadata = [post.topic, post.format].filter(Boolean);
  if (metadata.length) {
    const meta = document.createElement('div');
    meta.className = 'post-meta';
    meta.textContent = metadata.join(' · ');
    cell.append(meta);
  }

  if (post.linkedin_url) {
    const link = document.createElement('a');
    link.className = 'post-link';
    link.href = post.linkedin_url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Apri su LinkedIn ↗';
    cell.append(link);
  }

  return cell;
}

function createMetricCell(value, delta, previousDate) {
  const cell = document.createElement('td');
  const main = document.createElement('span');
  main.className = 'metric-main';
  main.textContent = formatNumber(value);
  cell.append(main);

  if (value !== null && value !== undefined) {
    const detail = document.createElement('span');
    detail.className = 'metric-delta';
    if (delta === null || delta === undefined) {
      detail.textContent = 'Nessun confronto precedente';
      detail.title = 'Non esiste uno snapshot precedente per calcolare il delta.';
    } else {
      detail.textContent = `${delta > 0 ? '+' : ''}${formatNumber(delta)} vs ${formatDate(previousDate)}`;
      if (delta > 0) {
        detail.classList.add('delta-positive');
      } else if (delta < 0) {
        detail.classList.add('delta-negative');
      }
    }
    cell.append(detail);
  }

  return cell;
}

function createActionsCell(post) {
  const cell = document.createElement('td');
  cell.className = 'actions-cell';

  for (const [action, label] of [
    ['metrics', 'Metriche'],
    ['delete', 'Elimina']
  ]) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `row-action${action === 'delete' ? ' delete-action' : ''}`;
    button.dataset.action = action;
    button.dataset.postId = String(post.id);
    button.textContent = label;
    button.setAttribute('aria-label', `${label}: ${post.title_or_excerpt.slice(0, 80)}`);
    cell.append(button);
  }

  return cell;
}

function createAdditionalMetricsCell(post) {
  const cell = document.createElement('td');
  cell.className = 'additional-metrics-cell';
  const metrics = [
    ['Impressioni nella rete', post.network_impressions_pct, '%'],
    ['Impressioni fuori rete', post.off_network_impressions_pct, '%'],
    ['Utenti raggiunti', post.members_reached],
    ['Follower acquisiti', post.followers_gained],
    ['Visite profilo', post.profile_visitors],
    ['Diffusioni', post.reposts],
    ['Salvataggi', post.saves],
    ['Invii', post.sends],
    ['Interazioni pulsante', post.custom_button_interactions]
  ].filter(([, value]) => value !== null && value !== undefined);

  if (!metrics.length) {
    cell.textContent = '—';
    return cell;
  }

  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = `${metrics.length} ${metrics.length === 1 ? 'dato' : 'dati'}`;
  const list = document.createElement('dl');
  list.className = 'additional-metrics-list';
  for (const [label, value, suffix = ''] of metrics) {
    const row = document.createElement('div');
    row.className = 'additional-metric';
    const term = document.createElement('dt');
    term.textContent = label;
    const description = document.createElement('dd');
    description.textContent = `${formatNumber(value)}${suffix}`;
    row.append(term, description);
    list.append(row);
  }
  details.append(summary, list);
  cell.append(details);
  return cell;
}

function renderPosts() {
  postsTableBody.replaceChildren();
  postsEmpty.classList.toggle('visible', state.posts.length === 0);
  document.querySelector('.table-scroll table').hidden = state.posts.length === 0;
  document.querySelector('#post-count-label').textContent = `${state.posts.length} post`;

  for (const post of state.posts) {
    const row = document.createElement('tr');
    row.append(
      createPostCell(post),
      makeCell(formatDate(post.published_at)),
      makeCell(formatDate(post.last_recorded_date)),
      createMetricCell(post.impressions, post.delta_impressions, post.previous_recorded_date),
      createMetricCell(post.reactions, post.delta_reactions, post.previous_recorded_date),
      createMetricCell(post.comments, post.delta_comments, post.previous_recorded_date),
      createMetricCell(post.engagements, post.delta_engagements, post.previous_recorded_date),
      createAdditionalMetricsCell(post),
      createActionsCell(post)
    );
    postsTableBody.append(row);
  }
}

function fillChartPostSelect(selectedValue) {
  chartPostSelect.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = state.posts.length ? 'Seleziona un post' : 'Nessun post disponibile';
  chartPostSelect.append(placeholder);

  if (state.posts.length) {
    const totalsOption = document.createElement('option');
    totalsOption.value = TOTALS_VIEW;
    totalsOption.textContent = 'Totali per ogni post';
    chartPostSelect.append(totalsOption);
  }

  for (const post of state.posts) {
    const option = document.createElement('option');
    option.value = String(post.id);
    option.textContent = post.title_or_excerpt;
    chartPostSelect.append(option);
  }

  const selectedPost = state.posts.find((post) => String(post.id) === selectedValue);
  const defaultPost = state.posts.find((post) => post.last_recorded_date) || state.posts[0];
  chartPostSelect.value = selectedValue === TOTALS_VIEW
    ? TOTALS_VIEW
    : selectedPost
      ? String(selectedPost.id)
      : defaultPost
        ? String(defaultPost.id)
        : '';
}

function renderSummary(summary) {
  document.querySelector('#stat-posts').textContent = formatNumber(summary.total_posts);
  document.querySelector('#stat-impressions').textContent = formatNumber(summary.total_impressions);
  document.querySelector('#stat-engagement').textContent =
    `${Number(summary.avg_engagement_rate || 0).toLocaleString('it-IT', {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    })}%`;
}

function renderDemographics() {
  const source = demographicSourceSelect.value;
  const sourceItems = state.demographics.filter((item) => item.source === source);
  const categories = [...new Set(sourceItems.map((item) => item.category))];
  const previousCategory = demographicCategorySelect.value;
  demographicCategorySelect.replaceChildren();

  for (const category of categories) {
    const option = document.createElement('option');
    option.value = category;
    option.textContent = category;
    demographicCategorySelect.append(option);
  }

  const selectedCategory = categories.includes(previousCategory)
    ? previousCategory
    : categories[0];
  demographicCategorySelect.value = selectedCategory || '';
  const selectedItems = sourceItems.filter((item) => item.category === selectedCategory);
  demographicsList.replaceChildren();
  const hasData = selectedItems.length > 0;
  demographicsList.hidden = !hasData;
  demographicsEmpty.hidden = hasData;

  if (!hasData) {
    demographicsEmpty.textContent = state.demographics.length
      ? 'Nessun dato per questa analisi.'
      : 'Importa il report LinkedIn per vedere la composizione del pubblico.';
    return;
  }

  for (const item of selectedItems) {
    const row = document.createElement('div');
    row.className = 'demographic-row';
    const heading = document.createElement('div');
    heading.className = 'demographic-row-heading';
    const label = document.createElement('span');
    label.className = 'demographic-label';
    label.textContent = item.label;
    const percentage = document.createElement('span');
    percentage.className = 'demographic-percent';
    percentage.textContent = item.percentage_label;
    heading.append(label, percentage);

    const track = document.createElement('div');
    track.className = 'demographic-track';
    const bar = document.createElement('div');
    bar.className = 'demographic-bar';
    const numericPercentage = Number(
      String(item.percentage_label).match(/[\d.,]+/)?.[0]?.replace(',', '.') || 0
    );
    bar.style.width = `${Math.max(1, Math.min(100, numericPercentage))}%`;
    track.append(bar);
    row.append(heading, track);
    demographicsList.append(row);
  }
}

function renderAccountAnalytics(analytics) {
  state.analytics = analytics;
  const snapshots = analytics.account_snapshots;
  const dailyMetrics = analytics.daily_metrics;
  const latestSnapshot = snapshots[snapshots.length - 1];
  const periodDays = { week: 7, month: 30, year: 365 }[state.accountPeriod];
  const latestAvailableDate = dailyMetrics[dailyMetrics.length - 1]?.recorded_date ||
    latestSnapshot?.snapshot_date;
  const periodStartDate = latestAvailableDate
    ? dateDaysBefore(latestAvailableDate, periodDays - 1)
    : null;
  const periodMetrics = periodStartDate
    ? dailyMetrics.filter((item) => item.recorded_date >= periodStartDate)
    : [];
  const latestSnapshotValue = (field) =>
    [...snapshots].reverse().find((snapshot) => snapshot[field] !== null)?.[field];
  const periodTotal = (field) => {
    const values = periodMetrics.filter((item) => item[field] !== null && item[field] !== undefined);
    return values.length
      ? values.reduce((total, item) => total + item[field], 0)
      : null;
  };
  const totalImpressions = periodTotal('impressions') ??
    latestSnapshotValue('total_impressions');
  const totalInteractions = periodTotal('interactions');

  document.querySelector('#account-impressions').textContent = formatNumber(totalImpressions);
  document.querySelector('#account-reach').textContent = formatNumber(
    latestSnapshotValue('members_reached')
  );
  document.querySelector('#account-interactions').textContent = formatNumber(totalInteractions);
  document.querySelector('#account-followers').textContent = formatNumber(
    latestSnapshotValue('total_followers')
  );

  const periodDates = periodMetrics.length
    ? [periodMetrics[0].recorded_date, periodMetrics[periodMetrics.length - 1].recorded_date]
    : latestSnapshot
      ? [latestSnapshot.snapshot_date, latestSnapshot.snapshot_date]
      : [];
  document.querySelector('#account-period').textContent = periodDates.length
    ? `Periodo · ${formatDate(periodDates[0])}${periodDates[0] !== periodDates[1]
      ? ` – ${formatDate(periodDates[1])}`
      : ''}`
    : 'Importa un report LinkedIn';
  document.querySelectorAll('[data-account-period]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.accountPeriod === state.accountPeriod));
  });

  const hasDailyMetrics = periodMetrics.some((item) =>
    item.impressions !== null || item.interactions !== null || item.new_followers !== null
  );
  const canRenderChart = hasDailyMetrics && Boolean(window.Chart);
  accountChartCanvas.hidden = !canRenderChart;
  accountChartEmpty.classList.toggle('visible', !canRenderChart);

  if (!canRenderChart) {
    accountChartEmpty.textContent = hasDailyMetrics
      ? 'Il grafico non è disponibile: controlla la connessione per caricare Chart.js.'
      : 'Importa il report LinkedIn per visualizzare l’attività giornaliera.';
    if (state.accountChart) {
      state.accountChart.destroy();
      state.accountChart = null;
    }
  } else {
    const chartData = {
      labels: periodMetrics.map((item) => formatDate(item.recorded_date)),
      datasets: [
        {
          label: 'Impressioni',
          data: periodMetrics.map((item) => item.impressions),
          borderColor: '#41845d',
          backgroundColor: 'rgba(65, 132, 93, 0.1)',
          fill: true,
          tension: 0.35
        },
        {
          label: 'Interazioni',
          data: periodMetrics.map((item) => item.interactions),
          borderColor: '#8f83cc',
          backgroundColor: 'rgba(143, 131, 204, 0.08)',
          fill: false,
          yAxisID: 'y1',
          tension: 0.35
        },
        {
          label: 'Nuovi follower',
          data: periodMetrics.map((item) => item.new_followers),
          borderColor: '#e3a06f',
          backgroundColor: 'rgba(227, 160, 111, 0.08)',
          fill: false,
          yAxisID: 'y1',
          tension: 0.35
        }
      ]
    };

    if (state.accountChart) {
      state.accountChart.data = chartData;
      state.accountChart.update();
    } else {
      state.accountChart = new Chart(accountChartCanvas, {
        type: 'line',
        data: chartData,
        options: {
          responsive: true,
          maintainAspectRatio: false,
          interaction: { intersect: false, mode: 'index' },
          plugins: {
            legend: { display: false },
            tooltip: { backgroundColor: '#263d32', padding: 11 }
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: { color: '#89938d', font: { size: 9 } },
              border: { display: false }
            },
            y: {
              beginAtZero: true,
              grid: { color: '#edf1ed', drawTicks: false },
              ticks: { color: '#89938d', font: { size: 9 }, padding: 10 },
              border: { display: false }
            },
            y1: {
              beginAtZero: true,
              position: 'right',
              grid: { drawOnChartArea: false },
              ticks: { color: '#89938d', font: { size: 9 }, padding: 10 },
              border: { display: false }
            }
          },
          elements: {
            point: { radius: 3, hoverRadius: 5, borderWidth: 2 },
            line: { borderWidth: 2 }
          }
        }
      });
    }
  }

  state.demographics = analytics.demographics;
  const demographicDate = analytics.demographics[0]?.snapshot_date;
  document.querySelector('#demographic-date').textContent = demographicDate
    ? formatDate(demographicDate)
    : '';
  renderDemographics();
}

// --- Idee post -------------------------------------------------------------
const IDEA_TONE_LABELS = {
  provocatoria: 'Provocatoria',
  ironica: 'Ironica',
  educativa: 'Educativa / seria'
};
const IDEA_STATUS_LABELS = {
  bozza: 'Bozza',
  pubblicata: 'Pubblicata',
  scartata: 'Scartata'
};

function formatDateTime(value) {
  if (!value) {
    return '—';
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
  }).format(date);
}

function ideaText(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  return element;
}

function renderIdeasContext() {
  const ideas = state.ideas;
  ideasSnapshot.replaceChildren();
  ideasTrends.replaceChildren();
  if (!ideas) {
    ideasSnapshotPill.textContent = 'Idee post non disponibili';
    return;
  }

  const snapshot = ideas.latest_snapshot;
  if (snapshot) {
    ideasSnapshotPill.textContent = `Snapshot feed: ${formatDateTime(snapshot.checked_at)}`;
    ideasSnapshot.append(
      ideaText('p', 'ideas-snapshot-meta',
        `${snapshot.posts.length} post visti · ${snapshot.source} · controllo del ${formatDateTime(snapshot.checked_at)} (snapshot datato, non tempo reale)`)
    );
    if (snapshot.summary) {
      ideasSnapshot.append(ideaText('p', 'ideas-snapshot-summary', snapshot.summary));
    }
    const themes = [...new Set(snapshot.posts.map((post) => post.theme).filter(Boolean))];
    if (themes.length) {
      const list = document.createElement('ul');
      list.className = 'ideas-chip-list';
      for (const theme of themes.slice(0, 8)) {
        list.append(ideaText('li', 'ideas-chip', theme));
      }
      ideasSnapshot.append(list);
    }
  } else {
    ideasSnapshotPill.textContent = 'Nessuno snapshot del feed';
    ideasSnapshot.append(ideaText('p', 'ideas-empty-inline',
      'Nessuno snapshot del feed ancora importato. Muse può caricarlo via API dopo un controllo del tuo feed in sola lettura; non serve incollare post a mano.'));
  }

  if (ideas.trends.length) {
    for (const trend of ideas.trends.slice(0, 6)) {
      const item = document.createElement('article');
      item.className = 'ideas-trend';
      const title = ideaText('strong', '', trend.title);
      item.append(title);
      if (trend.summary) {
        item.append(ideaText('p', '', trend.summary));
      }
      const meta = [trend.source_name, formatDateTime(trend.observed_at)].filter(Boolean).join(' · ');
      if (meta) {
        item.append(ideaText('span', 'ideas-trend-meta', meta));
      }
      if (trend.source_url) {
        const link = document.createElement('a');
        link.href = trend.source_url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Fonte ↗';
        item.append(link);
      }
      ideasTrends.append(item);
    }
  } else {
    ideasTrends.append(ideaText('p', 'ideas-empty-inline',
      'Nessun trend salvato: la sezione resta onestamente vuota finché trend reali non vengono importati via API con fonte e data.'));
  }

  const signals = ideas.signals || {};
  if (signals.tracked_count > 0) {
    ideasSnapshot.append(ideaText('p', 'ideas-signals',
      `Segnali dai tuoi post tracciati: ${signals.tracked_count} con metriche` +
      (signals.best_topic ? ` · argomento migliore: ${signals.best_topic}` : '') +
      (signals.best_format ? ` · formato migliore: ${signals.best_format}` : '') + '.'));
  }
}

function fillIdeasProfile() {
  const profile = state.ideas && state.ideas.profile;
  if (!profile) return;
  for (const field of ['display_name', 'role', 'skills', 'voice', 'avoid']) {
    if (ideasProfileForm.elements[field]) {
      ideasProfileForm.elements[field].value = profile[field] || '';
    }
  }
}

function createDraftCard(draft) {
  const card = document.createElement('article');
  card.className = `ideas-draft ideas-draft-${draft.tone}`;
  card.dataset.draftId = String(draft.id);

  const header = document.createElement('div');
  header.className = 'ideas-draft-header';
  header.append(
    ideaText('span', 'ideas-tone-badge', IDEA_TONE_LABELS[draft.tone] || draft.tone),
    ideaText('span', 'ideas-draft-meta',
      `${IDEA_STATUS_LABELS[draft.status] || draft.status} · ${draft.generator === 'ai' ? 'provider AI' : 'generatore locale'} · ${formatDateTime(draft.created_at)}`)
  );
  card.append(header);

  const titleInput = document.createElement('input');
  titleInput.className = 'ideas-draft-title';
  titleInput.value = draft.title;
  titleInput.maxLength = 300;
  titleInput.setAttribute('aria-label', 'Titolo / hook della bozza');
  card.append(titleInput);

  const bodyInput = document.createElement('textarea');
  bodyInput.className = 'ideas-draft-body';
  bodyInput.value = draft.body;
  bodyInput.rows = 12;
  bodyInput.maxLength = 8000;
  bodyInput.setAttribute('aria-label', 'Testo della bozza');
  card.append(bodyInput);

  const hashtagsLabel = ideaText('label', 'ideas-field-label', 'Hashtag (3-5)');
  const hashtagsInput = document.createElement('input');
  hashtagsInput.className = 'ideas-draft-hashtags';
  hashtagsInput.value = (draft.hashtags || []).join(' ');
  hashtagsInput.maxLength = 240;
  hashtagsInput.setAttribute('aria-label', 'Hashtag della bozza, da 3 a 5');
  hashtagsLabel.append(hashtagsInput);
  card.append(hashtagsLabel);

  const media = draft.media || {};
  if (media.url) {
    const figure = document.createElement('figure');
    figure.className = 'ideas-draft-media';
    const image = document.createElement('img');
    image.src = media.preview_url || media.url;
    image.alt = media.alt_text || '';
    image.loading = 'lazy';
    image.addEventListener('error', () => {
      // Se l'host remoto non risponde, mostra una card locale invece
      // di un'anteprima rotta. Il link alla fonte resta disponibile.
      const title = draft.title.replace(/[<>&"]/g, '');
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="627"><rect width="1200" height="627" fill="#225d43"/><text x="70" y="300" font-family="Arial" font-size="52" font-weight="700" fill="#fff">${title.slice(0, 42)}</text><text x="70" y="540" font-family="Arial" font-size="30" fill="#dff0e4">LinkedIn Journal</text></svg>`;
      image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    }, { once: true });
    figure.append(image);
    const caption = document.createElement('figcaption');
    const mediaKind = media.type === 'gif' ? 'GIF' : media.type === 'card' ? 'Card locale' : 'Immagine';
    caption.append(ideaText('span', '', `${mediaKind} · ${media.source_name || 'Fonte media'}`));
    if (media.license) {
      caption.append(ideaText('span', '', `Licenza: ${media.license}`));
    }
    if (media.attribution) {
      caption.append(ideaText('span', 'ideas-media-attribution', media.attribution));
    }
    const mediaLinks = document.createElement('span');
    mediaLinks.className = 'ideas-media-links';
    const downloadLink = document.createElement('a');
    downloadLink.href = media.url;
    downloadLink.target = '_blank';
    downloadLink.rel = 'noopener noreferrer';
    downloadLink.download = media.type === 'card' ? 'linkedin-post-card.svg' : '';
    downloadLink.textContent = media.type === 'card' ? 'Scarica card' : 'Apri / scarica media';
    mediaLinks.append(downloadLink);
    if (media.source_url) {
      const sourceLink = document.createElement('a');
      sourceLink.href = media.source_url;
      sourceLink.target = '_blank';
      sourceLink.rel = 'noopener noreferrer';
      sourceLink.textContent = 'Fonte e licenza ↗';
      mediaLinks.append(sourceLink);
    }
    if (media.license_url && media.license_url !== media.source_url) {
      const licenseLink = document.createElement('a');
      licenseLink.href = media.license_url;
      licenseLink.target = '_blank';
      licenseLink.rel = 'noopener noreferrer';
      licenseLink.textContent = 'Licenza ↗';
      mediaLinks.append(licenseLink);
    }
    caption.append(mediaLinks);
    figure.append(caption);
    card.append(figure);

    const altLabel = ideaText('label', 'ideas-field-label', 'Testo alternativo immagine');
    const altInput = document.createElement('input');
    altInput.className = 'ideas-draft-media-alt';
    altInput.value = media.alt_text || '';
    altInput.maxLength = 500;
    altInput.setAttribute('aria-label', 'Testo alternativo per immagine o GIF');
    altLabel.append(altInput);
    card.append(altLabel);
  }

  if (draft.rationale) {
    const rationale = document.createElement('details');
    rationale.className = 'ideas-draft-why';
    rationale.append(ideaText('summary', '', 'Perché questa bozza'));
    rationale.append(ideaText('p', '', draft.rationale));
    if (draft.risk) {
      rationale.append(ideaText('p', 'ideas-draft-risk', `Attenzione: ${draft.risk}`));
    }
    card.append(rationale);
  }

  const controls = document.createElement('div');
  controls.className = 'ideas-draft-controls';

  const statusSelect = document.createElement('select');
  statusSelect.className = 'ideas-draft-status';
  statusSelect.setAttribute('aria-label', 'Stato della bozza');
  for (const [value, label] of Object.entries(IDEA_STATUS_LABELS)) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    option.selected = draft.status === value;
    statusSelect.append(option);
  }
  controls.append(statusSelect);

  const linkedSelect = document.createElement('select');
  linkedSelect.className = 'ideas-draft-linked';
  linkedSelect.setAttribute('aria-label', 'Collega a un post tracciato');
  const noLink = document.createElement('option');
  noLink.value = '';
  noLink.textContent = 'Nessun post collegato';
  linkedSelect.append(noLink);
  for (const post of (state.ideas.tracked_posts || [])) {
    const option = document.createElement('option');
    option.value = String(post.id);
    option.textContent = `${formatDate(post.published_at)} · ${post.title_or_excerpt.slice(0, 60)}`;
    option.selected = draft.linked_post_id === post.id;
    linkedSelect.append(option);
  }
  controls.append(linkedSelect);
  card.append(controls);

  const actions = document.createElement('div');
  actions.className = 'ideas-draft-actions';
  const buttons = [
    ['save', 'Salva modifiche', 'button button-green'],
    ['copy', 'Copia testo + hashtag', 'button button-light'],
    ['change-media', 'Cambia immagine/GIF', 'button button-light'],
    ['liked', draft.feedback === 'liked' ? '✓ Mi piace' : 'Mi piace', 'button button-light'],
    ['disliked', draft.feedback === 'disliked' ? '✓ Non mi piace' : 'Non mi piace', 'button button-light'],
    ['delete', 'Elimina', 'button button-danger']
  ];
  for (const [action, label, className] of buttons) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = className;
    button.dataset.draftAction = action;
    button.textContent = label;
    actions.append(button);
  }
  card.append(actions);
  return card;
}

function renderIdeasDrafts() {
  const drafts = state.ideas ? state.ideas.drafts : [];
  ideasDrafts.replaceChildren(...drafts.map(createDraftCard));
  ideasDraftsEmpty.hidden = drafts.length > 0;
  const archived = state.ideas ? state.ideas.archived_drafts_count || 0 : 0;
  ideasDraftsCount.textContent = `${drafts.length} ${drafts.length === 1 ? 'bozza corrente' : 'bozze correnti'}` +
    (archived ? ` · ${archived} in archivio` : '');
}

function renderIdeasQuizSummary() {
  if (!ideasQuizSummary) return;
  const labels = ['intention', 'energy', 'exposure', 'topic'].map((name) => {
    const select = ideasQuizForm.elements[name];
    return select && select.selectedOptions[0] ? select.selectedOptions[0].textContent : '';
  }).filter(Boolean);
  const note = ideasQuizForm.elements.note.value.trim();
  ideasQuizSummary.textContent = labels.join(' · ') + (note ? ` · Nota: ${note}` : '');
}

function renderIdeas() {
  renderIdeasContext();
  fillIdeasProfile();
  renderIdeasQuizSummary();
  renderIdeasDrafts();
}

async function reloadIdeas() {
  state.ideas = await requestJson('/api/ideas');
  renderIdeas();
}

ideasQuizForm.addEventListener('input', renderIdeasQuizSummary);
ideasQuizForm.addEventListener('change', renderIdeasQuizSummary);
if (ideasGenerateToolbarButton) {
  ideasGenerateToolbarButton.addEventListener('click', () => ideasQuizForm.requestSubmit());
}

ideasQuizForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.querySelector('#ideas-generate-button');
  const mood = Object.fromEntries(new FormData(ideasQuizForm).entries());
  button.disabled = true;
  if (ideasGenerateToolbarButton) ideasGenerateToolbarButton.disabled = true;
  try {
    const result = await requestJson('/api/ideas/generate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ mood })
    });
    await reloadIdeas();
    const replaced = result.replaced
      ? ` Sostituite le precedenti (${result.replaced.deleted_previous} eliminate, ${result.replaced.archived_previous} archiviate).`
      : '';
    window.closeAppModal('ideas-quiz-modal', { force: true });
    showToast(result.warning || `Tre bozze generate con hashtag e media.${replaced}`);
    ideasDrafts.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    if (!window.showModalError(ideasQuizForm, error.message)) showToast(error.message, true);
  } finally {
    button.disabled = false;
    if (ideasGenerateToolbarButton) ideasGenerateToolbarButton.disabled = false;
  }
});

ideasRefreshTrendsButton.addEventListener('click', async () => {
  ideasRefreshTrendsButton.disabled = true;
  ideasRefreshTrendsButton.textContent = 'Aggiornamento…';
  try {
    const result = await requestJson('/api/ideas/trends/refresh', { method: 'POST' });
    await reloadIdeas();
    showToast(result.warning ||
      `Trend aggiornati da Hacker News e DEV Community: ${result.imported} salvati.`);
  } catch (error) {
    showToast(error.message, true);
  } finally {
    ideasRefreshTrendsButton.disabled = false;
    ideasRefreshTrendsButton.textContent = 'Aggiorna trend';
  }
});

ideasProfileForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(ideasProfileForm).entries());
  try {
    await requestJson('/api/ideas/profile', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    });
    await reloadIdeas();
    window.closeAppModal('ideas-profile-modal', { force: true });
    showToast('Profilo e voce salvati.');
  } catch (error) {
    if (!window.showModalError(ideasProfileForm, error.message)) showToast(error.message, true);
  }
});

ideasDrafts.addEventListener('click', async (event) => {
  const button = event.target instanceof Element
    ? event.target.closest('button[data-draft-action]')
    : null;
  if (!button) return;
  const card = button.closest('.ideas-draft');
  const draftId = card.dataset.draftId;
  const draft = state.ideas.drafts.find((item) => String(item.id) === draftId);
  const title = card.querySelector('.ideas-draft-title').value;
  const body = card.querySelector('.ideas-draft-body').value;
  const status = card.querySelector('.ideas-draft-status').value;
  const linkedValue = card.querySelector('.ideas-draft-linked').value;
  const linkedPostId = linkedValue === '' ? null : Number(linkedValue);
  const hashtags = card.querySelector('.ideas-draft-hashtags').value
    .split(/[\s,;]+/).filter(Boolean);
  const mediaAltInput = card.querySelector('.ideas-draft-media-alt');
  const mediaAltText = mediaAltInput ? mediaAltInput.value : undefined;
  const action = button.dataset.draftAction;

  if (action === 'copy') {
    const text = `${title}\n\n${body}\n\n${hashtags.join(' ')}`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('Bozza copiata: incollala su LinkedIn e rifiniscila a modo tuo.');
    } catch {
      const textarea = card.querySelector('.ideas-draft-body');
      textarea.focus();
      textarea.select();
      showToast('Copia automatica non riuscita: testo selezionato, usa Ctrl+C.', true);
    }
    return;
  }

  if (action === 'delete' && !window.confirm('Eliminare definitivamente questa bozza?')) {
    return;
  }

  button.disabled = true;
  try {
    if (action === 'delete') {
      await requestJson(`/api/ideas/drafts/${draftId}`, { method: 'DELETE' });
      showToast('Bozza eliminata.');
    } else if (action === 'change-media') {
      await requestJson(`/api/ideas/drafts/${draftId}/media/refresh`, { method: 'POST' });
      showToast('Media aggiornato senza rigenerare il testo.');
    } else {
      const feedback = action === 'liked' || action === 'disliked'
        ? (draft.feedback === action ? null : action)
        : draft.feedback;
      await requestJson(`/api/ideas/drafts/${draftId}`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          title, body, status, feedback, linked_post_id: linkedPostId,
          hashtags, media_alt_text: mediaAltText
        })
      });
      showToast(action === 'save' ? 'Bozza salvata.' : 'Feedback registrato: le prossime bozze ne terranno conto.');
    }
    await reloadIdeas();
  } catch (error) {
    showToast(error.message, true);
  } finally {
    button.disabled = false;
  }
});

async function loadDashboard() {
  const selectedChartPost = chartPostSelect.value;
  const [summary, posts, analytics, ideas, jobs] = await Promise.all([
    requestJson('/api/posts/dashboard'),
    requestJson('/api/posts'),
    requestJson('/api/analytics'),
    requestJson('/api/ideas'),
    requestJson('/api/jobs')
  ]);
  state.posts = posts;
  state.ideas = ideas;
  state.jobs = jobs;
  renderSummary(summary);
  renderPosts();
  renderIdeas();
  if (typeof renderJobs === 'function') renderJobs();
  renderAccountAnalytics(analytics);
  fillChartPostSelect(selectedChartPost);
  await loadChart();
  const statsPanel = document.querySelector('#panel-statistiche');
  if (statsPanel && !statsPanel.hidden) resizeStatisticsCharts();
}

async function loadChart() {
  const postId = chartPostSelect.value;
  if (postId === TOTALS_VIEW) {
    if (state.chart) {
      state.chart.destroy();
      state.chart = null;
    }
    chartLegend.hidden = true;
    chartCanvas.hidden = true;
    chartEmpty.classList.remove('visible');
    chartTotalsBody.replaceChildren();
    for (const post of state.posts) {
      const row = document.createElement('tr');
      row.append(
        makeCell(post.title_or_excerpt, 'chart-total-post'),
        makeCell(formatDate(post.last_recorded_date)),
        makeCell(formatNumber(post.impressions)),
        makeCell(formatNumber(post.reactions)),
        makeCell(formatNumber(post.comments)),
        makeCell(formatNumber(post.engagements)),
        createAdditionalMetricsCell(post)
      );
      chartTotalsBody.append(row);
    }
    chartTotals.hidden = false;
    return;
  }

  chartTotals.hidden = true;
  chartLegend.hidden = false;
  chartCanvas.hidden = false;
  if (!postId) {
    if (state.chart) {
      state.chart.destroy();
      state.chart = null;
    }
    chartEmpty.textContent = 'Importa un report LinkedIn per visualizzare i post e i loro snapshot.';
    chartEmpty.classList.add('visible');
    return;
  }

  const history = await requestJson(`/api/posts/${encodeURIComponent(postId)}/metrics`);
  chartEmpty.classList.toggle('visible', history.length === 0 || !window.Chart);

  if (!window.Chart) {
    chartEmpty.textContent = 'Il grafico non è disponibile: controlla la connessione per caricare Chart.js.';
    return;
  }
  if (!history.length) {
    chartEmpty.textContent = 'Nessuno snapshot per questo post. Registra le metriche per vedere l’andamento.';
    if (state.chart) {
      state.chart.destroy();
      state.chart = null;
    }
    return;
  }

  chartEmpty.textContent = '';
  const chartData = {
    labels: history.map((metric) => formatDate(metric.recorded_date)),
    datasets: [
      {
        label: 'Impression',
        data: history.map((metric) => metric.impressions),
        borderColor: '#41845d',
        backgroundColor: 'rgba(65, 132, 93, 0.1)',
        fill: true,
        tension: 0.35
      },
      {
        label: 'Reazioni',
        data: history.map((metric) => metric.reactions),
        borderColor: '#8f83cc',
        backgroundColor: 'rgba(143, 131, 204, 0.08)',
        fill: false,
        tension: 0.35
      },
      {
        label: 'Commenti',
        data: history.map((metric) => metric.comments),
        borderColor: '#e3a06f',
        backgroundColor: 'rgba(227, 160, 111, 0.08)',
        fill: false,
        tension: 0.35
      },
      {
        label: 'Coinvolgimenti',
        data: history.map((metric) => metric.engagements),
        borderColor: '#3c9aac',
        backgroundColor: 'rgba(60, 154, 172, 0.08)',
        fill: false,
        tension: 0.35
      }
    ]
  };

  if (state.chart) {
    state.chart.data = chartData;
    state.chart.update();
    return;
  }

  state.chart = new Chart(document.querySelector('#metrics-chart'), {
    type: 'line',
    data: chartData,
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { intersect: false, mode: 'index' },
      plugins: {
        legend: { display: false },
        tooltip: { backgroundColor: '#263d32', padding: 11, titleFont: { size: 11 }, bodyFont: { size: 10 } }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: '#89938d', font: { size: 9 } },
          border: { display: false }
        },
        y: {
          beginAtZero: true,
          grid: { color: '#edf1ed', drawTicks: false },
          ticks: { color: '#89938d', font: { size: 9 }, padding: 10 },
          border: { display: false }
        }
      },
      elements: {
        point: { radius: 3, hoverRadius: 5, borderWidth: 2 },
        line: { borderWidth: 2 }
      }
    }
  });
}

function openMetricsEditor(post) {
  editMetricsForm.elements.post_id.value = post.id;
  editMetricsForm.elements.recorded_date.value = localDateValue();
  editMetricsForm.elements.impressions.value = post.impressions ?? 0;
  editMetricsForm.elements.reactions.value = post.reactions ?? 0;
  editMetricsForm.elements.comments.value = post.comments ?? 0;
  editMetricsForm.elements.engagements.value = post.engagements ?? '';
  document.querySelector('#metrics-dialog-post').textContent = post.title_or_excerpt;
  window.openAppModal(editMetricsDialog);
}

async function removePost(post, button) {
  if (!window.confirm('Vuoi eliminare questo post e tutto il suo storico delle metriche?')) {
    return;
  }

  button.disabled = true;
  try {
    await requestJson(`/api/posts/${post.id}`, { method: 'DELETE' });
  } catch (error) {
    showToast(error.message, true);
    button.disabled = false;
    return;
  }

  showToast('Post eliminato.');
  try {
    await loadDashboard();
  } catch (error) {
    console.error(error);
    showToast('Post eliminato, ma non riesco ad aggiornare la dashboard. Ricarica la pagina.', true);
  } finally {
    button.disabled = false;
  }
}

postsTableBody.addEventListener('click', (event) => {
  const button = event.target instanceof Element
    ? event.target.closest('button[data-action]')
    : null;
  if (!button) {
    return;
  }

  const post = state.posts.find((item) => String(item.id) === button.dataset.postId);
  if (!post) {
    return;
  }

  if (button.dataset.action === 'metrics') {
    openMetricsEditor(post);
  } else if (button.dataset.action === 'delete') {
    removePost(post, button);
  }
});

for (const buttonId of ['close-edit-metrics', 'cancel-edit-metrics']) {
  document.querySelector(`#${buttonId}`).addEventListener('click', () => window.closeAppModal(editMetricsDialog));
}

editMetricsForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const formData = new FormData(editMetricsForm);
  const payload = Object.fromEntries(formData.entries());
  for (const field of ['post_id', 'impressions', 'reactions', 'comments']) {
    payload[field] = Number(payload[field]);
  }
  payload.engagements = payload.engagements === '' ? null : Number(payload.engagements);

  const button = editMetricsForm.querySelector('button[type="submit"]');
  button.disabled = true;
  try {
    await requestJson('/api/metrics', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload)
    });
  } catch (error) {
    if (!window.showModalError(editMetricsForm, error.message)) showToast(error.message, true);
    return;
  } finally {
    button.disabled = false;
  }

  window.closeAppModal(editMetricsDialog, { force: true });
  showToast('Snapshot salvato.');
  try {
    await loadDashboard();
  } catch (error) {
    console.error(error);
    showToast('Snapshot salvato, ma non riesco ad aggiornare la dashboard. Ricarica la pagina.', true);
  }
});

chartPostSelect.addEventListener('change', () => {
  loadChart().catch((error) => showToast(error.message, true));
});

demographicSourceSelect.addEventListener('change', renderDemographics);
demographicCategorySelect.addEventListener('change', renderDemographics);

document.querySelectorAll('[data-account-period]').forEach((button) => {
  button.addEventListener('click', () => {
    state.accountPeriod = button.dataset.accountPeriod;
    if (state.analytics) {
      renderAccountAnalytics(state.analytics);
    }
  });
});

importFileButton.addEventListener('click', () => importFileInput.click());

clearDataButton.addEventListener('click', async () => {
  const confirmed = window.confirm(
    'Eliminare tutti i post, le metriche, i dati analitici, gli snapshot del feed, i trend e le bozze? Il profilo/voce resta. Questa azione non può essere annullata.'
  );
  if (!confirmed) {
    return;
  }

  clearDataButton.disabled = true;
  let dataCleared = false;
  try {
    await requestJson('/api/data', { method: 'DELETE' });
    dataCleared = true;
    await loadDashboard();
    showToast('Tutti i dati sono stati eliminati.');
  } catch (error) {
    console.error(error);
    showToast(
      dataCleared
        ? 'Dati eliminati, ma non riesco ad aggiornare la dashboard. Ricarica la pagina.'
        : error.message,
      true
    );
  } finally {
    clearDataButton.disabled = false;
  }
});

importFileInput.addEventListener('change', async () => {
  const file = importFileInput.files[0];
  if (!file) {
    return;
  }
  if (!file.name.toLowerCase().endsWith('.xlsx') || file.size > 10 * 1024 * 1024) {
    showToast('Scegli un file .xlsx fino a 10 MB.', true);
    importFileInput.value = '';
    return;
  }

  importFileButton.disabled = true;
  let result;
  try {
    result = await requestJson('/api/import/linkedin', {
      method: 'POST',
      headers: {
        'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      },
      body: await file.arrayBuffer()
    });
  } catch (error) {
    showToast(error.message, true);
    importFileInput.value = '';
    importFileButton.disabled = false;
    return;
  }

  importFileInput.value = '';
  importFileButton.disabled = false;
  showToast(
    `Import completato: ${result.created_posts} nuovi, ${result.updated_posts} aggiornati; snapshot ${formatDate(result.snapshot_date)}.`
  );
  try {
    await loadDashboard();
  } catch (error) {
    console.error(error);
    showToast('Import completato, ma non riesco ad aggiornare la dashboard. Ricarica la pagina.', true);
  }
});

const isStandalone = window.matchMedia('(display-mode: standalone)').matches ||
  window.navigator.standalone === true;
if (isStandalone || isDesktopApp) {
  installAppButton.hidden = true;
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  state.installPrompt = event;
});

if (!isDesktopApp) {
  installAppButton.addEventListener('click', async () => {
    if (!state.installPrompt) {
      const instructions = /iPhone|iPad|iPod/.test(window.navigator.userAgent)
        ? 'Su iPhone o iPad, usa Condividi e scegli “Aggiungi alla schermata Home”.'
        : 'Apri il menu del browser e scegli “Installa LinkedIn Journal” o “Aggiungi app”.';
      showToast(instructions);
      return;
    }

    const prompt = state.installPrompt;
    state.installPrompt = null;
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      if (choice.outcome === 'accepted') {
        installAppButton.hidden = true;
        showToast('LinkedIn Journal è stata installata.');
      } else {
        showToast('Installazione annullata.');
      }
    } catch (error) {
      console.error('Installazione della web app non riuscita:', error);
      showToast('Il browser non è riuscito ad avviare l’installazione.', true);
    }
  });
}

window.addEventListener('appinstalled', () => {
  state.installPrompt = null;
  installAppButton.hidden = true;
  showToast('LinkedIn Journal è stata installata.');
});

if (!isDesktopApp && 'serviceWorker' in window.navigator && window.isSecureContext) {
  window.navigator.serviceWorker.register('/sw.js').catch((error) => {
    console.error('Registrazione del service worker non riuscita:', error);
  });
}

initMainTabs();

loadDashboard().catch((error) => {
  console.error(error);
  showToast(error.message, true);
});
