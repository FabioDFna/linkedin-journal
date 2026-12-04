const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('linkedinJournalDesktop', {
  requestJson: async (url, options = {}) => {
    const result = await ipcRenderer.invoke('linkedin-journal:api-request', {
      url,
      method: options.method,
      headers: options.headers,
      body: options.body
    });

    return {
      status: result.status,
      ok: result.status >= 200 && result.status < 300,
      json: async () => result.body ? JSON.parse(result.body) : null
    };
  }
});
