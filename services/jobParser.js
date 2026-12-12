// Parsing euristico di un annuncio incollato dall'utente.
// Il risultato è sempre una bozza modificabile: nessuna candidatura automatica
// e nessun dato viene salvato finché l'utente non conferma il form.

const { extractSkills, inferSeniority } = require('./jobMatching');

function cleanLine(value, max = 240) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function firstMatch(text, patterns) {
  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match && match[1]) return cleanLine(match[1]);
  }
  return '';
}

function parseSalary(text) {
  const normalized = text.replace(/\./g, '').replace(/,/g, '.');
  const range = normalized.match(
    /(?:ral|salary|stipendio|retribuzione)[^\d]{0,30}(?:€|eur)?\s*(\d{4,6})\s*(?:-|–|a|to)\s*(?:€|eur)?\s*(\d{4,6})/i
  );
  if (range) {
    return { salary_min: Number(range[1]), salary_max: Number(range[2]) };
  }
  const single = normalized.match(
    /(?:ral|salary|stipendio|retribuzione)[^\d]{0,30}(?:€|eur)?\s*(\d{4,6})/i
  );
  if (single) {
    return { salary_min: Number(single[1]), salary_max: Number(single[1]) };
  }
  const kRange = text.match(/(?:€|eur)?\s*(\d{2,3})\s*k\s*(?:-|–|a|to)\s*(?:€|eur)?\s*(\d{2,3})\s*k/i);
  if (kRange) {
    return {
      salary_min: Number(kRange[1]) * 1000,
      salary_max: Number(kRange[2]) * 1000
    };
  }
  return { salary_min: null, salary_max: null };
}

function parseJobText(rawText, sourceUrl = '') {
  const text = String(rawText || '').replace(/\r\n/g, '\n').trim().slice(0, 30000);
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  const title = firstMatch(text, [
    /(?:titolo|ruolo|posizione|job title|role)\s*[:\-]\s*(.+)/i
  ]) || cleanLine(lines[0] || '', 240);
  const company = firstMatch(text, [
    /(?:azienda|company|employer|società)\s*[:\-]\s*(.+)/i,
    /\bpresso\s+([A-ZÀ-ÖØ-Þ][^\n,.;]{2,80})/,
    /\bat\s+([A-Z][^\n,.;]{2,80})/
  ]);
  const location = firstMatch(text, [
    /(?:sede|location|luogo|city)\s*[:\-]\s*(.+)/i
  ]);
  const contract = firstMatch(text, [
    /(?:contratto|contract|employment type|tipo di impiego)\s*[:\-]\s*(.+)/i,
    /\b(tempo indeterminato|tempo determinato|full[- ]time|part[- ]time|partita iva|freelance|stage|tirocinio)\b/i
  ]);

  let workMode = '';
  if (/\b(remoto|remote|full remote|smart working)\b/i.test(text)) workMode = 'remoto';
  if (/\b(ibrido|hybrid)\b/i.test(text)) workMode = 'ibrido';
  if (/\b(in presenza|on[- ]site|onsite|presso la sede)\b/i.test(text) && !workMode) {
    workMode = 'presenza';
  }

  const requirementsSection = firstMatch(text, [
    /(?:requisiti|requirements|must have|competenze richieste)\s*[:\-]?\s*\n?([\s\S]{0,2500}?)(?:\n\s*(?:offriamo|benefit|come candidarsi|about|chi siamo)\b|$)/i
  ]);
  const skills = extractSkills(text);
  const salary = parseSalary(text);

  return {
    title,
    company_name: company,
    location,
    work_mode: workMode,
    contract_type: contract,
    seniority: inferSeniority(`${title}\n${text.slice(0, 3000)}`),
    salary_min: salary.salary_min,
    salary_max: salary.salary_max,
    salary_currency: /\$|usd/i.test(text) ? 'USD' : 'EUR',
    source: 'Incollato manualmente',
    source_url: String(sourceUrl || '').trim(),
    description: text.slice(0, 12000),
    requirements: (requirementsSection || skills.join(', ')).slice(0, 4000),
    published_at: null,
    expires_at: null,
    notes: 'Bozza da testo incollato: verifica i campi prima di salvare.',
    detected_skills: skills
  };
}

module.exports = { parseJobText, parseSalary };
