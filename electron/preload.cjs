'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const api = {
  platform: process.platform,

  app: {
    info: () => ipcRenderer.invoke('app:info'),
    openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
    copyText: (text) => ipcRenderer.invoke('clipboard:write', { text: String(text) }),
    onMenuCommand: (callback) => {
      const listener = (_event, id) => callback(id);
      ipcRenderer.on('menu:command', listener);
      return () => ipcRenderer.removeListener('menu:command', listener);
    },
    onOpenedNote: (callback) => {
      const listener = (_event, id) => callback(id);
      ipcRenderer.on('app:opened-note', listener);
      return () => ipcRenderer.removeListener('app:opened-note', listener);
    },
    onE2EReady: (callback) => {
      const listener = () => callback();
      ipcRenderer.on('e2e:ready', listener);
      return () => ipcRenderer.removeListener('e2e:ready', listener);
    },
  },

  updates: {
    get: () => ipcRenderer.invoke('updates:get'),
    act: (action) => ipcRenderer.send('updates:act', action),
    onState: (callback) => {
      const listener = (_event, state) => callback(state);
      ipcRenderer.on('updates:state', listener);
      return () => ipcRenderer.removeListener('updates:state', listener);
    },
  },

  window: {
    minimize: () => ipcRenderer.invoke('window:action', 'minimize'),
    toggleMaximize: () => ipcRenderer.invoke('window:action', 'toggle-maximize'),
    close: () => ipcRenderer.invoke('window:action', 'close'),
    onMaximized: (callback) => {
      const listener = (_event, value) => callback(Boolean(value));
      ipcRenderer.on('window:maximized', listener);
      return () => ipcRenderer.removeListener('window:maximized', listener);
    },
  },

  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    set: (settings) => ipcRenderer.invoke('settings:set', settings),
  },

  dialog: {
    pickFiles: (options) => ipcRenderer.invoke('dialog:pick-files', options),
    pickFolder: (options) => ipcRenderer.invoke('dialog:pick-folder', options),
  },

  files: {
    readText: (filePath) => ipcRenderer.invoke('files:read-text', filePath),
  },

  notes: {
    list: () => ipcRenderer.invoke('notes:list'),
    create: (initial) => ipcRenderer.invoke('notes:create', initial),
    save: (note) => ipcRenderer.invoke('notes:save', note),
    delete: (id) => ipcRenderer.invoke('notes:delete', id),
    importFiles: (files) => ipcRenderer.invoke('notes:import', files),
    exportFile: (payload) => ipcRenderer.invoke('notes:export-file', payload),
  },

  export: {
    pdf: (payload) => ipcRenderer.invoke('export:pdf', payload),
    print: (payload) => ipcRenderer.invoke('export:print', payload),
    docx: (payload) => ipcRenderer.invoke('export:docx', payload),
  },

  fonts: {
    read: (fileName) => ipcRenderer.invoke('fonts:read', fileName),
    importCustom: () => ipcRenderer.invoke('fonts:import-custom'),
    loadCustom: (fileName) => ipcRenderer.invoke('fonts:load-custom', fileName),
  },

  language: {
    read: () => ipcRenderer.invoke('language:read'),
  },

  clipboard: {
    write: (payload) => ipcRenderer.invoke('clipboard:write', payload),
  },

  edit: {
    role: (action) => ipcRenderer.invoke('edit:role', action),
  },

  sync: {
    status: () => ipcRenderer.invoke('sync:status'),
    run: () => ipcRenderer.invoke('sync:run'),
    detect: () => ipcRenderer.invoke('sync:detect'),
    chooseFolder: () => ipcRenderer.invoke('sync:choose-folder'),
    openFolder: (folder) => ipcRenderer.invoke('sync:open-folder', folder),
    onStatus: (callback) => {
      const listener = (_event, status) => callback(status);
      ipcRenderer.on('sync:status', listener);
      return () => ipcRenderer.removeListener('sync:status', listener);
    },
    onNotesChanged: (callback) => {
      const listener = (_event, payload) => callback(payload);
      ipcRenderer.on('notes:changed', listener);
      return () => ipcRenderer.removeListener('notes:changed', listener);
    },
  },
};

contextBridge.exposeInMainWorld('nexa', api);
