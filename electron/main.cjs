'use strict';

const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  Menu,
  shell,
  clipboard,
  nativeTheme,
  net,
} = require('electron');
const path = require('node:path');
const fsp = require('node:fs/promises');
const fs = require('node:fs');
const os = require('node:os');

const storage = require('./storage.cjs');
const sync = require('./sync.cjs');
const { createUpdater } = require('./updates.cjs');
const { installerName } = require('./installers.cjs');
const MarkdownIt = require('markdown-it');
const { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, ListLevel } = require('docx');

const APP_NAME = 'Nexanasikh';
const IS_MAC = process.platform === 'darwin';
const IS_DEV = Boolean(process.env.VITE_DEV_SERVER_URL);

app.setName(APP_NAME);

// Isolated profile for automated tests / development without touching the real library.
if (process.env.NEXA_USER_DATA) {
  app.setPath('userData', process.env.NEXA_USER_DATA);
}

let mainWindow = null;
let paths = null;
let lastSyncStatus = {
  state: 'disabled',
  folder: null,
  lastSyncAt: null,
  message: null,
};
let syncRunning = false;
let syncAgain = false;
let syncTimer = null;
let syncInterval = null;
const pendingOpenFiles = [];

function initPaths() {
  const userData = app.getPath('userData');
  paths = {
    userData,
    libraryDir: path.join(userData, 'library'),
    settingsFile: path.join(userData, 'settings.json'),
    syncStateFile: path.join(userData, 'sync-state.json'),
    customFontsDir: path.join(userData, 'fonts'),
    exportsDir: path.join(userData, 'exports'),
    projectRoot: path.join(__dirname, '..'),
    fontsDir: IS_DEV
      ? path.join(__dirname, '..', 'public', 'fonts')
      : path.join(app.getAppPath(), 'dist', 'fonts'),
    preload: path.join(__dirname, 'preload.cjs'),
  };
}

function broadcast(channel, payload) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send(channel, payload);
  }
}

function sendMenuCommand(id) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('menu:command', id);
  }
}

async function readSettings() {
  try {
    return JSON.parse(await fsp.readFile(paths.settingsFile, 'utf8'));
  } catch {
    return {};
  }
}

async function writeSettings(settings) {
  await storage.writeFileAtomic(paths.settingsFile, JSON.stringify(settings, null, 2));
}

async function readSyncState() {
  try {
    return sync.normalizeState(JSON.parse(await fsp.readFile(paths.syncStateFile, 'utf8')));
  } catch {
    return sync.emptyState();
  }
}

function emitSyncStatus(patch) {
  lastSyncStatus = { ...lastSyncStatus, ...patch, at: new Date().toISOString() };
  broadcast('sync:status', lastSyncStatus);
}

function scheduleSync(delay = 1200) {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    runSync('auto').catch(() => {});
  }, delay);
}

async function runSync(reason = 'manual') {
  const settings = await readSettings();
  const config = settings.sync || {};
  if (!config.enabled || !config.folder) {
    if (lastSyncStatus.state !== 'disabled' || lastSyncStatus.folder !== (config.folder || null)) {
      emitSyncStatus({ state: 'disabled', folder: config.folder || null, message: null });
    }
    return { ok: false, reason: 'disabled' };
  }
  if (syncRunning) {
    syncAgain = true;
    return { ok: false, reason: 'busy' };
  }
  syncRunning = true;
  emitSyncStatus({ state: 'syncing', folder: config.folder, message: null, reason });
  let result;
  try {
    // Migrate legacy UUID-named files to title-based names on both sides.
    try {
      await storage.migrateFilenames(paths.libraryDir);
    } catch {}
    try {
      await storage.migrateFilenames(config.folder);
    } catch {}
    const state = await readSyncState();
    const { state: nextState, stats } = await sync.syncLibraries(
      paths.libraryDir,
      config.folder,
      state,
    );
    await storage.writeFileAtomic(paths.syncStateFile, JSON.stringify(nextState));
    emitSyncStatus({
      state: 'synced',
      folder: config.folder,
      lastSyncAt: new Date().toISOString(),
      message: null,
      stats,
    });
    if (stats.pulled > 0 || stats.conflicts > 0) {
      broadcast('notes:changed', { reason, stats });
    }
    result = { ok: true, stats };
  } catch (error) {
    const message = error && error.message ? error.message : String(error);
    emitSyncStatus({ state: 'error', folder: config.folder, message });
    result = { ok: false, error: message };
  } finally {
    syncRunning = false;
    if (syncAgain) {
      syncAgain = false;
      scheduleSync(60);
    }
  }
  return result;
}

