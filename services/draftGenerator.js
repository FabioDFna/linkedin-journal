// Generatore di bozze per la sezione "Idee post".
//
// Funziona in locale, senza chiavi e senza rete: combina profilo, quiz
// dell'umore, ultimo snapshot del feed, trend salvati, storico bozze/feedback
// e segnali dai post già tracciati in LinkedIn Journal.
//
// Provider AI opzionale (OpenAI-compatibile), solo se configurato via
// variabili d'ambiente:
//   LINKEDIN_JOURNAL_AI_API_KEY   chiave del provider (mai nel codice)
//   LINKEDIN_JOURNAL_AI_MODEL     modello da usare
//   LINKEDIN_JOURNAL_AI_BASE_URL  default: https://api.openai.com/v1
// Se il provider è configurato ma fallisce, si ricade sul generatore locale
// e l'API restituisce un avviso. I dati del contesto vengono inviati al
// provider solo in quel caso: vedi README, sezione Privacy.

const { hashtagsForDraft, ensureHashtags } = require('./hashtags');

const TOPICS = {
  'ai-coding': {
    label: 'agentic coding e testing assistiti da AI',
    scene: 'un agente che scrive codice in fretta, ma senza un test che lo smascheri',
    provocatoria: [
      {
        title: 'L’agente ha scritto il codice. Io ho scritto il test che lo ha smascherato.',
        body: 'L’agente ha scritto il codice.\nIo ho scritto il test che lo ha smascherato.\n\nÈ questa, per me, la differenza tra “usare l’AI per programmare” e delegarle il cervello.\n\nLa velocità senza verifica è solo debito tecnico con una buona interfaccia.\n\nNel mio lavoro full-stack l’AI mi aiuta a esplorare, rifattorizzare e scrivere bozze. Ma la responsabilità resta umana: test, review e il coraggio di dire “questo non va in produzione”.\n\nVoi dove tracciate il confine tra aiuto e delega totale?'
      },
      {
        title: 'Se l’AI scrive tutto, chi capisce il sistema quando si rompe?',
        body: 'Domanda scomoda per chi programma con gli agenti AI:\n\nse l’agente scrive tutto, chi capisce davvero il sistema quando si rompe alle 2 di notte?\n\nNon sono contro l’agentic coding, lo uso. Ma ogni riga generata che non sai spiegare è un prestito: prima o poi lo ripaghi in debug.\n\nLa mia regola: posso farmi aiutare a scrivere, non a non capire.\n\nÈ una regola troppo prudente o è l’unica sostenibile?'
      }
    ],
    ironica: [
      {
        title: 'Il mio agente AI è velocissimo. Peccato che abbia sempre ragione lui.',
        body: 'Il mio agente AI è velocissimo.\nScrive, rifattorizza, propone.\n\nPeccato che, a sentir lui, abbia sempre ragione.\n\nPoi arriva un test rosso e improvvisamente diventiamo una squadra: lui genera, io faccio le domande scomode.\n\nForse il vero pair programming del futuro è questo: una macchina sicura di sé e un umano pagato per dubitare.\n\nChi fa il “dubitatore” nel vostro team?'
      },
      {
        title: 'Ho chiesto all’AI di correggere un bug. Ne ha introdotti due, ma con ottima formattazione.',
        body: 'Ho chiesto all’AI di correggere un bug.\nNe ha introdotti due.\n\nPerò con un’ottima formattazione.\n\nScherzi a parte: è esattamente per questo che testing e code review non diventano meno importanti con l’AI. Diventano il lavoro.\n\nGenerare codice costa sempre meno. Capire se è quello giusto resta la parte preziosa.'
      }
    ],
    educativa: [
      {
        title: 'Tre guardrail che uso quando programmo con un agente AI',
        body: 'Tre guardrail semplici quando programmo con un agente AI:\n\n1. Confini chiari: cosa può toccare e cosa no.\n2. Condizioni di stop: quando deve fermarsi e chiedere, invece di improvvisare.\n3. Verifica obbligatoria: test e review prima di considerare “fatto” qualsiasi cosa.\n\nNon rallentano il lavoro. Evitano che la velocità si trasformi in sorprese in produzione.\n\nSe volete, nel prossimo post porto un esempio concreto di prompt con guardrail su codice PHP o Node.\n\nQuale guardrail aggiungereste?'
      },
      {
        title: 'Prompting per developer: fai contraddire l’agente',
        body: 'Un trucco di prompting che uso da developer:\n\nchiedo all’agente di contraddirmi.\n\n“Trova tre modi in cui questa soluzione può rompersi. Poi dimmi quale test lo dimostrerebbe.”\n\nFunziona per code review, refactoring e persino threat modeling: trasforma l’AI da assistente compiacente a revisore scomodo.\n\nLa qualità non arriva dal primo output. Arriva dalle domande giuste sul secondo.'
      }
    ]
  },
  php: {
    label: 'PHP e codice legacy',
    scene: 'un vecchio file PHP che tutti temono di toccare',
    provocatoria: [
      {
        title: 'PHP non è il problema. Il problema è il codice che nessuno vuole capire.',
        body: 'PHP non è il problema.\n\nIl problema è quel file legacy che nessuno vuole aprire, nessuno vuole testare e tutti fingono che “funzioni da anni”.\n\nOgni linguaggio diventa brutto quando smettiamo di curarlo. E ogni linguaggio torna rispettabile quando qualcuno si rimbocca le maniche: test, refactoring piccoli, sicurezza.\n\nIo lavoro con PHP e non me ne vergogno. Mi vergognerei di lasciare codice pericoloso senza guardarlo in faccia.\n\nQual è il file che nel vostro progetto tutti evitano?'
      }
    ],
    ironica: [
      {
        title: 'Il file PHP legacy mi ha guardato. Io ho guardato lui. Nessuno dei due ha parlato.',
        body: 'Oggi ho aperto un vecchio file PHP.\nLui ha guardato me.\nIo ho guardato lui.\n\nNessuno dei due ha parlato per un po’.\n\nPoi ho fatto quello che si fa sempre: un test prima di toccare qualsiasi cosa, perché il coraggio senza rete è solo un modo elegante di rompere la produzione.\n\nIl legacy non si esorcizza. Si capisce un pezzo alla volta.'
      }
    ],
    educativa: [
      {
        title: 'Diario di sicurezza PHP: dalle query interpolate alle prepared statement',
        body: 'Diario di sicurezza PHP, episodio semplice ma fondamentale:\n\nuna query costruita interpolando input utente è un invito alla SQL injection.\n\nLa correzione non è “stare attenti”: è usare prepared statement, validare l’input e trattare ogni dato esterno come non fidato finché non è verificato.\n\nSto unendo il mio lavoro full-stack al percorso in cyber security, un pattern alla volta: SQL injection, XSS, sessioni, password hashing.\n\nQuale pattern vorreste vedere spiegato con un prima/dopo?'
      }
    ]
  },
  javascript: {
    label: 'JavaScript e Node.js',
    scene: 'la differenza tra JavaScript nel browser e Node.js sul server',
    provocatoria: [
      {
        title: 'Node.js non è “JavaScript ma sul server”. È un’altra responsabilità.',
        body: 'Node.js non è semplicemente “JavaScript sul server”.\n\nSul server cambiano le responsabilità: input non fidati, segreti, permessi, log, errori che non devono trapelare, processi che devono restare vivi.\n\nConoscere la sintassi è il biglietto d’ingresso. Costruire servizi affidabili è un altro mestiere.\n\nVale per ogni stack: il linguaggio è solo l’inizio della conversazione.'
      }
    ],
    ironica: [
      {
        title: 'Java ≠ JavaScript. E Node ≠ “il browser, ma più grande”.',
        body: 'Java ≠ JavaScript.\nQuesto lo sappiamo.\n\nMa anche Node.js ≠ “il browser, ma più grande”.\n\nLa prima volta che un errore asincrono ti esplode in produzione, la differenza smette di essere una battuta da colloquio e diventa esperienza.\n\nLe confusioni divertenti sono quelle che poi paghi in debug.'
      }
    ],
    educativa: [
      {
        title: 'Stessa feature, tre stack: cosa cambia davvero tra PHP, Node e Python',
        body: 'Esperimento che voglio portare qui, un pezzo alla volta:\n\nla stessa piccola API costruita in PHP, Node.js e Python, sullo stesso schema SQL e con gli stessi contract test.\n\nNon per decretare un vincitore. Per confrontare le cose che contano: autenticazione, validazione, gestione degli errori, leggibilità e sicurezza.\n\nGli stack si giudicano dai compromessi, non dagli slogan.\n\nDa quale confronto partireste?'
      }
    ]
  },
  python: {
    label: 'Python e automazione',
    scene: 'un piccolo script Python che risparmia lavoro ripetitivo',
    provocatoria: [
      {
        title: 'Python non mi serve per fare scena. Mi serve per togliermi lavoro stupido dalle mani.',
        body: 'Python non mi serve per fare scena.\n\nMi serve per automatizzare il lavoro ripetitivo, analizzare dati, scrivere strumenti piccoli che risolvono problemi veri.\n\nNel percorso in cyber security lo sto usando anche per capire come funzionano le cose sotto la superficie: socket, pacchetti, automazione.\n\nIl miglior linguaggio non è quello di moda. È quello che ti rende più capace di risolvere il problema davanti a te.'
      }
    ],
    ironica: [
      {
        title: 'Lo script Python doveva farmi risparmiare 10 minuti. Ci ho lavorato un’ora. Ora risparmio 10 minuti per sempre.',
        body: 'Lo script Python doveva farmi risparmiare 10 minuti.\nCi ho lavorato un’ora.\n\nOra risparmio 10 minuti per sempre, quindi nel lungo periodo sono un genio della finanza personale.\n\nScherzi a parte: automatizzare ha senso quando il compito si ripete, l’errore costa e lo script resta semplice da capire.\n\nAltrimenti hai solo scritto un secondo problema per risolvere il primo.'
      }
    ],
    educativa: [
      {
        title: 'Cosa ho imparato scrivendo un client e un server TCP in Python',
        body: 'Scrivere un piccolo client e un server TCP in Python mi ha ricordato una cosa:\n\nle astrazioni sono comode, ma ogni tanto devi scendere di un livello e guardare cosa succede davvero.\n\nSocket, porte, messaggi, errori di connessione: niente di esotico, ma è lì che il web smette di essere magia e diventa ingegneria.\n\nÈ anche il motivo per cui il percorso in cyber security mi sta rendendo un developer migliore, non solo più “tecnico”.'
      }
    ]
  },
  sql: {
    label: 'SQL e database',
    scene: 'una query lenta che blocca una pagina intera',
    provocatoria: [
      {
        title: 'La vostra app non è lenta. È la query che nessuno ha mai guardato.',
        body: 'Spesso l’app non è lenta.\n\nÈ una query senza indice, un N+1 travestito da ORM, o un report che carica mezzo database per mostrare dieci righe.\n\nPrima di riscrivere tutto con il framework del momento, guardate il database: EXPLAIN, indici, dati reali.\n\nSQL non è un dettaglio da nascondere sotto l’astrazione. È dove le performance si decidono davvero.'
      }
    ],
    ironica: [
      {
        title: 'Ho aggiunto un indice. La pagina è rinata. Io ho fatto finta che fosse tutto previsto.',
        body: 'Ho aggiunto un indice a una tabella.\nLa pagina è rinata.\n\nIo ho annuito con aria professionale, come se fosse tutto previsto fin dall’inizio.\n\nLa verità: il database ci parla da sempre, solo che spesso lo ascoltiamo quando gli utenti iniziano a lamentarsi.\n\nMorale: misurate prima, ottimizzate dopo, celebrate in silenzio.'
      }
    ],
    educativa: [
      {
        title: 'SQL injection non è un problema del database. È un problema di fiducia.',
        body: 'La SQL injection non è davvero un problema del database.\n\nÈ un problema di fiducia: abbiamo trattato input non fidato come se fosse codice.\n\nPrepared statement, validazione, privilegi minimi per l’utente del database e test mirati: quattro abitudini che chiudono una delle porte più vecchie e più sfruttate del web.\n\nLa sicurezza non è un modulo da aggiungere alla fine. È il modo in cui scrivi la prima query.'
      }
    ]
  },
  'cyber-security': {
    label: 'cyber security da developer',
    scene: 'guardare il proprio codice con gli occhi di chi lo attacca',
    provocatoria: [
      {
        title: 'Sto studiando cyber security per diventare un developer più pericoloso. Per i bug.',
        body: 'Sto studiando cyber security.\n\nNon per cambiare identità professionale da un giorno all’altro, ma per diventare un developer più pericoloso.\n\nPer i bug, per le vulnerabilità, per quel codice scritto in fretta che “tanto nessuno lo attacca”.\n\nGuardare il proprio lavoro con gli occhi di chi lo attacca cambia le priorità: input, sessioni, permessi, log, segreti.\n\nLa sicurezza non è un reparto separato. È una lente da mettere mentre costruisci.'
      }
    ],
    ironica: [
      {
        title: 'Prima scrivevo codice. Ora, mentre lo scrivo, mi chiedo anche come lo romperei.',
        body: 'Prima scrivevo codice e chiedevo: “Funziona?”\n\nOra, con il corso di cyber security, aggiungo una domanda:\n“E se volessi romperlo?”\n\nÈ un’abitudine scomoda e utilissima. Ogni form diventa un confine, ogni API una superficie, ogni errore un possibile indizio per chi non dovrebbe vederlo.\n\nNon è paranoia. È manutenzione preventiva della fiducia.'
      }
    ],
    educativa: [
      {
        title: 'Tre domande di sicurezza che un developer dovrebbe farsi prima del deploy',
        body: 'Tre domande semplici prima di un deploy:\n\n1. Dove entra input non fidato e come lo valido?\n2. Chi può fare cosa, e dove lo verifico davvero (non solo nell’interfaccia)?\n3. Se qualcosa va storto, i log mi aiutano a capire senza esporre dati sensibili?\n\nNon servono strumenti esotici per iniziare a costruire in modo più sicuro. Servono domande ripetute con disciplina, progetto dopo progetto.'
      }
    ]
  },
  'lavoro-developer': {
    label: 'lavoro da developer',
    scene: 'la differenza tra saper scrivere codice e saper costruire prodotti',
    provocatoria: [
      {
        title: 'Saper scrivere codice non basta più. E forse non è mai bastato.',
        body: 'Saper scrivere codice non basta più.\n\nE forse non è mai bastato.\n\nConta capire il problema, comunicare i compromessi, testare, proteggere i dati, mantenere ciò che hai costruito quando l’entusiasmo iniziale è finito.\n\nIl mercato cambia, gli strumenti cambiano, l’AI accelera tutto. Ma il valore di un developer resta nella responsabilità con cui trasforma un bisogno in un sistema affidabile.\n\nSu cosa state investendo per restare rilevanti?'
      }
    ],
    ironica: [
      {
        title: 'Il mio CV dice full-stack. La realtà dice: frontend, backend, database e “puoi guardare anche questo errore?”',
        body: 'Il mio CV dice full-stack.\n\nLa realtà dice: frontend, backend, database, API, deploy e la frase più temuta di ogni team:\n“Puoi guardare anche questo errore?”\n\nEssere full-stack non significa sapere tutto. Significa sapersi muovere tra i livelli senza perdere di vista il prodotto intero.\n\nE sapere quando chiedere aiuto prima che il problema diventi un incendio.'
      }
    ],
    educativa: [
      {
        title: 'Cosa significa davvero essere full-stack, oltre l’elenco di tecnologie',
        body: 'Essere full-stack non è un elenco di tecnologie sul CV.\n\nÈ capire come una scelta nell’interfaccia impatta il database, come un’API mal progettata diventa debito per tutti, e come sicurezza e performance attraversano ogni livello.\n\nPHP, JavaScript/Node, Python e SQL sono i miei strumenti. Il mestiere è collegarli con giudizio.\n\nLe tecnologie si imparano. La visione d’insieme si costruisce progetto dopo progetto.'
      }
    ]
  },
  generale: {
    label: 'sviluppo software',
    scene: 'un problema reale risolto con metodo, non con slogan',
    provocatoria: [
      {
        title: 'Meno slogan tecnologici, più sistemi che funzionano quando conta.',
        body: 'Meno slogan tecnologici.\nPiù sistemi che funzionano quando conta.\n\nNel feed vedo tanta corsa all’ultima novità e poca conversazione su manutenzione, test, sicurezza e scelte noiose che tengono in piedi i prodotti veri.\n\nIo preferisco partire da lì: problemi concreti, esempi reali, compromessi dichiarati.\n\nLa novità è interessante. L’affidabilità è ciò che gli utenti ricordano.'
      }
    ],
    ironica: [
      {
        title: 'Ho rifattorizzato per “rendere tutto più semplice”. Ora è semplice in tre file diversi.',
        body: 'Ho rifattorizzato per rendere tutto più semplice.\n\nOra è semplice in tre file diversi, con due astrazioni nuove e un commento che dice “non toccare”.\n\nIl refactoring vero non si misura in righe spostate, ma in quanto è più facile capire e cambiare il sistema domani.\n\nSe dopo il refactoring serve una mappa, forse non abbiamo semplificato. Abbiamo solo arredato il labirinto.'
      }
    ],
    educativa: [
      {
        title: 'Un metodo semplice per non perdersi in un problema tecnico',
        body: 'Quando un problema tecnico sembra enorme, uso un metodo banale:\n\n1. Riproducilo in piccolo.\n2. Misura, non indovinare.\n3. Cambia una cosa alla volta.\n4. Scrivi un test o una nota su ciò che hai imparato.\n\nNon è glamour, ma è così che i sistemi migliorano senza rompersi a ogni passo.\n\nLa competenza spesso è solo disciplina applicata con calma.'
      }
    ]
  }
};

