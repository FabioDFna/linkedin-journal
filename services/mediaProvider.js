// Media per le bozze: immagini con licenza libera senza chiave, GIF opzionale.
//
// Provider predefinito (auto):
// - GIPHY solo se LINKEDIN_JOURNAL_GIPHY_API_KEY è impostata dall'utente;
// - altrimenti Openverse (API anonima, licenze CC0/PDM/BY/BY-SA), con
//   Wikimedia Commons come secondo tentativo;
// - in caso di errore/timeout/offline, card SVG generata localmente.
// LINKEDIN_JOURNAL_MEDIA_PROVIDER può valere: auto, openverse, wikimedia,
// giphy, local, off. Nessuna chiave è presente nel codice.
//
// Privacy: ai provider esterni viene inviata solo una query generica sul tema
// (es. "software testing code"), mai il testo completo della bozza, la nota
// personale, lo snapshot del feed o il profilo.

const TOPIC_QUERIES = {
  'ai-coding': ['software testing code', 'artificial intelligence programming', 'code review developer'],
  php: ['php programming code', 'legacy software code', 'web developer computer'],
  javascript: ['javascript programming', 'node js developer', 'web development code'],
  python: ['python programming', 'automation computer code', 'python developer'],
  sql: ['database server data', 'sql database technology', 'data center server'],
  'cyber-security': ['cyber security lock', 'computer security network', 'hacker security code'],
  'lavoro-developer': ['software developer working', 'programming team office', 'developer laptop code'],
  generale: ['software development code', 'programming computer', 'developer workspace']
};

const TONE_QUERY_SUFFIX = {
  provocatoria: 'debate discussion',
  ironica: 'funny computer',
  educativa: 'learning education'
};

function hashCode(value) {
  let hash = 0;
  const text = String(value || '');
  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) - hash + text.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
}

function escapeXml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapText(text, maxChars, maxLines) {
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (`${line} ${word}`.trim().length > maxChars && line) {
      lines.push(line);
      line = word;
      if (lines.length >= maxLines) break;
    } else {
      line = `${line} ${word}`.trim();
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/[….\s]+$/, '')}…`;
  }
  return lines.length ? lines : ['Nuovo post'];
}

const CARD_PALETTES = [
  ['#225d43', '#7fb69a', '#f4f8f4'],
  ['#8a4b2f', '#e0a458', '#fff7ef'],
  ['#263d5c', '#7aa2c9', '#f2f7fc'],
  ['#4b3566', '#a58ac7', '#f7f3fc']
];

function localCardMedia(draft, variant = 0) {
  const palette = CARD_PALETTES[(hashCode(`${draft.topic}|${draft.tone}`) + variant) % CARD_PALETTES.length];
  const lines = wrapText(draft.title, 34, 4);
  const toneLabel = {
    provocatoria: 'PROVOCATORIA',
    ironica: 'IRONICA',
    educativa: 'EDUCATIVA'
  }[draft.tone] || 'NUOVO POST';
  const textLines = lines.map((line, index) =>
    `<text x="84" y="${250 + index * 62}" font-family="Segoe UI, Arial, sans-serif" font-size="48" font-weight="700" fill="${palette[2]}">${escapeXml(line)}</text>`
  ).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="627" viewBox="0 0 1200 627">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="${palette[0]}"/><stop offset="1" stop-color="${palette[1]}"/>
  </linearGradient></defs>
  <rect width="1200" height="627" fill="url(#bg)"/>
  <circle cx="1040" cy="90" r="190" fill="rgba(255,255,255,0.14)"/>
  <circle cx="1120" cy="560" r="150" fill="rgba(255,255,255,0.10)"/>
  <text x="84" y="112" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="700" letter-spacing="5" fill="${palette[2]}">${toneLabel}</text>
  ${textLines}
  <text x="84" y="548" font-family="Segoe UI, Arial, sans-serif" font-size="28" fill="${palette[2]}">LinkedIn Journal · bozza da rifinire</text>
</svg>`;
  return {
    type: 'card',
    url: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
    preview_url: '',
    source_url: '',
    source_name: 'Card generata localmente',
    creator: 'LinkedIn Journal',
    license: 'Originale, uso libero',
    license_url: '',
    attribution: 'Card originale generata localmente da LinkedIn Journal.',
    alt_text: `Card grafica con il titolo del post: ${draft.title}`,
    query: '',
    variant
  };
}

function mediaQuery(draft, variant = 0) {
  const queries = TOPIC_QUERIES[draft.topic] || TOPIC_QUERIES.generale;
  const base = queries[(hashCode(draft.tone) + variant) % queries.length];
  return variant > 0 ? `${base} ${TONE_QUERY_SUFFIX[draft.tone] || ''}`.trim() : base;
}

