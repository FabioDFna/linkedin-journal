# Changelog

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
