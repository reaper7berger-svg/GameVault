// GameVault - main process: window, file dialogs, saving data, launching games.
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');

const dbFile = () => path.join(app.getPath('userData'), 'gamevault.json');
const imgDir = () => path.join(app.getPath('userData'), 'images');
const mediaDir = () => path.join(app.getPath('userData'), 'media');
let win;

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 800, minWidth: 900, minHeight: 600,
    backgroundColor: '#0b0d12', show: false,
    icon: path.join(__dirname, 'build', 'icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#0b0d12', symbolColor: '#cfd6e4', height: 40 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      autoplayPolicy: 'no-user-gesture-required' // lets background music start by itself
    }
  });
  win.setMenuBarVisibility(false);
  win.loadFile('index.html');
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

// Copies image data into the app's own folder so covers survive if the original file moves.
function storeImage(buffer, ext) {
  fs.mkdirSync(imgDir(), { recursive: true });
  const file = path.join(imgDir(), crypto.randomUUID() + ext);
  fs.writeFileSync(file, buffer);
  return pathToFileURL(file).href;
}

// ---- Saved data (games + settings) ----
ipcMain.handle('db:load', () => {
  try { return JSON.parse(fs.readFileSync(dbFile(), 'utf8')); } catch { return null; }
});
ipcMain.handle('db:save', (_e, data) => {
  fs.mkdirSync(path.dirname(dbFile()), { recursive: true });
  const tmp = dbFile() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, dbFile()); // atomic write: never leaves a half-written file
  return true;
});
ipcMain.handle('app:dataPath', () => dbFile());

// ---- File pickers ----
ipcMain.handle('dialog:exe', async (_e, multi) => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Select game executable',
    properties: multi ? ['openFile', 'multiSelections'] : ['openFile'],
    filters: [{ name: 'Executable', extensions: ['exe'] }]
  });
  if (r.canceled) return [];
  return Promise.all(r.filePaths.map(async (p) => {
    let icon = '';
    try { // use the game's own icon as a default cover
      const img = await app.getFileIcon(p, { size: 'large' });
      if (!img.isEmpty()) icon = storeImage(img.toPNG(), '.png');
    } catch {}
    return { exe: p, title: path.basename(p, path.extname(p)), icon };
  }));
});

ipcMain.handle('dialog:image', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Choose an image', properties: ['openFile'],
    filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }]
  });
  if (r.canceled) return '';
  const p = r.filePaths[0];
  return storeImage(fs.readFileSync(p), path.extname(p).toLowerCase());
});

// Sounds, music, videos and GIFs: copied into the app's own folder so they keep working if the originals move.
const MEDIA_FILTERS = {
  audio: [{ name: 'Audio', extensions: ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac', 'opus'] }],
  visual: [{ name: 'Images, GIFs and videos', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'mp4', 'webm', 'm4v', 'mov', 'ogv'] }]
};
ipcMain.handle('dialog:media', async (_e, kind, multi) => {
  if (!MEDIA_FILTERS[kind]) return [];
  const r = await dialog.showOpenDialog(win, {
    title: kind === 'audio' ? 'Choose audio' : 'Choose an image, GIF or video',
    properties: multi ? ['openFile', 'multiSelections'] : ['openFile'], filters: MEDIA_FILTERS[kind]
  });
  if (r.canceled) return [];
  fs.mkdirSync(mediaDir(), { recursive: true });
  return Promise.all(r.filePaths.map(async (p) => {
    const ext = path.extname(p).toLowerCase(), dest = path.join(mediaDir(), crypto.randomUUID() + ext);
    await fs.promises.copyFile(p, dest);
    return { url: pathToFileURL(dest).href, name: path.basename(p, ext) };
  }));
});

// ---- Launching ----
ipcMain.handle('game:launch', (_e, exe, minimize) => new Promise((resolve) => {
  if (typeof exe !== 'string' || !exe.toLowerCase().endsWith('.exe') || !fs.existsSync(exe)) {
    return resolve({ ok: false, error: 'Game file not found. It may have been moved or uninstalled. Use Edit to point to the new location.' });
  }
  const done = () => { if (minimize) win.minimize(); resolve({ ok: true }); };
  try {
    const child = spawn(exe, [], { cwd: path.dirname(exe), detached: true, stdio: 'ignore' });
    child.once('spawn', () => { child.unref(); done(); });
    child.once('error', async () => {
      // Some games need administrator rights; ShellExecute shows the Windows prompt for them.
      const err = await shell.openPath(exe);
      err ? resolve({ ok: false, error: `Could not start the game: ${err}` }) : done();
    });
  } catch (e) { resolve({ ok: false, error: e.message }); }
}));

ipcMain.handle('game:reveal', (_e, exe) => { if (typeof exe === 'string') shell.showItemInFolder(exe); });

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
