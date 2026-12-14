'use strict';
/**
 * Statement Studio for Windows: main process.
 *
 * Opens the Statement Studio page (one self-contained HTML file) in a desktop window.
 * - Offline: the page and everything it uses (PDF reader, OCR models, spreadsheet writer) are inside
 *   the .exe. The window's own requests to the internet are blocked, so nothing the page does leaves
 *   this computer. Links to websites open in the normal browser.
 * - Updates: when online, the app checks GitHub for a newer page (see updater.js), downloads it in
 *   the background and offers to switch to it. Offline, it quietly keeps the page it has.
 * - Data: the page keeps its settings in localStorage, stored under a fixed app-data folder
 *   (%APPDATA%\Statement Studio), so it survives restarts and updates.
 */

const { app, BrowserWindow, Menu, shell, dialog, session } = require('electron');
const path = require('path');
const { PageStore, fetchManifest, cmpVersion } = require('./updater');

app.setName('Statement Studio');
app.setPath('userData', path.join(app.getPath('appData'), 'Statement Studio'));
// No background calls from Chromium itself (component updates, spell-check dictionaries).
app.commandLine.appendSwitch('disable-component-update');
if (process.platform === 'win32') app.setAppUserModelId('com.dixitprajapati.statementstudio');

const DOWNLOAD_PAGE = 'https://dixi7t.github.io/download/#pdf';
const PARTITION = 'persist:studio';
const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

const store = new PageStore(path.join(__dirname, 'page'), path.join(app.getPath('userData'), 'updates'));
let win = null;
let page = null;
let checking = false;
let offeredApp = null;

const isWeb = u => /^(https?|mailto):/i.test(u);
const openOutside = u => { if (isWeb(u)) shell.openExternal(u).catch(() => {}); };

function lockDownSession(ses) {
  // The page needs no network. Block http(s)/ws(s) from the window; file:, blob: and data: still work.
  ses.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, cb) => cb({ cancel: true }));
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(['clipboard-sanitized-write', 'fullscreen', 'fileSystem'].includes(perm)));
}

function load(p) {
  page = p;
  win.setTitle('Statement Studio');
  return win.loadFile(p.file);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 900,
    minHeight: 600,
    show: false,
    backgroundColor: '#f4f4f5',
    icon: path.join(__dirname, 'build', process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    autoHideMenuBar: true,
    webPreferences: {
      partition: PARTITION,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: !app.isPackaged || process.argv.includes('--devtools')
    }
  });
  // Show the window at once (the 45 MB page then paints into it) instead of waiting for it to finish loading.
  win.maximize();
  win.show();
  win.on('page-title-updated', e => e.preventDefault());

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('blob:') || url === 'about:blank') return { action: 'allow' };
    openOutside(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (url.startsWith('file:') || url.startsWith('blob:')) return;
    e.preventDefault();
    openOutside(url);
  });

  load(store.current());

  // Build check (CI): STUDIO_SMOKE_OUT=<file> writes what loaded, then quits.
  if (process.env.STUDIO_SMOKE_OUT) {
    win.webContents.once('did-finish-load', () => setTimeout(async () => {
      const title = await win.webContents.executeJavaScript('document.title').catch(e => 'error: ' + e.message);
      require('fs').writeFileSync(process.env.STUDIO_SMOKE_OUT, JSON.stringify({ title, page: page.version, source: page.source, app: app.getVersion() }));
      app.quit();
    }, 3000));
  }
}

async function checkForUpdates(manual) {
  if (checking) return;
  checking = true;
  try {
    const m = await fetchManifest();
    if (m.app && m.exe && cmpVersion(m.app, app.getVersion()) > 0 && offeredApp !== m.app) {
      offeredApp = m.app;
      const r = await dialog.showMessageBox(win, {
        type: 'info',
        buttons: ['Download new app', 'Later'],
        defaultId: 0,
        cancelId: 1,
        title: 'Statement Studio',
        message: 'A new Statement Studio app for Windows is available.',
        detail: 'Download it and use it in place of this one. Your saved settings carry over.'
      });
      if (r.response === 0) openOutside(m.exe);
    }
    if (!store.isNewer(m)) {
      if (manual) dialog.showMessageBox(win, { type: 'info', title: 'Statement Studio', message: 'Statement Studio is up to date.', detail: 'Version ' + page.version });
      return;
    }
    const got = await store.download(m, AbortSignal.timeout(15 * 60 * 1000));
    const r = await dialog.showMessageBox(win, {
      type: 'info',
      buttons: ['Restart now', 'Later'],
      defaultId: 0,
      cancelId: 1,
      title: 'Statement Studio',
      message: 'Statement Studio ' + got.version + ' is ready.',
      detail: 'Restart now to use it, or it opens next time you start the app. Unsaved work on screen is cleared when it restarts.'
    });
    if (r.response === 0) await load(got);
  } catch (e) {
    // Offline or GitHub unreachable: keep working with the page we have.
    if (manual) dialog.showMessageBox(win, { type: 'warning', title: 'Statement Studio', message: 'Could not check for updates.', detail: 'Check the internet connection and try again. Statement Studio keeps working offline.\n\n' + (e && e.message || e) });
  } finally {
    checking = false;
  }
}

function buildMenu() {
  const about = () => dialog.showMessageBox(win, {
    type: 'info',
    title: 'About Statement Studio',
    message: 'Statement Studio ' + (page ? page.version : ''),
    detail: 'Windows app ' + app.getVersion() + ' · Electron ' + process.versions.electron + '\n' +
      'Page: ' + (page && page.source === 'downloaded' ? 'updated from GitHub' : 'included with the app') + '\n\n' +
      'Runs fully offline. Your statements never leave this computer.'
  });
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'File', submenu: [
      { label: 'Check for updates', click: () => checkForUpdates(true) },
      { label: 'Download page', click: () => openOutside(DOWNLOAD_PAGE) },
      { type: 'separator' },
      { role: 'quit' }
    ] },
    { role: 'editMenu' },
    { label: 'View', submenu: [
      { role: 'reload' },
      { type: 'separator' },
      { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' },
      { type: 'separator' },
      { role: 'togglefullscreen' }
    ] },
    { label: 'Help', submenu: [{ label: 'About Statement Studio', click: about }] }
  ]));
}

app.on('second-instance', () => {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.focus();
});

app.whenReady().then(() => {
  lockDownSession(session.fromPartition(PARTITION));
  // Spell-check would download dictionaries from Google; the app doesn't use it.
  for (const s of [session.defaultSession, session.fromPartition(PARTITION)]) s.setSpellCheckerEnabled(false);
  buildMenu();
  createWindow();
  setTimeout(() => checkForUpdates(false), 5000);
  setInterval(() => checkForUpdates(false), CHECK_EVERY_MS);
});

app.on('window-all-closed', () => app.quit());

module.exports = { checkForUpdates, store };
