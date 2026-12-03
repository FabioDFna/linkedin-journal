# LinkedIn Journal

LinkedIn Journal è una web app locale per importare gli export Excel di LinkedIn e seguire nel tempo le metriche dei post e dell’account.

## Funzionalità

- Importazione di file `.xlsx` esportati da LinkedIn: post, impressioni, reazioni, commenti e metriche aggiuntive disponibili nel report.
- Storico giornaliero per post: una nuova rilevazione viene salvata per data; reimportare lo stesso report aggiorna i dati di quella data senza duplicarli.
- Panoramica account con grafico giornaliero, demografia di follower e contenuti, e filtri sugli ultimi 7 giorni, 30 giorni o 365 giorni. La vista iniziale mostra la settimana.
- Tabella dei post importati, con modifica delle metriche e possibilità di eliminare un post.
- Interfaccia installabile come PWA. L’applicazione e il database restano sul computer locale.

Non usa le API di LinkedIn: i dati vengono letti dai report Excel scelti dall’utente.

## Requisiti

- Node.js 22 o successivo
- npm

## Avvio

```bash
npm ci
npm start
```

Apri <http://127.0.0.1:3000/> nel browser. Su Windows puoi anche avviare `Avvia LinkedIn Journal.bat`: installa le dipendenze se mancano, sceglie una porta libera e apre la nuova istanza. Il database viene creato vuoto nella cartella estratta.

Per lo sviluppo è disponibile `npm run dev`. I test si eseguono con:

```bash
npm test
```

## Importazione dei report

Nella dashboard seleziona **Importa Excel** e scegli un file `.xlsx` esportato da LinkedIn (massimo 10 MB). I post vengono riconosciuti tramite il loro URL; le rilevazioni e i dati aggregati vengono aggiunti o aggiornati nel database locale.

## Dati e privacy

Il database SQLite viene creato automaticamente in `db/linkedin-tracker.sqlite` nella cartella dell’app. Per usare un percorso diverso, imposta la variabile d’ambiente `LINKEDIN_DB_PATH` prima di avviare il server.

Il server ascolta solo su `127.0.0.1`. Il database locale e i file Excel/CSV sono esclusi da Git tramite `.gitignore`: non includerli nei commit o nei repository pubblici. I grafici usano Chart.js da CDN e richiedono una connessione a Internet per caricare la libreria.

## Struttura del progetto

- `server.js`: avvio di Express e pubblicazione dell’interfaccia.
- `routes/` e `controllers/`: API per post, metriche, analytics e importazione.
- `services/linkedinWorkbook.js`: lettura e normalizzazione dei fogli Excel.
- `db/database.js`: schema SQLite e migrazioni.
- `public/`: dashboard, stili, JavaScript e risorse PWA.
- `tests/`: test end-to-end delle API, dell’importazione e dello storico.

## Autore e licenza

Copyright (c) 2026 Fabio Di Fusco. Il progetto è distribuito con licenza MIT; consulta il file [LICENSE](./LICENSE).
