// Generazione CV mirato senza inventare competenze o esperienze.
// Locale/deterministico di base; provider AI OpenAI-compatibile opzionale
// tramite le stesse variabili d'ambiente già usate per le bozze LinkedIn.

const { extractSkills, profileSkillSet, normalizeText } = require('./jobMatching');

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function reorderSkills(masterSkills, coveredSkills) {
  const covered = new Set(coveredSkills);
  const scored = asArray(masterSkills).map((skill, index) => {
    const extracted = extractSkills(skill);
    const relevant = extracted.some((item) => covered.has(item)) ||
      covered.has(skill);
    return { skill, index, relevant };
  });
  return scored
    .sort((a, b) => Number(b.relevant) - Number(a.relevant) || a.index - b.index)
    .map((item) => item.skill);
}

function relevantExperiences(master, listing, coveredSkills) {
  const haystack = normalizeText([
    listing.title,
    listing.description,
    listing.requirements
  ].join(' '));
  return asArray(master.experiences).map((experience) => {
    const bullets = asArray(experience.bullets);
    const scoredBullets = bullets.map((bullet, index) => {
      const bulletSkills = extractSkills(bullet);
      const skillHits = bulletSkills.filter((skill) => coveredSkills.includes(skill)).length;
      const wordHits = normalizeText(bullet).split(' ')
        .filter((word) => word.length > 4 && haystack.includes(word)).length;
      return { bullet, index, score: skillHits * 10 + wordHits };
    }).sort((a, b) => b.score - a.score || a.index - b.index);
    return {
      title: experience.title || '',
      company: experience.company || '',
      location: experience.location || '',
      period: experience.period || '',
      bullets: scoredBullets.map((item) => item.bullet)
    };
  });
}

function localCvVariant(master, listing) {
  const requestedSkills = extractSkills([
    listing.title,
    listing.description,
    listing.requirements
  ].join('\n'));
  const owned = profileSkillSet(master.skills);
  const covered = requestedSkills.filter((skill) => owned.has(skill));
  const missing = requestedSkills.filter((skill) => !owned.has(skill));
  const skills = reorderSkills(master.skills, covered);
  const company = listing.company_name || 'la vostra azienda';
  const role = listing.title || 'il ruolo proposto';
  const coveredText = covered.length
    ? covered.join(', ')
    : 'sviluppo full-stack, testing e manutenzione di applicazioni web';

  const headline = covered.length
    ? `Full-Stack Web Developer · ${covered.slice(0, 4).join(' · ')}`
    : master.headline;
  const summary = [
    master.summary,
    `Per ${role} porto in particolare esperienza e competenze in ${coveredText}, con attenzione a qualità del codice, testing e rilascio.`
  ].filter(Boolean).join(' ');

  const coverLetter = [
    `Buongiorno,`,
    '',
    `mi candido per la posizione di ${role} presso ${company}. Sono un Full-Stack Web Developer con esperienza nello sviluppo di applicazioni web con PHP, JavaScript/Node.js, Python e database SQL, maturata in Ideainnova a Napoli dal 2022 al 2026.`,
    '',
    `Nel mio lavoro seguo l’intero ciclo di vita del software, dal confronto con il committente al rilascio e alla manutenzione, con attenzione a testing, refactoring e code review anche assistiti da AI. Per questo annuncio ritengo particolarmente pertinenti ${coveredText}.`,
    '',
    missing.length
      ? `Segnalo con trasparenza che ${missing.join(', ')} non risultano tra le competenze già consolidate nel mio CV: sono aree che valuterei e approfondirei in base alle esigenze del ruolo, senza presentarle come esperienza già acquisita.`
      : 'Le principali tecnologie richieste risultano coerenti con il mio profilo; resto disponibile per approfondire esperienze e progetti in un colloquio.',
    '',
    'Grazie per l’attenzione. Resto a disposizione per una call conoscitiva.',
    '',
    master.full_name
  ].join('\n');

  const recruiterMessage = `Buongiorno, sono ${master.full_name}, Full-Stack Web Developer con esperienza in PHP, JavaScript/Node.js, Python e SQL. Ho visto l’annuncio per ${role} presso ${company} e credo che il mio profilo possa essere coerente, in particolare per ${coveredText}. Le invio volentieri il CV e resto disponibile per una breve call. Grazie!`;

  return {
    title: `CV mirato — ${role}${listing.company_name ? ` · ${listing.company_name}` : ''}`,
    headline,
    summary,
    skills,
    experiences: relevantExperiences(master, listing, covered),
    education: asArray(master.education),
    languages: asArray(master.languages),
    covered_keywords: covered,
    missing_keywords: missing,
    cover_letter: coverLetter,
    recruiter_message: recruiterMessage,
    generator: 'locale',
    warning: ''
  };
}

