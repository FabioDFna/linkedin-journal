// Matching trasparente tra annunci e profilo professionale.
// Il punteggio ordina e spiega: non esclude mai automaticamente un annuncio.

const SKILL_TAXONOMY = [
  ['PHP', ['php', 'laravel', 'symfony', 'wordpress']],
  ['JavaScript', ['javascript', 'js', 'ecmascript']],
  ['TypeScript', ['typescript', 'ts']],
  ['Node.js', ['node.js', 'nodejs', 'node', 'express', 'nestjs', 'nest.js']],
  ['Python', ['python', 'django', 'flask', 'fastapi']],
  ['SQL', ['sql', 'mysql', 'postgresql', 'postgres', 'sqlite', 'mariadb']],
  ['React', ['react', 'next.js', 'nextjs']],
  ['Vue.js', ['vue.js', 'vuejs', 'vue', 'nuxt']],
  ['Angular', ['angular']],
  ['Java', ['java', 'spring', 'spring boot']],
  ['C#', ['c#', '.net', 'asp.net']],
  ['Go', ['golang', 'go']],
  ['Ruby', ['ruby', 'rails', 'ruby on rails']],
  ['Docker', ['docker', 'container', 'kubernetes', 'k8s']],
  ['AWS', ['aws', 'amazon web services']],
  ['Azure', ['azure']],
  ['Google Cloud', ['google cloud', 'gcp']],
  ['Git', ['git', 'github', 'gitlab', 'version control']],
  ['Testing', ['testing', 'unit test', 'test automation', 'jest', 'phpunit', 'pytest', 'tdd']],
  ['REST API', ['rest api', 'restful', 'api rest', 'web api']],
  ['GraphQL', ['graphql']],
  ['Agentic coding', ['agentic coding', 'ai coding', 'coding agent', 'ai agent', 'agenti ai']],
  ['Cyber security', ['cyber security', 'cybersecurity', 'sicurezza informatica', 'owasp', 'penetration testing']],
  ['HTML/CSS', ['html', 'css', 'frontend', 'front-end']],
  ['Linux', ['linux', 'unix']],
  ['DevOps', ['devops', 'ci/cd', 'continuous integration', 'continuous delivery']],
  ['Machine learning', ['machine learning', 'ml', 'data science']],
  ['MongoDB', ['mongodb', 'mongo']],
  ['Redis', ['redis']],
  ['Agile/Scrum', ['agile', 'scrum', 'kanban']]
];

const PROFILE_SKILL_ALIASES = new Map([
  ['javascript/node.js', ['JavaScript', 'Node.js']],
  ['javascript / node.js', ['JavaScript', 'Node.js']],
  ['sviluppo full-stack', []],
  ['testing assistito da ai', ['Testing', 'Agentic coding']],
  ['refactoring assistito da ai', ['Agentic coding']],
  ['code review', []],
  ['cyber security (percorso di studio)', ['Cyber security']]
]);

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9+#.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function containsAlias(haystack, alias) {
  const normalizedAlias = normalizeText(alias);
  if (!normalizedAlias) return false;
  const padded = ` ${haystack} `;
  return padded.includes(` ${normalizedAlias} `) ||
    padded.includes(` ${normalizedAlias}.`) ||
    haystack === normalizedAlias;
}

function extractSkills(text) {
  const haystack = normalizeText(text);
  const found = [];
  for (const [skill, aliases] of SKILL_TAXONOMY) {
    if (aliases.some((alias) => containsAlias(haystack, alias))) {
      found.push(skill);
    }
  }
  return found;
}

function profileSkillSet(profileSkills) {
  const result = new Set();
  const rawSkills = Array.isArray(profileSkills)
    ? profileSkills
    : String(profileSkills || '').split(/[,;\n]/);
  for (const raw of rawSkills) {
    const value = String(raw || '').trim();
    if (!value) continue;
    const mapped = PROFILE_SKILL_ALIASES.get(value.toLowerCase());
    if (mapped) {
      mapped.forEach((skill) => result.add(skill));
      continue;
    }
    const extracted = extractSkills(value);
    if (extracted.length) {
      extracted.forEach((skill) => result.add(skill));
    } else {
      result.add(value);
    }
  }
  return result;
}

