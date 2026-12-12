# LinkedIn Journal

**Versione 1.2.0**

LinkedIn Journal è una web app locale, installabile come PWA e disponibile anche come app desktop Electron per Windows. Unisce tre aree in un’unica interfaccia a tab:

- **Statistiche** — importa gli export Excel di LinkedIn e segue nel tempo metriche di post e account.
- **Nuovi post** — aiuta a ideare il prossimo contenuto con quiz dell’umore, contesto del feed, trend tech, tre bozze con hashtag e immagine/GIF, feedback e collegamento ai risultati reali.
- **Lavoro** — cerca/importa annunci, li valuta con un matching trasparente, gestisce pipeline candidature, aziende, contatti, CV mirati in PDF, statistiche, offerte e apprendimento dai rifiuti.

L’obiettivo è chiudere il cerchio: le idee nascono da competenze, umore, feed e trend; dopo la pubblicazione, le metriche importate in Statistiche dicono cosa ha funzionato e alimentano i segnali per le bozze successive. Nel tab Lavoro, candidature ed esiti reali aiutano a capire quali competenze rafforzare e possono diventare nuovi contenuti professionali.

Non usa le API di LinkedIn e non fa scraping. Le metriche vengono lette dai report Excel scelti dall’utente; lo snapshot del feed è un dato datato importato via API locale dopo un controllo in sola lettura (vedi sotto).

## Funzionalità

### Statistiche

- Importazione di file `.xlsx` esportati da LinkedIn: post, impressioni, reazioni, commenti e metriche aggiuntive disponibili nel report.
- Storico giornaliero per post: una nuova rilevazione viene salvata per data; reimportare lo stesso report aggiorna i dati di quella data senza duplicarli.
- Panoramica account con grafico giornaliero, demografia di follower e contenuti, e filtri sugli ultimi 7 giorni, 30 giorni o 365 giorni. La vista iniziale mostra la settimana.
- Tabella dei post importati, con modifica delle metriche ed eliminazione di un post.
- Cancellazione completa dei dati locali dall’interfaccia.

### Nuovi post

- Tre tab principali in alto, **Statistiche**, **Nuovi post** e **Lavoro**: un solo pannello visibile alla volta, tab attivo evidente, navigazione da tastiera (frecce, Home, Fine) e ultimo tab ricordato nel browser. Al primo avvio si apre Statistiche. I form lunghi di inserimento/modifica si aprono in modal da bottoni, con riepiloghi compatti in pagina.
- **Quiz dell’umore** del giorno: intenzione, energia, livello di esposizione, argomento e nota personale opzionale.
- **Profilo/voce modificabile**, preimpostato per Fabio Di Fusco: Full-Stack Web Developer; PHP, JavaScript/Node.js, Python, SQL, agentic coding e testing assistiti da AI, percorso in cyber security; post originali e personali, niente cliché copia-incolla.
- **Snapshot datato del feed** salvato nel database locale con data/ora del controllo, sintesi, temi, hook e stili. Viene importato via API JSON, per esempio da Muse dopo un controllo del feed nel browser in sola lettura e con il login dell’utente. Non è tempo reale e l’interfaccia lo etichetta come snapshot.
- **Trend tech aggiornabili** da fonti pubbliche senza chiave (Hacker News e DEV Community), con filtri per PHP, JavaScript/Node, Python, SQL, AI coding e cyber security, deduplica, fonte e data. Restano anche importabili manualmente via API.
- Generazione di **tre bozze diverse** — provocatoria, ironica, educativa/seria — combinando profilo/voce, umore, snapshot, trend, storico/feedback e segnali dai post già tracciati (argomento/formato con engagement rate migliore).
- Ogni click su **Genera 3 bozze sostituisce il set visibile**: restano solo le ultime 3 bozze correnti, senza accumuli 3/6/9. Le bozze precedenti pubblicate, collegate a un post tracciato o con feedback vengono archiviate in modo invisibile per preservare storico e segnali; le altre vengono eliminate.
- **Hashtag per ogni bozza**: da 3 a 5, pertinenti a tema/tono/competenze, normalizzati senza duplicati, modificabili e inclusi in fondo al testo copiato per LinkedIn.
- **Immagine o GIF per ogni bozza**: anteprima, testo alternativo modificabile, fonte, licenza, attribuzione, link per aprire/scaricare il media e pulsante **Cambia immagine/GIF** senza rigenerare il testo.
- Bozze modificabili, copiabili, valutabili con feedback, con stato bozza/pubblicata/scartata e collegamento opzionale a un post tracciato in Statistiche.

