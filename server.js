const express = require('express');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT || 3000);

// 512kb: abbastanza per importare via JSON uno snapshot del feed (max 25 post).
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: false }));
app.use('/api/ideas', require('./routes/ideas'));
app.use('/api/jobs', require('./routes/jobs'));
app.use('/api/posts', require('./routes/posts'));
app.use('/api/metrics', require('./routes/metrics'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/import', require('./routes/import'));
app.use('/api/data', require('./routes/data'));
app.use('/api', (req, res) => {
  res.status(404).json({ error: 'Endpoint API non trovato.' });
});
app.use(express.static(path.join(__dirname, 'public')));

app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  console.error(err);
  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 500
    ? err.status
    : 500;
  const message = status < 500 ? 'Richiesta non valida.' : 'Errore interno del server.';
  res.status(status).json({ error: message });
});

function startServer(port = PORT) {
  const server = app.listen(port, '127.0.0.1');
  server.once('listening', () => {
    const address = server.address();
    console.log(`Server avviato su http://127.0.0.1:${address.port}`);
  });
  return server;
}

if (require.main === module) {
  const server = startServer();
  server.on('error', (error) => {
    console.error(`Impossibile avviare il server sulla porta ${PORT}: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { startServer };
