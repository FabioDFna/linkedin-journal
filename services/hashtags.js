// Hashtag sobri e pertinenti per le bozze LinkedIn: 3-5, senza spam.

const TOPIC_HASHTAGS = {
  'ai-coding': ['#AgenticCoding', '#SoftwareTesting', '#CodeReview', '#IntelligenzaArtificiale', '#SviluppoSoftware'],
  php: ['#PHP', '#CodiceLegacy', '#WebDevelopment', '#SicurezzaWeb', '#FullStackDeveloper'],
  javascript: ['#JavaScript', '#NodeJS', '#WebDevelopment', '#BackendDevelopment', '#SviluppoSoftware'],
  python: ['#Python', '#Automazione', '#SviluppoSoftware', '#CyberSecurity', '#Programmazione'],
  sql: ['#SQL', '#Database', '#SicurezzaWeb', '#BackendDevelopment', '#SviluppoSoftware'],
  'cyber-security': ['#CyberSecurity', '#SicurezzaWeb', '#SviluppoSoftware', '#WebDevelopment', '#ProgrammazioneSicura'],
  'lavoro-developer': ['#SviluppoSoftware', '#FullStackDeveloper', '#CarrieraTech', '#Programmazione', '#WebDevelopment'],
  generale: ['#SviluppoSoftware', '#Programmazione', '#WebDevelopment', '#FullStackDeveloper', '#Tecnologia']
};

const TONE_HASHTAGS = {
  provocatoria: '#OpinioniTech',
  ironica: '#VitaDaDeveloper',
  educativa: '#ImparareAProgrammare'
};

const STOP_WORDS = new Set([
  'il', 'lo', 'la', 'i', 'gli', 'le', 'un', 'uno', 'una', 'di', 'da', 'a', 'in',
  'con', 'su', 'per', 'tra', 'fra', 'e', 'o', 'ma', 'che', 'non', 'piu', 'come',
  'the', 'and', 'for', 'with', 'from', 'this', 'that'
]);

function normalizeHashtag(value) {
  if (typeof value !== 'string') return null;
  const cleaned = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^#+/, '')
    .trim();
  if (!cleaned) return null;
  if (/^[A-Za-z][A-Za-z0-9]{1,39}$/.test(cleaned)) {
    return `#${cleaned.charAt(0).toUpperCase()}${cleaned.slice(1)}`;
  }

  // Accetta "#NodeJS", "Node JS", "node-js" e produce camelCase leggibile,
  // preservando acronimi già maiuscoli come PHP, SQL e AI.
  const words = cleaned
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .filter((word) => !STOP_WORDS.has(word.toLowerCase()));
  if (!words.length) return null;

  const tag = words.map((word, index) => {
    if (/^[A-Z0-9]{2,}$/.test(word)) return word;
    const lower = word.toLowerCase();
    return index === 0 && words.length === 1
      ? lower.charAt(0).toUpperCase() + lower.slice(1)
      : lower.charAt(0).toUpperCase() + lower.slice(1);
  }).join('');

  if (!/^[A-Za-z][A-Za-z0-9]{1,39}$/.test(tag)) return null;
  return `#${tag}`;
}

function normalizeHashtags(values, { min = 0, max = 5 } = {}) {
  const rawValues = Array.isArray(values)
    ? values
    : String(values || '').split(/[\s,;]+/);
  const seen = new Set();
  const hashtags = [];
  for (const rawValue of rawValues) {
    const hashtag = normalizeHashtag(rawValue);
    if (!hashtag) continue;
    const key = hashtag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    hashtags.push(hashtag);
    if (hashtags.length >= max) break;
  }
  return hashtags.length >= min ? hashtags : null;
}

function hashtagsForDraft({ topic = 'generale', tone = 'educativa', skills = '' } = {}) {
  const topicTags = TOPIC_HASHTAGS[topic] || TOPIC_HASHTAGS.generale;
  const candidates = [
    ...topicTags.slice(0, 3),
    TONE_HASHTAGS[tone],
    topicTags[3]
  ];
  const skillText = String(skills).toLowerCase();
  if (skillText.includes('php') && !candidates.includes('#PHP') && topic !== 'php') {
    candidates.splice(4, 0, '#PHP');
  }
  return normalizeHashtags(candidates, { min: 3, max: 5 }) || TOPIC_HASHTAGS.generale.slice(0, 4);
}

function ensureHashtags(values, fallbackContext) {
  const normalized = normalizeHashtags(values, { min: 3, max: 5 });
  return normalized || hashtagsForDraft(fallbackContext);
}

module.exports = {
  TOPIC_HASHTAGS,
  normalizeHashtag,
  normalizeHashtags,
  hashtagsForDraft,
  ensureHashtags
};
