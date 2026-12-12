// Statistiche e apprendimento dai rifiuti per il tab Lavoro.
// Calcoli locali e trasparenti; nessuna causalità certa viene affermata.

const { extractSkills, profileSkillSet } = require('./jobMatching');

// Rifiutata/nessuna risposta/ritirata contano come candidature solo se
// esiste applied_at: un annuncio scartato in valutazione non deve gonfiare
// il funnel. Analogamente una rifiutata conta come risposta solo con
// response_at registrato dalla transizione di stato.
const APPLIED_STATUSES = new Set([
  'inviata', 'risposta', 'call', 'colloquio_tecnico', 'colloquio_finale',
  'offerta', 'assunto'
]);
const RESPONSE_STATUSES = new Set([
  'risposta', 'call', 'colloquio_tecnico', 'colloquio_finale',
  'offerta', 'assunto'
]);
const CALL_STATUSES = new Set([
  'call', 'colloquio_tecnico', 'colloquio_finale', 'offerta', 'assunto'
]);
const INTERVIEW_STATUSES = new Set([
  'colloquio_tecnico', 'colloquio_finale', 'offerta', 'assunto'
]);
const OFFER_STATUSES = new Set(['offerta', 'assunto']);

function dateKey(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function startOfWeek(date) {
  const copy = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() - day + 1);
  return copy;
}

function percentage(numerator, denominator) {
  return denominator ? Math.round((numerator / denominator) * 1000) / 10 : null;
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function reachedStatus(listing, eventsByListing, statuses) {
  if (statuses.has(listing.status)) return true;
  return (eventsByListing.get(listing.id) || [])
    .some((event) => statuses.has(event.status_to));
}

function breakdown(listings, keyFn) {
  const groups = new Map();
  for (const listing of listings) {
    const key = String(keyFn(listing) || 'Non indicato').trim() || 'Non indicato';
    const group = groups.get(key) || { label: key, total: 0, applied: 0, responses: 0, calls: 0, offers: 0 };
    group.total += 1;
    if (listing.applied_at || APPLIED_STATUSES.has(listing.status)) group.applied += 1;
    if (listing.response_at || RESPONSE_STATUSES.has(listing.status)) group.responses += 1;
    if (CALL_STATUSES.has(listing.status)) group.calls += 1;
    if (OFFER_STATUSES.has(listing.status)) group.offers += 1;
    groups.set(key, group);
  }
  return [...groups.values()]
    .map((group) => ({
      ...group,
      response_rate: percentage(group.responses, group.applied)
    }))
    .sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'it'));
}

function computeJobStats(listings, events, settings, now = new Date()) {
  const eventsByListing = new Map();
  for (const event of events) {
    const list = eventsByListing.get(event.listing_id) || [];
    list.push(event);
    eventsByListing.set(event.listing_id, list);
  }

  const todayKey = now.toISOString().slice(0, 10);
  const weekStart = startOfWeek(now);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const appliedListings = listings.filter((listing) =>
    listing.applied_at || reachedStatus(listing, eventsByListing, APPLIED_STATUSES)
  );
  const appliedDates = appliedListings
    .map((listing) => {
      if (listing.applied_at) return new Date(listing.applied_at);
      const event = (eventsByListing.get(listing.id) || [])
        .find((item) => APPLIED_STATUSES.has(item.status_to));
      return event ? new Date(event.event_at) : null;
    })
    .filter((date) => date && !Number.isNaN(date.getTime()));

  const last30Days = [];
  for (let offset = 29; offset >= 0; offset -= 1) {
    const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - offset));
    const key = date.toISOString().slice(0, 10);
    last30Days.push({
      date: key,
      applications: appliedDates.filter((item) => dateKey(item) === key).length
    });
  }

  const funnel = {
    evaluated: listings.length,
    to_apply: listings.filter((listing) =>
      reachedStatus(listing, eventsByListing, new Set(['da_candidare'])) ||
      appliedListings.includes(listing)
    ).length,
    applied: appliedListings.length,
    responses: listings.filter((listing) =>
      listing.response_at || reachedStatus(listing, eventsByListing, RESPONSE_STATUSES)
    ).length,
    calls: listings.filter((listing) =>
      reachedStatus(listing, eventsByListing, CALL_STATUSES)
    ).length,
    interviews: listings.filter((listing) =>
      reachedStatus(listing, eventsByListing, INTERVIEW_STATUSES)
    ).length,
    offers: listings.filter((listing) =>
      reachedStatus(listing, eventsByListing, OFFER_STATUSES)
    ).length,
    hired: listings.filter((listing) => listing.status === 'assunto').length
  };

  const responseTimes = listings
    .filter((listing) => listing.applied_at && listing.response_at)
    .map((listing) =>
      (new Date(listing.response_at).getTime() - new Date(listing.applied_at).getTime()) / 86400000
    )
    .filter((days) => Number.isFinite(days) && days >= 0);

  const outcomeReasons = breakdown(
    listings.filter((listing) =>
      ['rifiutata', 'nessuna_risposta', 'ritirata', 'scaduta'].includes(listing.status) ||
      listing.outcome_reason
    ),
    (listing) => listing.outcome_reason || listing.status
  );

  const weeklyApplications = appliedDates.filter((date) => date >= weekStart).length;
  const weeklyGoal = Number(settings && settings.weekly_goal) || 0;

  return {
    totals: {
      listings: listings.length,
      applications_today: appliedDates.filter((date) => dateKey(date) === todayKey).length,
      applications_week: weeklyApplications,
      applications_month: appliedDates.filter((date) => date >= monthStart).length,
      applications_total: appliedListings.length
    },
    last_30_days: last30Days,
    funnel,
    conversion: {
      response_rate: percentage(funnel.responses, funnel.applied),
      call_rate: percentage(funnel.calls, funnel.applied),
      interview_rate: percentage(funnel.interviews, funnel.applied),
      offer_rate: percentage(funnel.offers, funnel.applied),
      call_from_response_rate: percentage(funnel.calls, funnel.responses)
    },
    response_time_days: {
      count: responseTimes.length,
      average: responseTimes.length
        ? Math.round((responseTimes.reduce((sum, value) => sum + value, 0) / responseTimes.length) * 10) / 10
        : null,
      median: responseTimes.length
        ? Math.round(median(responseTimes) * 10) / 10
        : null
    },
    by_source: breakdown(listings, (listing) => listing.source),
    by_role_technology: breakdown(listings, (listing) => {
      const skills = extractSkills(`${listing.title} ${listing.requirements}`);
      return skills[0] || listing.title;
    }),
    by_location_mode: breakdown(listings, (listing) =>
      [listing.work_mode, listing.location].filter(Boolean).join(' · ')
    ),
    by_contract: breakdown(listings, (listing) => listing.contract_type),
    outcome_reasons: outcomeReasons,
    weekly_goal: {
      goal: weeklyGoal,
      applications: weeklyApplications,
      remaining: Math.max(0, weeklyGoal - weeklyApplications),
      progress_pct: weeklyGoal ? Math.min(100, Math.round((weeklyApplications / weeklyGoal) * 100)) : null
    }
  };
}

