const { contextBridge, ipcRenderer } = require('electron');

function request(operation, ...args) {
  const result = ipcRenderer.sendSync('habit-plan:storage', operation, ...args);
  if (!result?.ok) throw new Error('Could not access the local database');
  return result.value;
}

contextBridge.exposeInMainWorld('habitDatabase', {
  needsImport: () => request('needsImport'),
  importLegacy: (entries) => request('importLegacy', entries),
  getItem: (key) => request('getItem', key),
  setItem: (key, value) => request('setItem', key, value),
});