const TONES = ['provocatoria', 'ironica', 'educativa'];

function hashCode(value) {
  let hash = 0;
  const text = String(value || '');
  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) - hash + text.charCodeAt(index)) | 0;
  }
  return Math.abs(hash);
}

function topValues(items, key, limit = 3) {
  const counts = new Map();
  for (const item of items || []) {
    const value = String(item[key] || '').trim();
    if (value) {
      counts.set(value, (counts.get(value) || 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([value]) => value);
}

function moodLine(mood) {
  const parts = [];
  if (mood.intention === 'provocare') parts.push('oggi voglio aprire una discussione vera');
  if (mood.intention === 'insegnare') parts.push('oggi voglio lasciare qualcosa di utile');
  if (mood.intention === 'far-ridere') parts.push('oggi voglio alleggerire senza perdere sostanza');
  if (mood.intention === 'raccontare') parts.push('oggi voglio partire da un’esperienza concreta');
  if (mood.energy === 'carico') parts.push('con energia alta');
  if (mood.energy === 'riflessivo') parts.push('con tono riflessivo');
  if (mood.energy === 'stanco-lucido') parts.push('da stanco ma lucido');
  if (mood.energy === 'incazzato-col-codice') parts.push('con un po’ di sana incazzatura verso il codice');
  if (mood.exposure === 'prudente') parts.push('restando prudente');
  if (mood.exposure === 'diretto') parts.push('in modo diretto');
  if (mood.exposure === 'senza-filtri') parts.push('senza troppi filtri');
  return parts.join(', ');
}

function generateLocalDrafts(context) {
  const { profile, mood, snapshot, trends, history, signals } = context;
  const topicKey = TOPICS[mood.topic] ? mood.topic : 'generale';
  const topic = TOPICS[topicKey];
  const recentTitles = new Set((history || []).slice(0, 12).map((draft) => draft.title));
  const seed = hashCode([
    mood.intention, mood.energy, mood.exposure, topicKey, mood.note || '',
    (history || []).length, snapshot ? snapshot.checked_at : '', profile.skills
  ].join('|'));

  const feedThemes = snapshot ? topValues(snapshot.posts, 'theme') : [];
  const feedHooks = snapshot ? topValues(snapshot.posts, 'hook') : [];
  const trend = (trends || [])[0] || null;

  const contextNotes = [];
  if (snapshot) {
    contextNotes.push(
      `Snapshot feed del ${snapshot.checked_at}: temi ricorrenti ${feedThemes.join(', ') || 'non classificati'}` +
      (feedHooks.length ? `; hook frequenti da non copiare: ${feedHooks.join(', ')}.` : '.')
    );
  } else {
    contextNotes.push('Nessuno snapshot del feed ancora importato: bozze basate su profilo, umore e storico locale.');
  }
  if (trend) {
    contextNotes.push(`Trend salvato più recente: “${trend.title}”${trend.source_name ? ` (${trend.source_name})` : ''}.`);
  }
  if (signals && signals.trackedCount > 0) {
    contextNotes.push(
      `Segnali dai post tracciati: ${signals.trackedCount} post con metriche` +
      (signals.bestTopic ? `, argomento con engagement rate migliore: ${signals.bestTopic}` : '') +
      (signals.bestFormat ? `, formato migliore: ${signals.bestFormat}` : '') + '.'
    );
  }
  if (signals && signals.likedTones && signals.likedTones.length) {
    contextNotes.push(`Toni che hai apprezzato in passato: ${signals.likedTones.join(', ')}.`);
  }
  if (signals && signals.dislikedTones && signals.dislikedTones.length) {
    contextNotes.push(`Toni da dosare perché scartati in passato: ${signals.dislikedTones.join(', ')}.`);
  }

  const rationaleBase = [
    `Argomento: ${topic.label}.`,
    moodLine(mood) ? `Umore del giorno: ${moodLine(mood)}.` : '',
    ...contextNotes
  ].filter(Boolean).join(' ');

  return TONES.map((tone, toneIndex) => {
    const variants = topic[tone];
    let variantIndex = (seed + toneIndex) % variants.length;
    let variant = variants[variantIndex];
    for (let attempt = 0; attempt < variants.length && recentTitles.has(variant.title); attempt += 1) {
      variantIndex = (variantIndex + 1) % variants.length;
      variant = variants[variantIndex];
    }

    let body = variant.body;
    if (trend && tone === 'educativa') {
      body += `\n\nSpunto collegato da verificare prima di pubblicare: ${trend.title}.`;
    }
    if (mood.note) {
      body += `\n\n[Da personalizzare con il tuo esempio: ${mood.note}]`;
    } else if (mood.intention === 'raccontare') {
      body += '\n\n[Aggiungi qui il tuo esempio reale: è la parte che rende il post tuo.]';
    }

    const riskByTone = {
      provocatoria: 'Può aprire discussione: verifica di poter difendere la tesi con un esempio reale e senza attaccare persone o aziende.',
      ironica: 'L’ironia deve restare leggera e professionale: rileggi pensando a un futuro datore di lavoro tra i lettori.',
      educativa: 'Controlla ogni affermazione tecnica e, se citi un trend, verifica fonte e data prima di pubblicare.'
    };

    return {
      tone,
      topic: topicKey,
      title: variant.title,
      body,
      hashtags: hashtagsForDraft({ topic: topicKey, tone, skills: profile.skills }),
      rationale: rationaleBase,
      risk: riskByTone[tone]
    };
  });
}

function parseAiDrafts(content, topicKey) {
  const cleaned = String(content || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const parsed = JSON.parse(cleaned);
  const drafts = Array.isArray(parsed) ? parsed : parsed.drafts;
  if (!Array.isArray(drafts) || drafts.length !== 3) {
    throw new Error('Il provider AI non ha restituito tre bozze.');
  }
  return TONES.map((tone) => {
    const draft = drafts.find((item) => item && item.tone === tone);
    if (!draft || typeof draft.title !== 'string' || typeof draft.body !== 'string' ||
        !draft.title.trim() || !draft.body.trim()) {
      throw new Error(`Bozza AI mancante o non valida per il tono ${tone}.`);
    }
    return {
      tone,
      topic: topicKey,
      title: draft.title.trim().slice(0, 300),
      body: draft.body.trim().slice(0, 8000),
      hashtags: ensureHashtags(draft.hashtags, { topic: topicKey, tone }),
      rationale: typeof draft.rationale === 'string' ? draft.rationale.trim().slice(0, 1200) : '',
      risk: typeof draft.risk === 'string' ? draft.risk.trim().slice(0, 600) : ''
    };
  });
}

async function generateWithAi(context) {
  const apiKey = process.env.LINKEDIN_JOURNAL_AI_API_KEY;
  const model = process.env.LINKEDIN_JOURNAL_AI_MODEL;
  if (!apiKey || !model) {
    return null;
  }
  const baseUrl = (process.env.LINKEDIN_JOURNAL_AI_BASE_URL || 'https://api.openai.com/v1')
    .replace(/\/$/, '');

  const prompt = [
    'Sei il ghostwriter di Fabio Di Fusco per LinkedIn. Scrivi in italiano.',
    'Restituisci SOLO JSON valido: {"drafts":[{"tone":"provocatoria","title":"...","body":"...","hashtags":["#..."],"rationale":"...","risk":"..."},',
    '{"tone":"ironica",...},{"tone":"educativa",...}]}.',
    'Tre bozze diverse, originali, niente cliché copia-incolla, niente fatti personali inventati.',
    'Ogni bozza deve avere da 3 a 5 hashtag pertinenti e sobri, camelCase leggibile, senza duplicati e senza hashtag spam:',
    'se serve un esempio personale non presente nel contesto, usa un segnaposto [esempio reale: ...].',
    `Contesto JSON: ${JSON.stringify(context).slice(0, 24000)}`
  ].join('\n');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model,
        temperature: 0.8,
        messages: [
          { role: 'system', content: 'Rispondi solo con JSON valido.' },
          { role: 'user', content: prompt }
        ]
      }),
      signal: controller.signal
    });
    if (!response.ok) {
      throw new Error(`Provider AI: risposta HTTP ${response.status}.`);
    }
    const payload = await response.json();
    const content = payload.choices && payload.choices[0] &&
      payload.choices[0].message && payload.choices[0].message.content;
    return parseAiDrafts(content, context.mood.topic);
  } finally {
    clearTimeout(timeout);
  }
}

async function generateDrafts(context) {
  try {
    const aiDrafts = await generateWithAi(context);
    if (aiDrafts) {
      return { drafts: aiDrafts, generator: 'ai', warning: null };
    }
  } catch (error) {
    return {
      drafts: generateLocalDrafts(context),
      generator: 'locale',
      warning: `Provider AI non disponibile (${error.message}); usate le bozze locali.`
    };
  }
  return { drafts: generateLocalDrafts(context), generator: 'locale', warning: null };
}

module.exports = { generateDrafts, generateLocalDrafts, TOPICS, TONES };