function computeLearning(listings, profileSkills) {
  const owned = profileSkillSet(profileSkills);
  const negativeStatuses = new Set(['rifiutata', 'nessuna_risposta', 'scaduta']);
  const groups = new Map();

  for (const listing of listings) {
    const requested = extractSkills([
      listing.title,
      listing.description,
      listing.requirements
    ].join('\n'));
    for (const skill of requested) {
      if (owned.has(skill)) continue;
      const group = groups.get(skill) || {
        skill,
        total: 0,
        negative: 0,
        discarded: 0,
        examples: []
      };
      group.total += 1;
      if (negativeStatuses.has(listing.status)) group.negative += 1;
      if (listing.outcome_reason && /scart|non in linea|requisit/i.test(listing.outcome_reason)) {
        group.discarded += 1;
      }
      if (group.examples.length < 3) {
        group.examples.push({
          id: listing.id,
          title: listing.title,
          company_name: listing.company_name,
          status: listing.status
        });
      }
      groups.set(skill, group);
    }
  }

  const topics = [...groups.values()]
    .map((group) => ({
      ...group,
      priority_score: group.total + group.negative * 2 + group.discarded,
      suggestion: `Approfondisci ${group.skill} con un mini-progetto verificabile e documenta cosa hai imparato.`,
      caveat: 'Frequenza osservata negli annunci: non dimostra che questa competenza abbia causato rifiuti o mancate risposte.'
    }))
    .sort((a, b) => b.priority_score - a.priority_score || b.total - a.total)
    .slice(0, 12);

  return { topics };
}

function computeReminders(listings, now = new Date()) {
  const today = now.toISOString().slice(0, 10);
  const inSevenDays = new Date(now.getTime() + 7 * 86400000).toISOString().slice(0, 10);
  const reminders = [];

  for (const listing of listings) {
    const closed = ['assunto', 'rifiutata', 'ritirata', 'scaduta'].includes(listing.status);
    if (!closed && listing.expires_at) {
      const expiry = dateKey(listing.expires_at);
      if (expiry && expiry <= inSevenDays) {
        reminders.push({
          type: expiry < today ? 'scadenza_superata' : 'scadenza_annuncio',
          listing_id: listing.id,
          title: listing.title,
          company_name: listing.company_name,
          date: expiry,
          action: expiry < today
            ? 'Verifica se l’annuncio è ancora aperto o segna l’esito.'
            : 'Valuta la candidatura prima della scadenza.'
        });
      }
    }
    if (!closed && listing.next_action_at) {
      const actionDate = dateKey(listing.next_action_at);
      if (actionDate && actionDate <= inSevenDays) {
        reminders.push({
          type: actionDate < today ? 'azione_scaduta' : 'prossima_azione',
          listing_id: listing.id,
          title: listing.title,
          company_name: listing.company_name,
          date: actionDate,
          action: listing.next_action || 'Completa la prossima azione registrata.'
        });
      }
    }
    if (listing.status === 'inviata' && listing.applied_at && !listing.response_at) {
      const applied = new Date(listing.applied_at);
      const days = Math.floor((now.getTime() - applied.getTime()) / 86400000);
      if (days >= 7) {
        reminders.push({
          type: 'follow_up',
          listing_id: listing.id,
          title: listing.title,
          company_name: listing.company_name,
          date: dateKey(listing.applied_at),
          action: `Follow-up da valutare: candidatura inviata ${days} giorni fa, nessuna risposta registrata.`
        });
      }
    }
  }

  return reminders.sort((a, b) => String(a.date).localeCompare(String(b.date)));
}

module.exports = {
  computeJobStats,
  computeLearning,
  computeReminders
};
