const numberFormatter = new Intl.NumberFormat('it-IT');
const TOTALS_VIEW = 'totals';
const state = {
  posts: [],
  chart: null,
  accountChart: null,
  accountPeriod: 'week',
  analytics: null,
  demographics: [],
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
const isDesktopApp = Boolean(window.linkedinJournalDesktop);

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
  const response = isDesktopApp
    ? await window.linkedinJournalDesktop.requestJson(url, options)
    : await fetch(url, options);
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

async function loadDashboard() {
  const selectedChartPost = chartPostSelect.value;
  const [summary, posts, analytics] = await Promise.all([
    requestJson('/api/posts/dashboard'),
    requestJson('/api/posts'),
    requestJson('/api/analytics')
  ]);
  state.posts = posts;
  renderSummary(summary);
  renderPosts();
  renderAccountAnalytics(analytics);
  fillChartPostSelect(selectedChartPost);
  await loadChart();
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
  editMetricsDialog.showModal();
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
  document.querySelector(`#${buttonId}`).addEventListener('click', () => editMetricsDialog.close());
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
    showToast(error.message, true);
    return;
  } finally {
    button.disabled = false;
  }

  editMetricsDialog.close();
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
    'Eliminare tutti i post, le metriche e i dati analitici? Questa azione non può essere annullata.'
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

loadDashboard().catch((error) => {
  console.error(error);
  showToast(error.message, true);
});
