# Changelog

## 1.2.3 — 2026-12-12

### Correzioni

- Se il server locale è fermo o la pagina PWA è stata riaperta dalla cache, gli errori generici del browser come `Failed to fetch` vengono sostituiti da un messaggio chiaro che invita ad avviare LinkedIn Journal e ricaricare la pagina.

## 1.2.2 — 2026-12-12

### Interfaccia

- I form lunghi non occupano più la pagina: quiz umore e profilo/voce in Nuovi post si aprono in modal da bottoni, con riepilogo compatto del quiz e generazione bozze accessibile anche dalla toolbar.
- Nel tab Lavoro si aprono in modal obiettivo settimanale, ricerca annunci, incolla/analizza annuncio, filtri con riepilogo e conteggio attivi, nuovo/modifica annuncio, dettaglio candidatura, CV master, aziende, contatti e offerte.
- Modal accessibili con titolo, chiusura X/Annulla, Escape, click sullo sfondo, focus iniziale/trap/ritorno al bottone, scroll interno e conferma in caso di modifiche non salvate.
- Salvataggio riuscito chiude il modal e aggiorna la pagina; gli errori restano visibili nel modal.

## 1.2.1 — 2026-12-12

### Correzioni

- Il launcher Windows `Avvia LinkedIn Journal.bat` controlla anche le nuove dipendenze introdotte con il tab Lavoro, inclusa PDFKit, ed esegue `npm ci` quando mancano.
- In caso di errore il launcher mostra le ultime righe del log del server, invece del solo messaggio generico.

## 1.2.0 — 2026-12-12

### Novità

- Terzo tab principale **Lavoro**, accanto a Statistiche e Nuovi post, con un solo pannello visibile, navigazione da tastiera, ultimo tab ricordato e layout responsive.
- Annunci da API pubbliche senza chiave **Arbeitnow** e **Himalayas**, con attribuzione, link originale, data, deduplicazione e fallback offline; import batch via API locale per annunci trovati da Muse, parsing di testo incollato e inserimento manuale completo.
- Nessun filtro rigido preimpostato: filtri/selezioni in pagina per testo, tecnologia/ruolo, sede, modalità, contratto, fonte, stato, salario, punteggio e data, con ordinamento.
- Match score trasparente con breakdown e competenze coperte/mancanti/red flag.
- Pipeline candidature completa con eventi datati, prossima azione e promemoria solo interni; nessun messaggio di follow-up generato e nessuna notifica esterna.
- Schede azienda essenziali e contatti locali collegabili ad azienda/candidatura.
- CV master strutturato con contatti vuoti modificabili, varianti mirate per annuncio, lettera e messaggio recruiter, storico versioni, indicazione versione usata e download **solo PDF** generato localmente con PDFKit.
- Statistiche candidature: giorno/settimana/mese, ultimi 30 giorni, funnel/conversioni, tempo di risposta, breakdown e obiettivo settimanale.
- Apprendimento dai rifiuti con competenze mancanti ricorrenti, suggerimenti di studio prudenti e creazione di bozza modificabile in Nuovi post.
- Confronto offerte con criteri e pesi trasparenti.

### Privacy e limiti

- Nessuno scraping LinkedIn/Indeed, nessuna candidatura automatica, nessuna chiave o dato personale nel repository.
- Annunci, candidature, contatti, note, CV e offerte restano nel SQLite locale; PDF generati, database, export e `.env` sono esclusi da Git.
- Le API pubbliche coprono soprattutto Europa/remoto internazionale: annunci locali italiani possono richiedere import o inserimento manuale.
- Provider AI OpenAI-compatibile opzionale via variabili d’ambiente per rifinire testi CV; fallback locale e nessuna competenza inventata.


## 1.1.0 — 2026-12-12

### Novità

- Interfaccia divisa in due tab principali, **Statistiche** e **Nuovi post**, con un solo pannello visibile alla volta, navigazione da tastiera e ultimo tab ricordato localmente.
- Nuova area **Nuovi post**: quiz dell’umore, profilo/voce modificabile, snapshot datato del feed importabile via API locale, trend tech, generazione di tre bozze (provocatoria, ironica, educativa/seria), feedback, stato e collegamento ai post tracciati.
- Ogni generazione sostituisce il set visibile: restano solo le ultime 3 bozze correnti. Le bozze pubblicate, collegate alle metriche o con feedback vengono archiviate in modo invisibile per non perdere storico e segnali; le altre vengono eliminate.
- Hashtag pertinenti e modificabili per ogni bozza (3–5), inclusi nel testo copiato per LinkedIn.
- Immagine o GIF per ogni bozza con anteprima, testo alternativo, fonte, licenza e attribuzione. Provider senza chiave: Openverse e Wikimedia Commons; fallback con card SVG generata localmente; GIPHY opzionale con chiave personale via variabile d’ambiente.
- Aggiornamento trend da fonti pubbliche senza chiave, Hacker News (Algolia API) e DEV Community (DEV.to API), con filtri per PHP, JavaScript/Node, Python, SQL, AI coding e cyber security, deduplica, fonte e data.
- Provider AI OpenAI-compatibile opzionale via variabili d’ambiente, con fallback al generatore locale.

### Note

- Nessuna API LinkedIn e nessuno scraping: metriche da export Excel scelti dall’utente; snapshot del feed importato via API locale dopo un controllo in sola lettura.
- Dati e database restano sul computer locale. Le chiamate esterne senza chiave inviano solo parole chiave generiche per trend e media; il provider AI opzionale riceve il contesto solo se configurato dall’utente.