### Lavoro

- **Annunci da più canali leciti**: ricerca tramite API pubbliche senza chiave Arbeitnow (Europa) e Himalayas (remoto), import batch via API locale per annunci trovati da Muse, parsing euristico di testo incollato e inserimento manuale completo. Nessuno scraping LinkedIn/Indeed e nessuna candidatura automatica: il link originale resta sempre visibile per candidarsi personalmente.
- **Nessun filtro rigido preimpostato**: sede, modalità, contratto, fonte, stato, salario, punteggio, data, tecnologia/ruolo e testo sono selezioni applicabili in pagina. Anche un trasferimento resta una scelta dell’utente, non un’esclusione automatica.
- **Match score trasparente 0–100** con breakdown per competenze, ruolo, esperienza/seniority, modalità/sede, contratto, lingua e completezza/red flag. Competenze coperte e mancanti sono esplicitate.
- **Deduplicazione** per URL normalizzato oppure azienda + titolo + sede normalizzati.
- **Pipeline candidature** con stati da valutare, da candidare, inviata, risposta, call, colloquio tecnico, colloquio finale, offerta, assunto, rifiutata, nessuna risposta, ritirata e scaduta; eventi datati, canale, prossima azione e promemoria solo interni alla dashboard. Non viene generato alcun messaggio gentile di follow-up e non ci sono notifiche esterne.
- **Schede azienda essenziali** (sito, sede, settore, dimensione, note), create anche automaticamente dagli annunci, e **contatti locali** collegabili ad azienda e candidatura.
- **CV master strutturato e modificabile**, predisposto solo con dati professionali noti e contatti vuoti. Per ogni annuncio genera una variante mirata salvata nello storico: headline/sommario, competenze riordinate, esperienze pertinenti, keyword coperte/mancanti, lettera di presentazione e messaggio recruiter modificabili. Non inventa competenze o esperienze.
- **Download CV solo in PDF**, generato localmente con PDFKit, anche dalla versione desktop. È possibile segnare quale versione è stata usata/inviata.
- **Statistiche candidature**: oggi/settimana/mese, grafico ultimi 30 giorni, funnel e conversioni, tempo medio/mediano di risposta, breakdown per fonte, ruolo/tecnologia, sede/modalità, contratto e motivi di esito, obiettivo settimanale modificabile.
- **Apprendimento dai rifiuti**: competenze richieste mancanti aggregate per frequenza, con più peso a rifiutate/nessuna risposta, esempi e suggerimenti di studio senza affermare causalità certa. Da un tema si può creare una bozza modificabile in Nuovi post; non viene pubblicata automaticamente.
- **Confronto offerte** con RAL, contratto, sede, giorni di presenza, benefit, date e punteggi modificabili. Peso trasparente: RAL 30%, crescita 25%, sede 15%, equilibrio vita-lavoro 15%, stabilità 15%.

## Requisiti

- Node.js 22 o successivo
- npm
- Connessione Internet solo per le funzioni esterne opzionali descritte sotto (trend, media remoti, annunci pubblici, provider AI se configurato). Statistiche, import Excel, database e generatore locale funzionano in locale.

## Avvio

### Versione desktop per Windows

Scarica il programma di installazione dalla sezione **Releases** del repository GitHub, se disponibile, e avvialo. L’app si apre in una finestra dedicata, avvia automaticamente il servizio locale in background e non richiede di aprire il browser o lanciare `localhost`.