function detectCloudFolders() {
  const home = app.getPath('home');
  const candidates = [];
  const add = (provider, folder) => {
    try {
      if (!folder) return;
      if (!fs.existsSync(folder)) return;
      if (!fs.statSync(folder).isDirectory()) return;
      if (candidates.some((c) => c.path === folder)) return;
      candidates.push({
        provider,
        path: folder,
        suggestedPath: path.join(folder, APP_NAME),
      });
    } catch {
      // Ignore inaccessible provider folders.
    }
  };

  if (IS_MAC) {
    add('iCloud Drive', path.join(home, 'Library', 'Mobile Documents', 'com~apple~CloudDocs'));
    const cloudStorage = path.join(home, 'Library', 'CloudStorage');
    try {
      for (const entry of fs.readdirSync(cloudStorage)) {
        const full = path.join(cloudStorage, entry);
        if (/^OneDrive/i.test(entry)) add('OneDrive', full);
        else if (/^GoogleDrive/i.test(entry)) add('Google Drive', full);
        else if (/^Dropbox/i.test(entry)) add('Dropbox', full);
        else if (/^Box/i.test(entry)) add('Box', full);
      }
    } catch {
      // CloudStorage folder is optional.
    }
    add('OneDrive', path.join(home, 'OneDrive'));
    add('Google Drive', path.join(home, 'Google Drive'));
    add('Dropbox', path.join(home, 'Dropbox'));
  } else if (process.platform === 'win32') {
    const profile = process.env.USERPROFILE || home;
    add('OneDrive', process.env.OneDrive || process.env.OneDriveConsumer || path.join(profile, 'OneDrive'));
    add('iCloud Drive', path.join(profile, 'iCloudDrive'));
    add('Google Drive', path.join(profile, 'Google Drive'));
    add('Dropbox', path.join(profile, 'Dropbox'));
    add('Box', path.join(profile, 'Box'));
  } else {
    add('OneDrive', path.join(home, 'OneDrive'));
    add('Google Drive', path.join(home, 'Google Drive'));
    add('Dropbox', path.join(home, 'Dropbox'));
    add('Nextcloud', path.join(home, 'Nextcloud'));
  }
  return candidates;
}

async function renderPrintable(html, options = {}) {
  await storage.ensureDir(paths.exportsDir);
  const tmp = path.join(
    paths.exportsDir,
    `print-${Date.now()}-${Math.random().toString(36).slice(2)}.html`,
  );
  await fsp.writeFile(tmp, html, 'utf8');
  const win = new BrowserWindow({
    show: Boolean(options.show),
    width: 900,
    height: 1200,
    title: APP_NAME,
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      javascript: true,
    },
  });
  try {
    await win.loadFile(tmp);
    await win.webContents
      .executeJavaScript(
        `(async () => {
          if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) {} }
          const images = Array.from(document.images || []);
          await Promise.all(images.map((img) => img.complete ? Promise.resolve() : new Promise((resolve) => {
            const done = () => resolve();
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
            setTimeout(done, 4000);
          })));
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          return true;
        })()`,
      )
      .catch(() => {});
    return { win, tmp };
  } catch (error) {
    try {
      win.destroy();
    } catch {}
    await fsp.unlink(tmp).catch(() => {});
    throw error;
  }
}

function cleanupPrintable({ win, tmp }) {
  try {
    if (win && !win.isDestroyed()) win.destroy();
  } catch {}
  if (tmp) fsp.unlink(tmp).catch(() => {});
}

function formatFilters(filters) {
  if (!Array.isArray(filters) || filters.length === 0) {
    return [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }];
  }
  return filters.map((f) => ({
    name: String(f.name || 'File'),
    extensions: Array.isArray(f.extensions) ? f.extensions.map(String) : ['txt'],
  }));
}