function validateAiVariant(payload, local) {
  const candidate = payload && typeof payload === 'object' ? payload : {};
  const text = (value, fallback, max) =>
    typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : fallback;
  // Competenze, esperienze, keyword coperte/mancanti restano quelle locali:
  // l'AI può rifinire i testi, non aggiungere fatti al CV.
  return {
    ...local,
    headline: text(candidate.headline, local.headline, 240),
    summary: text(candidate.summary, local.summary, 2500),
    cover_letter: text(candidate.cover_letter, local.cover_letter, 6000),
    recruiter_message: text(candidate.recruiter_message, local.recruiter_message, 1500),
    generator: 'ai',
    warning: ''
  };
}

async function generateCvVariant(master, listing, { fetchImpl = fetch } = {}) {
  const local = localCvVariant(master, listing);
  const apiKey = process.env.LINKEDIN_JOURNAL_AI_API_KEY;
  const model = process.env.LINKEDIN_JOURNAL_AI_MODEL;
  if (!apiKey || !model) return local;

  const baseUrl = (process.env.LINKEDIN_JOURNAL_AI_BASE_URL || 'https://api.openai.com/v1')
    .replace(/\/$/, '');
  const prompt = [
    'Rifinisci in italiano headline, sommario, lettera di presentazione e messaggio recruiter per una candidatura.',
    'Restituisci SOLO JSON valido con chiavi headline, summary, cover_letter, recruiter_message.',
    'Non inventare competenze, esperienze, aziende, date, risultati o contatti.',
    'Non dichiarare come possedute le competenze mancanti elencate nel contesto.',
    `Contesto JSON: ${JSON.stringify({
      master: {
        full_name: master.full_name,
        headline: master.headline,
        summary: master.summary,
        skills: master.skills,
        experiences: master.experiences,
        education: master.education,
        languages: master.languages
      },
      listing: {
        title: listing.title,
        company_name: listing.company_name,
        location: listing.location,
        work_mode: listing.work_mode,
        contract_type: listing.contract_type,
        description: String(listing.description || '').slice(0, 6000),
        requirements: String(listing.requirements || '').slice(0, 3000)
      },
      covered_keywords: local.covered_keywords,
      missing_keywords: local.missing_keywords,
      local_draft: {
        headline: local.headline,
        summary: local.summary,
        cover_letter: local.cover_letter,
        recruiter_message: local.recruiter_message
      }
    }).slice(0, 24000)}`
  ].join('\n');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetchImpl(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        messages: [
          { role: 'system', content: 'Rispondi solo con JSON valido.' },
          { role: 'user', content: prompt }
        ]
      }),
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`Provider AI: risposta HTTP ${response.status}.`);
    const payload = await response.json();
    const content = payload.choices && payload.choices[0] &&
      payload.choices[0].message && payload.choices[0].message.content;
    const cleaned = String(content || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    return validateAiVariant(JSON.parse(cleaned), local);
  } catch (error) {
    return {
      ...local,
      warning: `Provider AI non disponibile (${error.message}); usato il generatore locale.`
    };
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = {
  localCvVariant,
  generateCvVariant,
  reorderSkills
};
