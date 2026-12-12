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
  },
  requestBinary: async (url, options = {}) => {
    const result = await ipcRenderer.invoke('linkedin-journal:api-request', {
      url,
      method: options.method,
      headers: options.headers,
      body: options.body,
      binary: true
    });
    const binary = atob(result.bodyBase64 || '');
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return {
      status: result.status,
      ok: result.status >= 200 && result.status < 300,
      contentType: result.contentType,
      contentDisposition: result.contentDisposition,
      blob: new Blob([bytes], { type: result.contentType })
    };
  }
});