async function findVaultFile(fileName) {
  const safe = path.basename(String(fileName || ''));
  if (!safe || !/^[\w.-]+\.(ttf|otf|woff2?|css)$/i.test(safe)) {
    throw new Error('Invalid font file name');
  }
  for (const dir of [paths.fontsDir, paths.customFontsDir]) {
    const candidate = path.join(dir, safe);
    try {
      await fsp.access(candidate);
      return candidate;
    } catch {}
  }
  throw new Error('Font not found');
}

// Check for Updates: the work is in updates.cjs. The update window (from the menu),
// About and Settings all show its state.
let updateWindow = null;
const updater = createUpdater({
  appName: APP_NAME,
  version: app.getVersion(),
  repoUrl: 'https://github.com/atifrather001/nexanasikh',
  platform: process.platform,
  installerName: (version) => installerName(version, process.platform),
  downloadsDir: () => app.getPath('downloads'),
  fetch: (url, init) => net.fetch(url, init),
  openPath: (file) => shell.openPath(file),
  reveal: (file) => shell.showItemInFolder(file),
  onState: (state) => broadcast('updates:state', state),
});

// From the menu: check right away and show the result in its own small window.
function checkForUpdates() {
  void updater.run();
  if (updateWindow) {
    updateWindow.show();
    updateWindow.focus();
    return;
  }
  updateWindow = new BrowserWindow({
    width: 440,
    height: 210,
    useContentSize: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    show: false,
    title: 'Check for Updates',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#171B21' : '#F4F6F8',
    titleBarStyle: IS_MAC ? 'hiddenInset' : 'default',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'updatesPreload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });
  updateWindow.setMenu(null);
  updateWindow.loadFile(path.join(__dirname, 'updates.html'));
  updateWindow.once('ready-to-show', () => updateWindow?.show());
  updateWindow.on('closed', () => {
    updateWindow = null;
  });
}

function registerIpc() {
  ipcMain.handle('updates:get', () => updater.state());
  ipcMain.on('updates:act', (_event, action) => {
    if (action === 'run') void updater.run();
    else if (action === 'cancel') updater.cancel();
    else if (action === 'quit') app.quit();
  });
  ipcMain.on('updates:close', () => updateWindow?.close());

  ipcMain.handle('app:info', () => ({
    name: APP_NAME,
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    platform: process.platform,
    arch: process.arch,
    osRelease: os.release(),
    systemVersion: typeof process.getSystemVersion === 'function' ? process.getSystemVersion() : '',
    isPackaged: app.isPackaged,
    libraryPath: paths.libraryDir,
  }));

  ipcMain.handle('app:open-external', async (_event, url) => {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) return false;
    await shell.openExternal(url);
    return true;
  });

  ipcMain.handle('clipboard:write', async (_event, payload) => {
    if (!payload || typeof payload.text !== 'string') return false;
    if (typeof payload.html === 'string') {
      clipboard.write({ text: payload.text, html: payload.html });
    } else {
      clipboard.writeText(payload.text);
    }
    return true;
  });

  ipcMain.handle('window:action', async (_event, action) => {
    if (!mainWindow) return null;
    if (action === 'minimize') mainWindow.minimize();
    else if (action === 'toggle-maximize') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
    } else if (action === 'close') mainWindow.close();
    else if (action === 'toggle-fullscreen') {
      mainWindow.setFullScreen(!mainWindow.isFullScreen());
    }
    return mainWindow.isMaximized();
  });

  ipcMain.handle('edit:role', async (_event, action) => {
    if (!mainWindow) return false;
    const allowed = ['undo', 'redo', 'cut', 'copy', 'paste', 'selectAll'];
    if (!allowed.includes(action)) return false;
    mainWindow.webContents[action]();
    return true;
  });

  ipcMain.handle('settings:get', async () => readSettings());

  ipcMain.handle('settings:set', async (_event, settings) => {
    if (!settings || typeof settings !== 'object') throw new Error('Invalid settings');
    await writeSettings(settings);
    if (['system', 'light', 'dark'].includes(settings.appearance)) {
      nativeTheme.themeSource = settings.appearance;
    }
    scheduleSync(700);
    return settings;
  });

  ipcMain.handle('dialog:pick-files', async (_event, options = {}) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: options.title || 'Open',
      properties: options.multi
        ? ['openFile', 'multiSelections']
        : ['openFile'],
      filters: formatFilters(options.filters),
    });
    return result.canceled ? [] : result.filePaths;
  });

  ipcMain.handle('dialog:pick-folder', async (_event, options = {}) => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: options.title || 'Choose Folder',
      defaultPath: options.defaultPath || app.getPath('documents'),
      properties: ['openDirectory', 'createDirectory'],
    });
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0];
  });

  ipcMain.handle('files:read-text', async (_event, filePath) => {
    if (typeof filePath !== 'string') throw new Error('Invalid path');
    const stat = await fsp.stat(filePath);
    if (!stat.isFile() || stat.size > 5 * 1024 * 1024) throw new Error('File is not readable text (max 5 MB)');
    return fsp.readFile(filePath, 'utf8');
  });

  ipcMain.handle('notes:list', async () => storage.listNotes(paths.libraryDir));

  ipcMain.handle('notes:create', async (_event, initial = {}) => {
    const note = await storage.createNote(paths.libraryDir, initial);
    scheduleSync();
    return note;
  });

  ipcMain.handle('notes:save', async (_event, note) => {
    const saved = await storage.saveNote(paths.libraryDir, note);
    scheduleSync();
    return saved;
  });

  ipcMain.handle('notes:delete', async (_event, id) => {
    const tombstone = await storage.deleteNote(paths.libraryDir, id);
    scheduleSync();
    return tombstone;
  });

  ipcMain.handle('notes:import', async (_event, files) => {
    const imported = await storage.importNotes(paths.libraryDir, files);
    if (imported.length > 0) scheduleSync();
    return imported;
  });

  ipcMain.handle('notes:export-file', async (_event, payload) => {
    if (!payload || typeof payload.content !== 'string') throw new Error('Invalid export payload');
    const filters = formatFilters(payload.filters);
    const defaultName = path.basename(String(payload.suggestedName || 'Nexanasikh-export'));
    const result = await dialog.showSaveDialog(mainWindow, {
      title: payload.title || 'Export',
      defaultPath: path.join(app.getPath('documents'), defaultName),
      filters,
    });
    if (result.canceled || !result.filePath) return null;
    let target = result.filePath;
    const ext = filters[0] && filters[0].extensions[0];
    if (ext && !path.extname(target)) target = `${target}.${ext}`;
    const data = payload.encoding === 'base64'
      ? Buffer.from(payload.content, 'base64')
      : payload.content;
    await fsp.writeFile(target, data);
    return target;
  });

  ipcMain.handle('export:pdf', async (_event, payload) => {
    if (!payload || typeof payload.html !== 'string') throw new Error('Invalid PDF payload');
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export PDF',
      defaultPath: path.join(app.getPath('documents'), path.basename(payload.suggestedName || 'Nexanasikh.pdf')),
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (result.canceled || !result.filePath) return null;
    let target = result.filePath;
    if (!path.extname(target)) target = `${target}.pdf`;
    const printable = await renderPrintable(payload.html, { show: false });
    try {
      const pdf = await printable.win.webContents.printToPDF({
        printBackground: true,
        preferCSSPageSize: true,
      });
      await fsp.writeFile(target, pdf);
      return target;
    } finally {
      cleanupPrintable(printable);
    }
  });

  ipcMain.handle('export:docx', async (_event, payload) => {
    if (!payload || typeof payload.content !== 'string') throw new Error('Invalid DOCX payload');
    const result = await dialog.showSaveDialog(mainWindow, {
      title: 'Export Microsoft Word',
      defaultPath: path.join(app.getPath('documents'), path.basename(payload.suggestedName || 'Nexanasikh.docx')),
      filters: [{ name: 'Microsoft Word', extensions: ['docx'] }],
    });
    if (result.canceled || !result.filePath) return null;
    let target = result.filePath;
    if (!path.extname(target)) target = `${target}.docx`;

    const md = new MarkdownIt({ html: false, linkify: true, typographer: true });
    const direction = (payload.direction || 'ltr') === 'rtl' ? 'rtl' : 'ltr';
    const align = direction === 'rtl' ? AlignmentType.RIGHT : AlignmentType.LEFT;
    const tokens = md.parse(payload.content || '', {});
    const children = [];
    let i = 0;
    while (i < tokens.length) {
      const t = tokens[i];
      if (t.type === 'heading_open') {
        const level = Math.min(Math.max(parseInt(t.tag.slice(1), 10) || 1, 1), 6);
        i += 1;
        const inline = tokens[i] || {};
        children.push(
          new Paragraph({
            text: inline.content || '',
            heading: HeadingLevel[`HEADING_${level}`],
            alignment: align,
          }),
        );
      } else if (t.type === 'paragraph_open' || t.type === 'blockquote_open') {
        i += 1;
        const inline = tokens[i] || {};
        const runs = [];
        const rest = inline.content || '';
        const re = /(\*\*.+?\*\*|\*[^*]+?\*|`[^`]+`)/g;
        let last = 0;
        let m;
        while ((m = re.exec(rest))) {
          if (m.index > last) runs.push(new TextRun({ text: rest.slice(last, m.index) }));
          const tok = m[0];
          if (tok.startsWith('**') && tok.endsWith('**')) runs.push(new TextRun({ text: tok.slice(2, -2), bold: true }));
          else if (tok.startsWith('*') && tok.endsWith('*')) runs.push(new TextRun({ text: tok.slice(1, -1), italics: true }));
          else runs.push(new TextRun({ text: tok }));
          last = m.index + tok.length;
        }
        if (last < rest.length) runs.push(new TextRun({ text: rest.slice(last) }));
        if (runs.length === 0) runs.push(new TextRun({ text: '' }));
        children.push(new Paragraph({ children: runs, alignment: align, indent: t.type === 'blockquote_open' ? 720 : undefined }));
      } else if (t.type === 'hr') {
        children.push(new Paragraph({
          children: [new TextRun({ text: '—' })],
          alignment: align,
          border: { bottom: { size: 6, space: 1, color: 'auto', style: 'single' } },
        }));
      } else if (t.type === 'fence' || t.type === 'code_block') {
        children.push(new Paragraph({ children: [new TextRun({ text: t.content })], alignment: align, indent: 720 }));
      } else if (t.type === 'hardbreak' || t.type === 'softbreak') {
        children.push(new Paragraph({ children: [], alignment: align }));
      }
      i += 1;
    }
    if (children.length === 0) children.push(new Paragraph({ children: [], alignment: align }));

    const doc = new Document({
      creator: 'Nexanasikh',
      title: payload.title || 'Untitled',
      description: 'Exported from Nexanasikh',
      sections: [{ children }],
    });
    const blob = await Packer.toBlob(doc);
    const buf = Buffer.from(await blob.arrayBuffer());
    await fsp.writeFile(target, buf);
    return target;
  });

  ipcMain.handle('export:print', async (_event, payload) => {
    if (!payload || typeof payload.html !== 'string') throw new Error('Invalid print payload');
    const printable = await renderPrintable(payload.html, { show: true });
    return await new Promise((resolve) => {
      printable.win.webContents.print(
        { silent: false, printBackground: true },
        (success, failureReason) => {
          cleanupPrintable(printable);
          resolve({ ok: success, reason: failureReason || null });
        },
      );
    });
  });

  ipcMain.handle('fonts:read', async (_event, fileName) => {
    const file = await findVaultFile(fileName);
    const data = await fsp.readFile(file);
    return { fileName: path.basename(file), base64: data.toString('base64') };
  });

  ipcMain.handle('fonts:import-custom', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose a font file',
      properties: ['openFile'],
      filters: [{ name: 'Fonts', extensions: ['ttf', 'otf', 'woff', 'woff2'] }],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const source = result.filePaths[0];
    const stat = await fsp.stat(source);
    if (stat.size > 25 * 1024 * 1024) throw new Error('Font file is too large (max 25 MB)');
    const base = path.basename(source).replace(/[^A-Za-z0-9._-]/g, '_');
    const fileName = `custom-${base}`;
    await storage.ensureDir(paths.customFontsDir);
    await fsp.copyFile(source, path.join(paths.customFontsDir, fileName));
    const data = await fsp.readFile(source);
    return { fileName, originalName: path.basename(source), base64: data.toString('base64') };
  });

  ipcMain.handle('fonts:load-custom', async (_event, fileName) => {
    const safe = path.basename(String(fileName || ''));
    if (!/^custom-[\w.-]+\.(ttf|otf|woff2?)$/i.test(safe)) throw new Error('Invalid custom font name');
    const file = path.join(paths.customFontsDir, safe);
    const data = await fsp.readFile(file);
    return { fileName: safe, base64: data.toString('base64') };
  });

  ipcMain.handle('sync:status', async () => lastSyncStatus);
  ipcMain.handle('sync:run', async () => runSync('manual'));
  ipcMain.handle('sync:detect', async () => detectCloudFolders());
  ipcMain.handle('sync:choose-folder', async () => {
    const result = await dialog.showOpenDialog(mainWindow, {
      title: 'Choose a cloud sync folder',
      properties: ['openDirectory', 'createDirectory'],
    });
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0];
  });
  ipcMain.handle('sync:open-folder', async (_event, folder) => {
    const target = folder || paths.libraryDir;
    if (typeof target !== 'string') return 'Invalid folder';
    try {
      await fsp.access(target);
    } catch {
      await storage.ensureDir(target).catch(() => {});
    }
    return shell.openPath(target);
  });
}

function buildMenu() {
  if (!IS_MAC) {
    Menu.setApplicationMenu(null);
    return;
  }
  const cmd = (label, id, accelerator) => ({
    label,
    click: () => sendMenuCommand(id),
    ...(accelerator ? { accelerator, registerAccelerator: false } : {}),
  });
  const sep = { type: 'separator' };
  const template = [
    {
      label: APP_NAME,
      submenu: [
        cmd('About Nexanasikh', 'app.about'),
        { label: 'Check for Updates…', click: checkForUpdates },
        sep,
        cmd('Settings…', 'app.settings', 'Cmd+,'),
        sep,
        { role: 'services' },
        sep,
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        sep,
        { role: 'quit' },
      ],
    },
    {
      label: 'File',
      submenu: [
        cmd('New Note', 'file.new', 'Cmd+N'),
        cmd('Open…', 'file.open', 'Cmd+O'),
        cmd('Save', 'file.save', 'Cmd+S'),
        sep,
        {
          label: 'Export As',
          submenu: [
            cmd('PDF…', 'file.export.pdf'),
            cmd('HTML…', 'file.export.html'),
            cmd('Microsoft Word (.docx)…', 'file.export.docx'),
            cmd('Markdown (.md)…', 'file.export.md'),
          ],
        },
        cmd('Print…', 'file.print', 'Cmd+P'),
        sep,
        { role: 'close' },
      ],
    },
    {
      label: 'Edit',
      submenu: [
        cmd('Undo', 'edit.undo', 'Cmd+Z'),
        cmd('Redo', 'edit.redo', 'Shift+Cmd+Z'),
        sep,
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' },
        { role: 'selectAll' },
        sep,
        cmd('Find…', 'edit.find', 'Cmd+F'),
        cmd('Find Next', 'edit.findNext', 'Cmd+G'),
        cmd('Find Previous', 'edit.findPrevious', 'Shift+Cmd+G'),
        cmd('Replace…', 'edit.replace', 'Alt+Cmd+F'),
        sep,
        cmd('Copy as HTML', 'edit.copyHtml'),
      ],
    },
    {
      label: 'View',
      submenu: [
        cmd('Show Preview', 'view.togglePreview', 'Cmd+R'),
        cmd('Show Format Sidebar', 'view.toggleFormatSidebar', 'Cmd+T'),
        cmd('Show Notes Sidebar', 'view.toggleNotesSidebar', 'Cmd+\\'),
        sep,
        {
          label: 'Appearance',
          submenu: [
            cmd('System', 'view.appearance.system'),
            cmd('Light', 'view.appearance.light'),
            cmd('Dark', 'view.appearance.dark'),
          ],
        },
        cmd('Night Mode', 'view.toggleNight', 'Shift+Cmd+L'),
        cmd('Responsive Text Sizing', 'view.toggleResponsive'),
        sep,
        cmd('Increase Font Size', 'view.fontIncrease', 'Cmd+='),
        cmd('Decrease Font Size', 'view.fontDecrease', 'Cmd+-'),
        cmd('Reset Font Size', 'view.fontReset', 'Cmd+0'),
        sep,
        cmd('Show Status Bar', 'view.toggleStatusBar'),
        cmd('Show Line Count', 'view.toggleLineCount'),
        sep,
        cmd('Sync Now', 'view.syncNow'),
      ],
    },
    {
      label: 'Format',
      submenu: [
        cmd('Bold', 'format.bold', 'Cmd+B'),
        cmd('Italic', 'format.italic', 'Cmd+I'),
        cmd('Inline Code', 'format.inlineCode', 'Cmd+`'),
        cmd('Code Block', 'format.codeBlock', 'Shift+Cmd+`'),
        cmd('Link', 'format.link', 'Cmd+K'),
        cmd('Image', 'format.image', 'Alt+Cmd+I'),
        sep,
        cmd('Heading 1', 'format.heading1', 'Alt+Cmd+1'),
        cmd('Heading 2', 'format.heading2', 'Alt+Cmd+2'),
        cmd('Heading 3', 'format.heading3', 'Alt+Cmd+3'),
        cmd('Heading 4', 'format.heading4', 'Alt+Cmd+4'),
        cmd('Heading 5', 'format.heading5', 'Alt+Cmd+5'),
        cmd('Heading 6', 'format.heading6', 'Alt+Cmd+6'),
        sep,
        cmd('Blockquote', 'format.blockquote', 'Shift+Cmd+.'),
        cmd('Unordered List', 'format.bulletList', 'Shift+Cmd+8'),
        cmd('Ordered List', 'format.numberedList', 'Shift+Cmd+7'),
        cmd('Horizontal Rule', 'format.hr', 'Alt+Cmd+H'),
        sep,
        {
          label: 'Writing Direction',
          submenu: [
            cmd('Automatic', 'format.direction.auto'),
            cmd('Left to Right', 'format.direction.ltr'),
            cmd('Right to Left', 'format.direction.rtl'),
          ],
        },
        cmd('Highlight Diacritics', 'format.toggleDiacritics'),
      ],
    },
    {
      label: 'Insert',
      submenu: [
        cmd('Line Break', 'insert.lineBreak'),
        cmd('Link', 'insert.link'),
        cmd('Image', 'insert.image'),
        cmd('Code Block', 'insert.codeBlock'),
        sep,
        {
          label: 'Implicit Directional Marks',
          submenu: [
            cmd('Left-to-Right Mark (LRM)', 'insert.lrm'),
            cmd('Right-to-Left Mark (RLM)', 'insert.rlm'),
            cmd('Arabic Letter Mark (ALM)', 'insert.alm'),
            cmd('Zero-Width Joiner (ZWJ)', 'insert.zwj'),
            cmd('Zero-Width Non-Joiner (ZWNJ)', 'insert.zwnj'),
          ],
        },
        {
          label: 'Explicit Directional Marks',
          submenu: [
            cmd('Left-to-Right Embedding (LRE)', 'insert.lre'),
            cmd('Right-to-Left Embedding (RLE)', 'insert.rle'),
            cmd('Pop Directional Formatting (PDF)', 'insert.pdf'),
            cmd('Left-to-Right Override (LRO)', 'insert.lro'),
            cmd('Right-to-Left Override (RLO)', 'insert.rlo'),
          ],
        },
        {
          label: 'Directional Isolates',
          submenu: [
            cmd('Left-to-Right Isolate (LRI)', 'insert.lri'),
            cmd('Right-to-Left Isolate (RLI)', 'insert.rli'),
            cmd('First-Strong Isolate (FSI)', 'insert.fsi'),
            cmd('Pop Directional Isolate (PDI)', 'insert.pdi'),
          ],
        },
      ],
    },
    {
      label: 'Transform',
      submenu: [
        cmd('Convert to HTML Entities', 'transform.htmlEntities'),
        cmd('Convert to Unicode Names', 'transform.unicodeNames'),
        cmd('Strip Diacritics', 'transform.stripDiacritics'),
        sep,
        cmd('Transliterate Latin to Urdu', 'transform.latinToUrdu'),
        cmd('Transliterate Latin to Arabic', 'transform.latinToArabic'),
        cmd('Transliterate Latin to Hebrew', 'transform.latinToHebrew'),
        cmd('Transliterate to Latin', 'transform.toLatin'),
        sep,
        cmd('Transliterate Selection (current target)', 'translit.selection'),
      ],
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        sep,
        { role: 'front' },
      ],
    },
    {
      label: 'Help',
      submenu: [
        cmd('Nexanasikh Help', 'app.help', 'F1'),
        cmd('Keyboard Shortcuts', 'app.shortcuts'),
        sep,
        cmd('Report an Issue', 'app.reportIssue'),
        cmd('GitHub Repository', 'app.github'),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1460,
    height: 940,
    minWidth: 1000,
    minHeight: 640,
    show: false,
    title: APP_NAME,
    backgroundColor: '#111513',
    frame: IS_MAC,
    titleBarStyle: IS_MAC ? 'hiddenInset' : undefined,
    trafficLightPosition: IS_MAC ? { x: 18, y: 17 } : undefined,
    webPreferences: {
      preload: paths.preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: true,
      backgroundThrottling: false,
    },
  });

  mainWindow.once('ready-to-show', () => mainWindow.show());
  mainWindow.on('maximize', () => mainWindow.webContents.send('window:maximized', true));
  mainWindow.on('unmaximize', () => mainWindow.webContents.send('window:maximized', false));
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const allowedDev = IS_DEV && url.startsWith(process.env.VITE_DEV_SERVER_URL);
    if (!allowedDev && !url.startsWith('file:')) {
      event.preventDefault();
    }
  });

  if (IS_DEV) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.webContents.on('did-finish-load', () => {
    if (process.env.NEXA_E2E === '1') {
      mainWindow.webContents.send('e2e:ready');
    }
    readSettings()
      .then((settings) => {
        if (settings.sync && settings.sync.enabled && settings.sync.folder) {
          runSync('startup').catch(() => {});
        } else {
          emitSyncStatus({ state: 'disabled', folder: (settings.sync && settings.sync.folder) || null });
        }
      })
      .catch(() => {});
    if (pendingOpenFiles.length > 0) {
      const files = pendingOpenFiles.splice(0, pendingOpenFiles.length);
      importAndNotify(files).catch(() => {});
    }
  });
}

