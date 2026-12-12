const { app, BrowserWindow, dialog, ipcMain, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

let mainWindow;
let server;
let database;
let isClosing = false;

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.focus();
    }
  });

  app.whenReady()
    .then(startApplication)
    .catch((error) => {
      console.error('Avvio di LinkedIn Journal non riuscito:', error);
      dialog.showErrorBox(
        'LinkedIn Journal non si è avviato',
        'Non è stato possibile avviare l’applicazione. Riprova e, se il problema persiste, contatta il supporto.'
      );
      app.quit();
    });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      startApplication().catch((error) => {
        console.error('Riapertura di LinkedIn Journal non riuscita:', error);
        app.quit();
      });
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });

  app.on('before-quit', (event) => {
    if (isClosing || !server) {
      return;
    }

    event.preventDefault();
    isClosing = true;
    const activeServer = server;
    server = null;
    const finishClosing = () => {
      if (database && database.open) {
        database.close();
      }
      app.quit();
    };

    if (activeServer.listening) {
      activeServer.close(finishClosing);
    } else {
      finishClosing();
    }
  });
}

async function startApplication() {
  if (mainWindow) {
    return;
  }

  app.setName('LinkedIn Journal');
  app.setAppUserModelId('it.fabiodifusco.linkedinjournal');
  const userDataPath = app.getPath('userData');
  fs.mkdirSync(userDataPath, { recursive: true });
  process.env.LINKEDIN_DB_PATH = path.join(userDataPath, 'linkedin-tracker.sqlite');

  const { startServer } = require('./server');
  database = require('./db/database');
  server = startServer(0);

  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Il server locale non ha fornito un indirizzo valido.');
  }

  const apiOrigin = `http://127.0.0.1:${address.port}`;
  const appFileUrl = pathToFileURL(path.join(__dirname, 'public', 'index.html')).href;
  ipcMain.handle('linkedin-journal:api-request', async (event, request) => {
    if (event.senderFrame.url !== appFileUrl) {
      throw new Error('Richiesta API non autorizzata.');
    }

    const requestUrl = new URL(request.url, apiOrigin);
    const method = String(request.method || 'GET').toUpperCase();
    if (requestUrl.origin !== apiOrigin || !requestUrl.pathname.startsWith('/api/') ||
        !['GET', 'POST', 'PUT', 'DELETE'].includes(method)) {
      throw new Error('Richiesta API non valida.');
    }

    const response = await fetch(requestUrl, {
      method,
      headers: request.headers,
      body: request.body
    });
    if (request.binary) {
      const buffer = Buffer.from(await response.arrayBuffer());
      return {
        status: response.status,
        bodyBase64: buffer.toString('base64'),
        contentType: response.headers.get('content-type') || 'application/octet-stream',
        contentDisposition: response.headers.get('content-disposition') || ''
      };
    }
    return { status: response.status, body: await response.text() };
  });

  mainWindow = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 960,
    minHeight: 700,
    autoHideMenuBar: true,
    icon: path.join(__dirname, 'public', 'icons', 'icon-192.png'),
    webPreferences: {
      preload: path.join(__dirname, 'electron-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (new URL(url).protocol === 'https:') {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (url !== appFileUrl) {
      event.preventDefault();
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await mainWindow.loadFile(path.join(__dirname, 'public', 'index.html'));
}