async function fetchJson(url, { fetchImpl = fetch, timeoutMs = 4500, headers = {} } = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      headers: {
        accept: 'application/json',
        'user-agent': 'LinkedInJournal/1.0 (local personal app)',
        ...headers
      },
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function pickResult(results, draft, variant, usedUrls) {
  const usable = results.filter((item) => item && item.url && !usedUrls.has(item.url));
  if (!usable.length) return null;
  return usable[(hashCode(`${draft.title}|${draft.tone}`) + variant) % usable.length];
}

async function fetchOpenverseMedia(draft, variant, usedUrls, fetchImpl) {
  const query = mediaQuery(draft, variant);
  const params = new URLSearchParams({
    q: query,
    page_size: '12',
    license: 'cc0,pdm,by,by-sa',
    filter_dead: 'false',
    mature: 'false'
  });
  const payload = await fetchJson(`https://api.openverse.org/v1/images/?${params}`, { fetchImpl });
  const results = (payload.results || [])
    .filter((item) => item.url && /^https?:\/\//.test(item.url))
    .map((item) => ({
      type: 'image',
      url: item.url,
      preview_url: item.thumbnail || item.url,
      source_url: item.foreign_landing_url || '',
      source_name: item.source ? `Openverse · ${item.source}` : 'Openverse',
      creator: item.creator || '',
      license: [item.license, item.license_version].filter(Boolean).join(' ').toUpperCase(),
      license_url: item.license_url || '',
      attribution: item.attribution ||
        [item.title, item.creator, item.license].filter(Boolean).join(' · '),
      alt_text: item.alt_text || item.title || `Immagine sul tema ${draft.topic}`,
      query,
      variant
    }));
  return pickResult(results, draft, variant, usedUrls);
}

function stripHtml(value) {
  return String(value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

async function fetchWikimediaMedia(draft, variant, usedUrls, fetchImpl) {
  const query = mediaQuery(draft, variant);
  const params = new URLSearchParams({
    action: 'query',
    format: 'json',
    origin: '*',
    generator: 'search',
    gsrsearch: `${query} filetype:bitmap`,
    gsrnamespace: '6',
    gsrlimit: '12',
    prop: 'imageinfo',
    iiprop: 'url|extmetadata',
    iiurlwidth: '1200'
  });
  const payload = await fetchJson(`https://commons.wikimedia.org/w/api.php?${params}`, { fetchImpl });
  const pages = Object.values(payload.query?.pages || {});
  const results = pages.map((page) => {
    const info = page.imageinfo?.[0] || {};
    const meta = info.extmetadata || {};
    const license = stripHtml(meta.LicenseShortName?.value || meta.UsageTerms?.value || '');
    return {
      type: 'image',
      url: info.thumburl || info.url || '',
      preview_url: info.thumburl || info.url || '',
      source_url: info.descriptionurl || '',
      source_name: 'Wikimedia Commons',
      creator: stripHtml(meta.Artist?.value || ''),
      license,
      license_url: meta.LicenseUrl?.value || '',
      attribution: [stripHtml(page.title.replace(/^File:/, '')), stripHtml(meta.Artist?.value || ''), license]
        .filter(Boolean).join(' · '),
      alt_text: stripHtml(meta.ImageDescription?.value || page.title.replace(/^File:/, '')),
      query,
      variant,
      _licenseOk: /^(CC0|Public domain|CC BY|CC BY-SA)/i.test(license)
    };
  }).filter((item) => item.url && item._licenseOk);
  const picked = pickResult(results, draft, variant, usedUrls);
  if (picked) delete picked._licenseOk;
  return picked;
}

async function fetchGiphyMedia(draft, variant, usedUrls, fetchImpl) {
  const apiKey = process.env.LINKEDIN_JOURNAL_GIPHY_API_KEY;
  if (!apiKey) return null;
  const query = mediaQuery(draft, variant);
  const params = new URLSearchParams({
    api_key: apiKey,
    q: query,
    limit: '12',
    offset: String((variant % 5) * 12),
    rating: 'g',
    lang: 'en'
  });
  const payload = await fetchJson(`https://api.giphy.com/v1/gifs/search?${params}`, { fetchImpl });
  const results = (payload.data || []).map((item) => ({
    type: 'gif',
    url: item.images?.original?.url || item.images?.downsized_medium?.url || '',
    preview_url: item.images?.fixed_height?.url || item.images?.original?.url || '',
    source_url: item.url || '',
    source_name: 'GIPHY',
    creator: item.username || '',
    license: 'Vedi termini GIPHY / fonte originale',
    license_url: 'https://support.giphy.com/hc/en-us/articles/360020027752',
    attribution: [item.title, item.username ? `via GIPHY (${item.username})` : 'via GIPHY']
      .filter(Boolean).join(' · '),
    alt_text: item.alt_text || item.title || `GIF sul tema ${draft.topic}`,
    query,
    variant
  })).filter((item) => item.url);
  return pickResult(results, draft, variant, usedUrls);
}

async function chooseMedia(draft, { variant = 0, usedUrls = new Set(), fetchImpl = fetch } = {}) {
  const provider = String(process.env.LINKEDIN_JOURNAL_MEDIA_PROVIDER || 'auto').toLowerCase();
  if (provider === 'local' || provider === 'off') {
    return localCardMedia(draft, variant);
  }

  const attempts = [];
  if (provider === 'giphy' || (provider === 'auto' && process.env.LINKEDIN_JOURNAL_GIPHY_API_KEY)) {
    attempts.push(fetchGiphyMedia);
  }
  if (provider === 'auto' || provider === 'openverse') attempts.push(fetchOpenverseMedia);
  if (provider === 'auto' || provider === 'openverse' || provider === 'wikimedia') {
    attempts.push(fetchWikimediaMedia);
  }

  for (const attempt of attempts) {
    try {
      const media = await attempt(draft, variant, usedUrls, fetchImpl);
      if (media) {
        usedUrls.add(media.url);
        return media;
      }
    } catch {
      // Fallback silenzioso al provider successivo / card locale: la
      // generazione delle bozze non deve mai fallire per il media.
    }
  }
  return localCardMedia(draft, variant);
}

async function chooseMediaForDrafts(drafts, options = {}) {
  const usedUrls = new Set();
  const media = [];
  for (const draft of drafts) {
    media.push(await chooseMedia(draft, { ...options, variant: 0, usedUrls }));
  }
  return media;
}

module.exports = {
  TOPIC_QUERIES,
  localCardMedia,
  mediaQuery,
  fetchOpenverseMedia,
  fetchWikimediaMedia,
  fetchGiphyMedia,
  chooseMedia,
  chooseMediaForDrafts
};