async function importAndNotify(files) {
  const imported = await storage.importNotes(paths.libraryDir, files);
  if (imported.length > 0) {
    scheduleSync();
    broadcast('notes:changed', { reason: 'import' });
    broadcast('app:opened-note', imported[0].id);
  }
}

function existingFilesFromArgv(argv) {
  const result = [];
  for (const arg of argv.slice(1)) {
    if (!arg || arg.startsWith('-')) continue;
    if (!/\.(md|markdown|txt)$/i.test(arg)) continue;
    try {
      if (fs.existsSync(arg) && fs.statSync(arg).isFile()) result.push(arg);
    } catch {}
  }
  return result;
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, argv) => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
    const files = existingFilesFromArgv(argv);
    if (files.length > 0 && paths) importAndNotify(files).catch(() => {});
  });

  app.on('open-file', (event, filePath) => {
    event.preventDefault();
    if (paths) importAndNotify([filePath]).catch(() => {});
    else pendingOpenFiles.push(filePath);
  });

  app.whenReady().then(async () => {
    initPaths();
    await Promise.all([
      storage.ensureDir(paths.libraryDir),
      storage.ensureDir(paths.customFontsDir),
      storage.ensureDir(paths.exportsDir),
    ]);
    // One-time-safe migration for libraries created before title-based filenames.
    try {
      await storage.migrateFilenames(paths.libraryDir);
    } catch (error) {
      console.error('Filename migration failed', error);
    }
    registerIpc();
    buildMenu();
    createWindow();
    syncInterval = setInterval(() => {
      runSync('interval').catch(() => {});
    }, 20000);

    app.on('activate', () => {
      if (!mainWindow) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (syncInterval) clearInterval(syncInterval);
    if (syncTimer) clearTimeout(syncTimer);
    if (!IS_MAC) app.quit();
  });

  app.on('before-quit', () => {
    if (syncInterval) clearInterval(syncInterval);
    if (syncTimer) clearTimeout(syncTimer);
  });
}