L’installer non è firmato con un certificato digitale: Windows potrebbe quindi mostrare un avviso con editore sconosciuto. Il nome dell’autore nei metadati e nella licenza non sostituisce la firma digitale.

In alternativa, per avviarla dal codice sorgente:

```bash
npm ci
npm run desktop
```

Il database desktop viene salvato in `%APPDATA%\LinkedIn Journal\linkedin-tracker.sqlite`, resta sul PC e non viene eliminato disinstallando l’app. L’installazione parte vuota; il database usato in precedenza dal server web resta intatto e puoi importare di nuovo i tuoi report LinkedIn.

Per creare localmente il programma di installazione Windows:

```bash
npm run dist:win
```

Il file `.exe` viene generato nella cartella `release/`, esclusa da Git.

### Versione web locale

```bash
npm ci
npm start
```

Apri <http://127.0.0.1:3000/> nel browser. Su Windows puoi anche avviare `Avvia LinkedIn Journal.bat`: installa o aggiorna le dipendenze se mancano, sceglie una porta libera e apre la nuova istanza. Il database viene creato vuoto nella cartella estratta.

Per lo sviluppo è disponibile `npm run dev`. I test si eseguono con:

```bash
npm test
```

## Importazione dei report Excel

Nel tab **Statistiche** seleziona **Importa Excel** e scegli un file `.xlsx` esportato da LinkedIn (massimo 10 MB). I post vengono riconosciuti tramite il loro URL; le rilevazioni e i dati aggregati vengono aggiunti o aggiornati nel database locale.

## Nuovi post: flusso di lavoro

1. Apri il tab **Nuovi post**, premi **Apri quiz umore** e compila il quiz nel modal; in pagina restano riepilogo, generazione bozze, contesto e bozze.
2. Se vuoi, premi **Aggiorna trend** per recuperare trend recenti da Hacker News e DEV Community.
3. Premi **Genera 3 bozze**. Le tre bozze visibili precedenti vengono sostituite.
4. Rifinisci titolo, testo, hashtag e testo alternativo del media. Usa **Cambia immagine/GIF** se il media proposto non ti convince.
5. Copia testo + hashtag per LinkedIn, scarica/apri il media e pubblica personalmente.
6. Segna feedback e stato; quando il post compare nelle statistiche importate, collegalo alla bozza per chiudere il cerchio con le metriche.

## Lavoro: flusso di lavoro

1. Apri il tab **Lavoro** e usa i bottoni **Cerca annunci**, **Incolla annuncio**, **Nuovo annuncio** o **Filtri**: i form si aprono in modal, così in pagina restano KPI, annunci, pipeline e statistiche.
2. Usa filtri e ordinamento in pagina; apri il breakdown del match per capire perché un annuncio è in alto o in basso.
3. Porta l’annuncio in pipeline, registra canale, prossima azione ed eventi. La candidatura va sempre inviata personalmente sul sito originale.
4. Controlla il CV master e inserisci localmente i contatti solo se vuoi mostrarli nel PDF.
5. Dal dettaglio annuncio genera il CV mirato, verifica keyword mancanti, rifinisci lettera/messaggio, scarica il PDF e segna la versione usata.
6. Registra risposte, call, colloqui, offerte e motivi di esito: statistiche e apprendimento si aggiornano dai dati reali.

## API esterne già collegate senza chiave

Queste integrazioni funzionano senza account e senza chiavi personali. Se la rete non è disponibile, l’app conserva i dati già salvati e usa fallback locali dove previsto.

### Trend tech

Pulsante **Aggiorna trend** oppure `POST /api/ideas/trends/refresh`:

- **Hacker News** tramite Algolia API (`hn.algolia.com`).
- **DEV Community** tramite DEV.to API (`dev.to/api/articles`).