function inferSeniority(text) {
  const value = normalizeText(text);
  if (/\b(principal|staff|lead|architect|manager|head)\b/.test(value)) return 'lead';
  if (/\b(senior|sr|esperto|5\+|6\+|7\+|8\+|10\+)\b/.test(value)) return 'senior';
  if (/\b(junior|jr|entry level|neolaureat|stage|intern|tirocin)\b/.test(value)) return 'junior';
  if (/\b(mid|middle|intermediate|2\+|3\+|4\+)\b/.test(value)) return 'mid';
  return '';
}

function scoreListing(listing, profileSkills) {
  const text = [
    listing.title,
    listing.description,
    listing.requirements,
    listing.contract_type,
    listing.seniority
  ].filter(Boolean).join('\n');
  const requestedSkills = extractSkills(text);
  const ownedSkills = profileSkillSet(profileSkills);
  const coveredSkills = requestedSkills.filter((skill) => ownedSkills.has(skill));
  const missingSkills = requestedSkills.filter((skill) => !ownedSkills.has(skill));

  const breakdown = [];

  let skillsScore;
  let skillsNote;
  if (!requestedSkills.length) {
    skillsScore = 18;
    skillsNote = 'Nessuna tecnologia riconosciuta nel testo: verifica manuale consigliata.';
  } else {
    skillsScore = Math.round((coveredSkills.length / requestedSkills.length) * 40);
    skillsNote = coveredSkills.length
      ? `Coperte: ${coveredSkills.join(', ')}.`
      : 'Nessuna competenza del profilo riconosciuta tra quelle richieste.';
    if (missingSkills.length) {
      skillsNote += ` Mancanti o da verificare: ${missingSkills.join(', ')}.`;
    }
  }
  breakdown.push({
    key: 'competenze',
    label: 'Competenze',
    score: skillsScore,
    max: 40,
    note: skillsNote
  });

  const title = normalizeText(listing.title);
  let roleScore = 6;
  let roleNote = 'Ruolo non chiaramente full-stack/web: da valutare manualmente.';
  if (/(full stack|full-stack|web developer|software developer|software engineer|backend|back end|php developer|node)/.test(title)) {
    roleScore = 15;
    roleNote = 'Titolo coerente con il profilo Full-Stack Web Developer.';
  } else if (/(developer|engineer|programmatore|sviluppatore|frontend|front end)/.test(title)) {
    roleScore = 11;
    roleNote = 'Ruolo da developer, con coerenza parziale da verificare nella descrizione.';
  }
  breakdown.push({ key: 'ruolo', label: 'Ruolo', score: roleScore, max: 15, note: roleNote });

  const seniority = normalizeText(listing.seniority) || inferSeniority(text);
  let experienceScore = 8;
  let experienceNote = 'Seniority non dichiarata: nessun segnale forte pro o contro.';
  if (/junior|entry|stage|intern|tirocin/.test(seniority)) {
    experienceScore = 7;
    experienceNote = 'Livello junior/stage: possibile, ma potrebbe essere sotto il profilo attuale.';
  } else if (/mid|middle|intermediate/.test(seniority)) {
    experienceScore = 12;
    experienceNote = 'Seniority intermedia coerente con l’esperienza maturata dal 2022.';
  } else if (/senior/.test(seniority)) {
    experienceScore = 8;
    experienceNote = 'Ruolo senior: da confrontare con anni e responsabilità richiesti.';
  } else if (/lead|principal|staff|manager|architect|head/.test(seniority)) {
    experienceScore = 4;
    experienceNote = 'Ruolo lead/manageriale: possibile salto, ma richiede verifica attenta.';
  }
  breakdown.push({
    key: 'esperienza',
    label: 'Esperienza / seniority',
    score: experienceScore,
    max: 12,
    note: experienceNote
  });

  let modeScore = 6;
  let modeNote = 'Modalità o sede non sufficientemente descritte.';
  if (listing.work_mode === 'remoto') {
    modeScore = 10;
    modeNote = 'Lavoro remoto dichiarato.';
  } else if (listing.work_mode === 'ibrido') {
    modeScore = 8;
    modeNote = `Ibrido${listing.location ? ` a ${listing.location}` : ''}: valuta trasferta o trasferimento.`;
  } else if (listing.work_mode === 'presenza') {
    modeScore = 6;
    modeNote = `Presenza${listing.location ? ` a ${listing.location}` : ''}: nessuna esclusione automatica, scelta personale.`;
  } else if (listing.location) {
    modeScore = 7;
    modeNote = `Sede indicata: ${listing.location}; modalità da verificare.`;
  }
  breakdown.push({
    key: 'modalita_sede',
    label: 'Modalità / sede',
    score: modeScore,
    max: 10,
    note: modeNote
  });

  const contract = normalizeText(listing.contract_type);
  let contractScore = 5;
  let contractNote = 'Contratto non dichiarato.';
  if (/(indeterminato|permanent|full time|full-time|dipendente|employee)/.test(contract)) {
    contractScore = 10;
    contractNote = 'Contratto da dipendente/full-time dichiarato.';
  } else if (/(determinato|fixed term|temporary)/.test(contract)) {
    contractScore = 6;
    contractNote = 'Contratto a termine: valuta durata e prospettive.';
  } else if (/(p iva|partita iva|freelance|contractor|consulenza|contract)/.test(contract)) {
    contractScore = 3;
    contractNote = 'Collaborazione/consulenza: non esclusa automaticamente, ma diversa dal ruolo dipendente.';
  } else if (/(stage|intern|tirocin)/.test(contract)) {
    contractScore = 2;
    contractNote = 'Stage/tirocinio dichiarato.';
  }
  breakdown.push({
    key: 'contratto',
    label: 'Contratto',
    score: contractScore,
    max: 10,
    note: contractNote
  });

  let languageScore = 4;
  let languageNote = 'Requisiti linguistici non espliciti.';
  if (/\b(inglese|english)\b/.test(normalizeText(text))) {
    if (/\b(c1|c2|fluent|fluente|madrelingua|native)\b/.test(normalizeText(text))) {
      languageScore = 3;
      languageNote = 'Inglese avanzato/fluente richiesto: profilo attuale B2, da verificare.';
    } else {
      languageScore = 6;
      languageNote = 'Inglese richiesto senza livello avanzato esplicito: profilo B2 potenzialmente coerente.';
    }
  } else if (/\b(italiano|italian)\b/.test(normalizeText(text))) {
    languageScore = 6;
    languageNote = 'Italiano richiesto: madrelingua.';
  }
  breakdown.push({
    key: 'lingua',
    label: 'Lingua',
    score: languageScore,
    max: 6,
    note: languageNote
  });

  const redFlags = [];
  if (!listing.company_name) redFlags.push('Azienda non indicata');
  if (!listing.source_url) redFlags.push('Link originale assente');
  if (!listing.description || listing.description.length < 180) {
    redFlags.push('Descrizione breve o assente');
  }
  if (!listing.contract_type) redFlags.push('Contratto non dichiarato');
  if (listing.salary_min === null || listing.salary_min === undefined) {
    redFlags.push('RAL/salario non dichiarato');
  }
  if (requestedSkills.length >= 12) {
    redFlags.push('Molte tecnologie richieste: possibile annuncio generico');
  }
  const completenessScore = Math.max(0, 7 - redFlags.length);
  breakdown.push({
    key: 'completezza',
    label: 'Completezza dati / red flag',
    score: completenessScore,
    max: 7,
    note: redFlags.length ? redFlags.join('; ') + '.' : 'Annuncio completo nei campi principali.'
  });

  const score = Math.max(0, Math.min(100,
    breakdown.reduce((total, item) => total + item.score, 0)
  ));

  return {
    score,
    breakdown,
    requested_skills: requestedSkills,
    covered_skills: coveredSkills,
    missing_skills: missingSkills,
    red_flags: redFlags
  };
}

function dedupeKey(listing) {
  const url = String(listing.source_url || '').trim().toLowerCase().replace(/\/$/, '');
  if (url) return `url:${url}`;
  return [
    'listing',
    normalizeText(listing.company_name),
    normalizeText(listing.title),
    normalizeText(listing.location)
  ].join(':');
}

module.exports = {
  SKILL_TAXONOMY,
  normalizeText,
  extractSkills,
  profileSkillSet,
  inferSeniority,
  scoreListing,
  dedupeKey
};