L’app invia solo parole chiave generiche rilevanti per il profilo tecnico: PHP, JavaScript/Node, Python, SQL/database, AI coding e cyber security. I risultati vengono filtrati per pertinenza, deduplicati e salvati in SQLite con titolo, sintesi, fonte, URL e data di pubblicazione/osservazione. Nessun trend inventato viene presentato come reale. Per disabilitare le chiamate trend: `LINKEDIN_JOURNAL_TRENDS_PROVIDER=off`.

### Annunci di lavoro pubblici

Pulsante **Cerca e importa** oppure `POST /api/jobs/search` con `{"query":"PHP developer"}`:

- **Arbeitnow Job Board API** (`arbeitnow.com/api/job-board-api`): annunci soprattutto europei da ATS, con link alla pagina Arbeitnow.
- **Himalayas Remote Jobs API** (`himalayas.app/jobs/api/search`): annunci remoti, con `applicationLink`, attribuzione Himalayas, salario e scadenza quando disponibili.

Vengono inviate solo le parole chiave di ricerca scelte dall’utente. I risultati pertinenti vengono deduplicati e salvati localmente con fonte, URL originale e data. Se una fonte è offline, l’altra può comunque importare; se entrambe falliscono, restano annunci salvati e inserimento manuale. Per disabilitare le chiamate: `LINKEDIN_JOURNAL_JOBS_PROVIDER=off`.

Copertura e limiti: Arbeitnow è forte in Europa/Germania e Himalayas sul remoto internazionale; annunci italiani locali, LinkedIn e Indeed possono non comparire. Per quelli usa import Muse, testo incollato o inserimento manuale. Controlla sempre annuncio originale, scadenza e requisiti prima di candidarti.

### Immagini con licenza libera

Durante la generazione e con **Cambia immagine/GIF**, l’app cerca media remoti in quest’ordine predefinito:

1. **Openverse API** anonima (`api.openverse.org`), limitata a licenze CC0, Public Domain Mark, CC BY e CC BY-SA.
2. **Wikimedia Commons API** (`commons.wikimedia.org`), filtrando licenze CC0, dominio pubblico, CC BY e CC BY-SA.
3. **Card SVG generata localmente** con hook e tono del post, scaricabile e utilizzabile offline.

Per ogni media vengono salvati URL, anteprima, pagina sorgente, autore/creator se disponibile, licenza, link alla licenza, attribuzione e testo alternativo suggerito. Controlla sempre attribuzione e condizioni della licenza prima di pubblicare.

Ai provider media viene inviata solo una query generica sul tema, per esempio `software testing code` o `cyber security lock`. Non vengono inviati testo completo della bozza, nota personale, profilo, snapshot del feed o metriche.

Configurazione media:

```powershell
# auto | openverse | wikimedia | giphy | local | off
$env:LINKEDIN_JOURNAL_MEDIA_PROVIDER = "auto"
npm start
```

### GIF opzionale con chiave personale

Se imposti una chiave GIPHY personale, il provider automatico la usa per cercare GIF; in alternativa puoi forzare `LINKEDIN_JOURNAL_MEDIA_PROVIDER=giphy`.

```powershell
$env:LINKEDIN_JOURNAL_GIPHY_API_KEY = "la-tua-chiave-giphy"
$env:LINKEDIN_JOURNAL_MEDIA_PROVIDER = "auto"
npm start
```

Nessuna chiave GIPHY è inclusa nel codice. Rispetta termini GIPHY e diritti della fonte originale prima di riutilizzare una GIF.

## Generatore locale e provider AI opzionale

Di base le bozze sono generate da un **generatore locale deterministico/strutturato**: nessuna chiave, nessuna rete per il testo, nessun costo. È trasparente e modificabile (`services/draftGenerator.js`), ma non è un agente AI: le bozze vanno sempre rifinite personalmente.

Lo stesso provider opzionale può rifinire headline, sommario, lettera e messaggio recruiter del CV mirato, senza poter aggiungere competenze o esperienze: keyword e sezioni strutturate restano calcolate localmente. In alternativa puoi collegare un provider AI OpenAI-compatibile tramite variabili d’ambiente. La chiave deve essere tua e non va mai committata nel repository:

```powershell
$env:LINKEDIN_JOURNAL_AI_API_KEY = "la-tua-chiave"
$env:LINKEDIN_JOURNAL_AI_MODEL = "nome-del-modello"
# Opzionale, default https://api.openai.com/v1
$env:LINKEDIN_JOURNAL_AI_BASE_URL = "https://api.openai.com/v1"
npm start
```

Se il provider è configurato, il contesto necessario alla generazione (profilo, umore, snapshot, trend, storico e segnali) viene inviato a quel provider e gli viene chiesto di restituire anche hashtag coerenti. Se la chiamata fallisce, l’app ricade sul generatore locale e lo segnala. Senza variabili d’ambiente AI, nessun contesto lascia il computer per la generazione del testo.

Nel file `.env.example` trovi l’elenco delle variabili supportate, senza segreti. L’app legge le variabili d’ambiente del processo: impostale in PowerShell/terminale o nel sistema operativo prima dell’avvio.

## Snapshot del feed via API locale

L’app standalone **non legge LinkedIn da sola**, non usa API LinkedIn e non fa scraping. Lo snapshot del feed è un dato datato importato in locale via API JSON — per esempio da Muse dopo un controllo del feed nel browser, in sola lettura e con il login dell’utente:

```bash
curl -X POST http://127.0.0.1:3000/api/ideas/feed-snapshot \
  -H "content-type: application/json" \
  -d '{"checked_at":"2026-01-10T10:00:00+01:00","summary":"Temi ricorrenti...","source":"Controllo browser in sola lettura","posts":[{"author":"...","theme":"AI","hook":"...","style":"Educativo","excerpt":"..."}]}'
```

I trend si possono anche importare manualmente:

```bash
curl -X POST http://127.0.0.1:3000/api/ideas/trends \
  -H "content-type: application/json" \
  -d '{"trends":[{"title":"...","summary":"...","source_name":"...","source_url":"https://...","observed_at":"2026-01-10T10:00:00+01:00"}]}'
```

API locali principali:

- `GET /api/ideas`
- `PUT /api/ideas/profile`
- `POST /api/ideas/feed-snapshot`
- `POST /api/ideas/trends`
- `POST /api/ideas/trends/refresh`
- `DELETE /api/ideas/trends/:id`
- `POST /api/ideas/generate`
- `PUT|DELETE /api/ideas/drafts/:id`
- `POST /api/ideas/drafts/:id/media/refresh`

Import batch annunci trovati da Muse o da altre ricerche lecite:

```bash
curl -X POST http://127.0.0.1:3000/api/jobs/import \
  -H "content-type: application/json" \
  -d '{"jobs":[{"title":"Full-Stack Developer","company_name":"Esempio","location":"Napoli","work_mode":"ibrido","contract_type":"Tempo indeterminato","source":"Import Muse","source_url":"https://example.com/job","description":"PHP, Node.js e SQL","requirements":"PHP, Node.js, SQL","published_at":"2026-01-10T10:00:00+01:00"}]}'
```

API locali Lavoro principali:

- `GET /api/jobs`
- `POST /api/jobs/search`
- `POST /api/jobs/import`
- `POST /api/jobs/parse`
- `POST|PUT|DELETE /api/jobs/listings/:id`
- `POST /api/jobs/listings/:id/status`
- `POST|PUT|DELETE /api/jobs/companies/:id`
- `POST|PUT|DELETE /api/jobs/contacts/:id`
- `PUT /api/jobs/cv-master`
- `POST /api/jobs/listings/:id/cv/generate`
- `PUT|DELETE /api/jobs/cv-versions/:id`
- `POST /api/jobs/cv-versions/:id/use`
- `GET /api/jobs/cv-versions/:id/pdf`
- `POST|PUT|DELETE /api/jobs/offers/:id`
- `PUT /api/jobs/settings`
- `POST /api/jobs/learning/draft`

## Dati e privacy

Il database SQLite della versione web locale viene creato in `db/linkedin-tracker.sqlite` nella cartella dell’app. La versione desktop lo salva nella cartella dati dell’utente. Per la versione web puoi scegliere un percorso diverso impostando `LINKEDIN_DB_PATH` prima di avviare il server.

Il server ascolta solo su `127.0.0.1`. Database locale, file Excel/CSV/PDF generati, `.env`, `node_modules/` e `release/` sono esclusi da Git tramite `.gitignore`: non includerli nei commit o nei repository pubblici. Chart.js è incluso nell’app e i grafici non richiedono connessione a Internet.

Snapshot del feed, trend, bozze, hashtag, media scelto, feedback, annunci, candidature, eventi, aziende, contatti, versioni CV, offerte e note restano nel database SQLite locale. «Elimina tutti i dati» cancella post, metriche, analytics, snapshot, trend, bozze e tutti i dati personali del tab Lavoro; restano solo preferenze/profili modificabili: profilo/voce Nuovi post, CV master e obiettivo settimanale.

Chiamate esterne possibili:

- **Trend Hacker News/DEV**: solo parole chiave generiche.
- **Media Openverse/Wikimedia/GIPHY**: solo query generica sul tema; le immagini vengono caricate dai rispettivi host quando mostrate in anteprima.
- **Annunci Arbeitnow/Himalayas**: solo parole chiave di ricerca.
- **Provider AI opzionale**: solo se configuri tu chiave e modello; in quel caso il contesto di generazione bozze o CV viene inviato al provider scelto.

## Struttura del progetto

- `server.js`: avvio di Express e pubblicazione dell’interfaccia.
- `routes/` e `controllers/`: API per post, metriche, analytics, importazione, Nuovi post e Lavoro.
- `services/linkedinWorkbook.js`: lettura e normalizzazione dei fogli Excel.
- `services/draftGenerator.js`: generatore locale di bozze e provider AI opzionale.
- `services/hashtags.js`: generazione e normalizzazione degli hashtag.
- `services/mediaProvider.js`: Openverse, Wikimedia Commons, GIPHY opzionale e card SVG locale.
- `services/trendProvider.js`: trend pubblici da Hacker News e DEV Community.
- `services/jobProvider.js`: annunci pubblici Arbeitnow e Himalayas con attribuzione/link originale.
- `services/jobMatching.js`: estrazione competenze, match trasparente e deduplicazione.
- `services/jobParser.js`: parsing euristico di annunci incollati.
- `services/cvGenerator.js` e `services/cvPdf.js`: CV mirato locale/AI opzionale e PDF reale.
- `services/jobStats.js`: funnel, conversioni, promemoria interni e apprendimento dai rifiuti.
- `db/database.js`: schema SQLite e migrazioni idempotenti.
- `public/`: interfaccia a tab Statistiche/Nuovi post/Lavoro, stili, JavaScript e risorse PWA.
- `tests/`: test end-to-end delle API e test unitari per hashtag, media, trend, matching, provider annunci, parsing, CV/PDF e statistiche lavoro con fetch simulata; i test automatici non dipendono da API esterne reali.
- `CHANGELOG.md`: novità per versione.

## Test

```bash
npm test
```

La suite copre flusso esistente post/metriche/import Excel/analytics, tab Statistiche/Nuovi post/Lavoro, sostituzione bozze, hashtag, media/trend offline, CRUD annunci/aziende/contatti, dedupe/match, pipeline/eventi/statistiche, CV mirato/PDF, offerte, learning, import annunci simulato/offline e collegamento con Nuovi post.

## Autore e licenza

Copyright (c) 2026 Fabio Di Fusco. Il progetto è distribuito con licenza MIT; consulta il file [LICENSE](./LICENSE).
