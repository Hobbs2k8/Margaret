// Margaret's main process: the invisible full-screen window, the menu bar icon,
// the "wait until her birthday" logic, saved progress and the cursor helper.

const { app, BrowserWindow, Tray, Menu, ipcMain, screen, nativeImage, powerMonitor, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const yaml = require('js-yaml');

const FAST = !!process.env.MARGARET_FAST;           // npm run test-story
const PRETEND_DATE = process.env.MARGARET_PRETEND_DATE; // e.g. 2027-06-15, to test appear_on

if (FAST) {   // tests keep their own saved progress
  const name = 'Margaret-test' + (process.env.MARGARET_TEST_ID || '');
  app.setPath('userData', path.join(app.getPath('appData'), name));
}

// Only one Margaret at a time.
if (!app.requestSingleInstanceLock()) { app.quit(); }

const storyDir = app.isPackaged
  ? path.join(process.resourcesPath, 'story')
  : path.join(__dirname, '..', 'story');

let config = null;
let win = null;
let tray = null;
let waitTimer = null;

// ---------- saved state ----------
const stateFile = () => path.join(app.getPath('userData'), 'progress.json');
function readState() {
  try {
    return JSON.parse(fs.readFileSync(stateFile(), 'utf8'));
  } catch { return {}; }
}
function writeState(s) {
  fs.mkdirSync(path.dirname(stateFile()), { recursive: true });
  fs.writeFileSync(stateFile(), JSON.stringify(s, null, 2));
}
let stealPref = null;   // cached: read 8 times a second
function patchState(patch) {
  const s = { ...readState(), ...patch };
  writeState(s);
  stealPref = s.stealCursor !== false;
}

// ---------- config ----------
function loadConfig() {
  const file = path.join(storyDir, 'story.yaml');
  const raw = yaml.load(fs.readFileSync(file, 'utf8'));
  if (!raw || !Array.isArray(raw.scenes)) throw new Error('story.yaml needs a "scenes:" list');
  return raw;
}

function toDateString(v) {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v || '').trim();
}

function appearTime() {
  const d = toDateString(config.appear_on);
  const t = String(config.appear_at_time || '00:00').trim();
  const [y, m, day] = d.split('-').map(Number);
  const [hh, mm] = t.split(':').map(Number);
  if (!y || !m || !day) return new Date(0);
  return new Date(y, m - 1, day, hh || 0, mm || 0, 0);
}

function now() {
  if (PRETEND_DATE) return new Date(PRETEND_DATE + 'T12:00:00');
  return new Date();
}

function shouldBeVisible() {
  if (FAST) return true;
  return now() >= appearTime();
}

// ---------- tray icon (a little paw print, drawn in code) ----------
function pawImage() {
  const S = 36, SS = 4; // 36px at 2x, 4x supersampling
  const buf = Buffer.alloc(S * S * 4);
  const shapes = [
    [18, 24.5, 8.2, 6.8],
    [8.2, 14, 3.6, 4.4], [14.3, 8.4, 3.6, 4.4], [21.7, 8.4, 3.6, 4.4], [27.8, 14, 3.6, 4.4],
  ];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let hits = 0;
    for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
      const px = x + (sx + 0.5) / SS, py = y + (sy + 0.5) / SS;
      if (shapes.some(([cx, cy, rx, ry]) => ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 <= 1)) hits++;
    }
    const a = Math.round(255 * hits / (SS * SS));
    buf[(y * S + x) * 4 + 3] = a;
  }
  const img = nativeImage.createFromBitmap(buf, { width: S, height: S, scaleFactor: 2 });
  img.setTemplateImage(true);
  return img;
}

// ---------- cursor helper (lets Margaret "steal" the mouse pointer) ----------
let warper = null;
function getWarper() {
  if (warper && !warper.killed && warper.exitCode === null) return warper;
  const script = `ObjC.import('Foundation'); ObjC.import('CoreGraphics');
function run() {
  const fh = $.NSFileHandle.fileHandleWithStandardInput;
  while (true) {
    const data = fh.availableData;
    if (data.length == 0) break;
    const s = $.NSString.alloc.initWithDataEncoding(data, $.NSUTF8StringEncoding).js;
    const lines = s.trim().split('\\n');
    const p = lines[lines.length - 1].split(' ');
    if (p.length == 2) {
      $.CGWarpMouseCursorPosition({ x: +p[0], y: +p[1] });
      $.CGAssociateMouseAndMouseCursorPosition(true);
    }
  }
}`;
  const file = path.join(os.tmpdir(), 'margaret-paws.js');
  fs.writeFileSync(file, script);
  warper = spawn('/usr/bin/osascript', ['-l', 'JavaScript', file], { stdio: ['pipe', 'ignore', 'ignore'] });
  warper.on('error', () => { warper = null; });
  return warper;
}

// ---------- window ----------
function createWindow() {
  const display = screen.getPrimaryDisplay();
  const wa = display.workArea;
  win = new BrowserWindow({
    x: wa.x, y: wa.y, width: wa.width, height: wa.height,
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    focusable: false,
    acceptFirstMouse: true,
    roundedCorners: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });
  win.setAlwaysOnTop(true, 'floating');
  // on every desktop, but never on top of full-screen apps (movies, slides, games)
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false, skipTransformProcessType: true });
  win.setIgnoreMouseEvents(true, { forward: true });
  win.loadFile(path.join(__dirname, 'index.html'));
  win.once('ready-to-show', () => win.showInactive());

  if (FAST) {
    win.webContents.on('console-message', (e) => {
      if (e.level === 'error' || e.level === 'warning') console.log('[page]', e.message);
    });
  }
  // Developer aid: save snapshots of the window every few seconds.
  if (process.env.MARGARET_SHOTS) {
    let n = 0;
    setInterval(async () => {
      if (!win || win.isDestroyed()) return;
      let img;
      if (process.env.MARGARET_SHOT_CLOSE) {
        const p = await win.webContents.executeJavaScript('window.__m ? [window.__m.x, window.__m.y] : null');
        if (!p) return;
        const x = Math.max(0, Math.round(p[0] - 170)), y = Math.max(0, Math.round(p[1] - 200));
        img = await win.webContents.capturePage({ x, y, width: 340, height: 220 });
      } else {
        img = (await win.webContents.capturePage()).resize({ width: 1200 });
      }
      fs.writeFileSync(path.join(process.env.MARGARET_SHOTS, `shot-${String(n++).padStart(3, '0')}.png`), img.toPNG());
    }, Number(process.env.MARGARET_SHOT_EVERY || 3000));
  }

  const fit = () => {
    if (!win || win.isDestroyed()) return;
    win.setBounds(screen.getPrimaryDisplay().workArea);
  };
  screen.on('display-metrics-changed', fit);
  screen.on('display-added', fit);
  screen.on('display-removed', fit);
}

function menuTemplate() {
  const prefs = readState();
  const visit = prefs.visitAtLogin !== false;
  const inStory = (prefs.nextScene || 0) < (config.scenes || []).length;
  const items = [
    { label: `${config.character?.name || 'Margaret'} 🐾`, enabled: false },
    { type: 'separator' },
    ...(inStory ? [{ label: 'Skip the story', click: () => win?.webContents.send('skip-story') }] : []),
    {
      label: 'Replay the story',
      click: () => {
        patchState({ nextScene: 0, nextAt: 0, items: [], replayedAt: Date.now() });
        win?.webContents.send('replay');
        buildMenu();
      },
    },
    {
      label: 'Visit when I log in',
      type: 'checkbox',
      checked: visit,
      click: (item) => {
        patchState({ visitAtLogin: item.checked });
        setLoginItem(item.checked);
      },
    },
  ];
  // duck and rock on demand (greyed out until the story is over or skipped)
  const antics = config.antics || {};
  const fun = [];
  const antic = (name) => () => win?.webContents.send('antic', name);
  if (antics.duck !== false) fun.push({ label: 'Send in the duck', enabled: !inStory, click: antic('duck') });
  if (antics.rock !== false) fun.push({ label: 'Give her a rock', enabled: !inStory, click: antic('rock') });
  if (fun.length) items.splice(2, 0, ...fun, { type: 'separator' });
  if (config.mischief?.steal_cursor !== false) {
    items.push({
      label: 'Let her steal the cursor',
      type: 'checkbox',
      checked: prefs.stealCursor !== false,
      click: (item) => patchState({ stealCursor: item.checked }),
    });
  }
  if (FAST || !app.isPackaged) {
    items.push({ type: 'separator' });
    items.push({ label: 'Test: play next scene now', click: () => win?.webContents.send('skip') });
    items.push({ label: 'Test: reload story.yaml', click: () => {
      config = loadConfig(); win?.reload();
    } });
  }
  items.push({ type: 'separator' });
  items.push({ label: 'Quit', role: 'quit' });
  return items;
}
function buildMenu() {
  if (tray) tray.setContextMenu(Menu.buildFromTemplate(menuTemplate()));
}

// "Visit when I log in": a LaunchAgent in ~/Library/LaunchAgents that opens the app at
// login. (Electron's own login-item API needs a properly signed app; this doesn't.)
const AGENT_LABEL = 'com.arnav.margaret';
const agentPath = () => path.join(os.homedir(), 'Library', 'LaunchAgents', `${AGENT_LABEL}.plist`);
function appBundlePath() {
  // .../Margaret.app/Contents/MacOS/Margaret → .../Margaret.app
  return path.resolve(path.dirname(process.execPath), '..', '..');
}
function setLoginItem(on) {
  if (!app.isPackaged) return; // don't register the dev copy of Electron as a login item
  try {
    if (on) {
      const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>${AGENT_LABEL}</string>
  <key>ProgramArguments</key>
  <array><string>/usr/bin/open</string><string>-g</string><string>${esc(appBundlePath())}</string></array>
  <key>RunAtLoad</key><true/>
</dict>
</plist>
`;
      fs.mkdirSync(path.dirname(agentPath()), { recursive: true });
      fs.writeFileSync(agentPath(), plist);
    } else if (fs.existsSync(agentPath())) {
      fs.unlinkSync(agentPath());
    }
  } catch (e) { console.error('[margaret] login item:', e); }
}

function appear() {
  if (win) return;
  if (waitTimer) {
    clearInterval(waitTimer); waitTimer = null;
  }
  tray = new Tray(pawImage());
  tray.setToolTip(config.character?.name || 'Margaret');
  buildMenu();
  createWindow();
}

function checkTime() {
  if (shouldBeVisible()) appear();
}

// ---------- IPC ----------
// These two answer right away, because the page needs them before it can set anything up.
ipcMain.on('get-config', (e) => {
  e.returnValue = {
    config,
    storyUrl: pathToFileURL(storyDir + path.sep).href,
    fast: FAST,
    demo: FAST && !!process.env.MARGARET_DEMO,
    bounds: screen.getPrimaryDisplay().workArea,
  };
});
ipcMain.on('get-state', (e) => { e.returnValue = readState(); });
ipcMain.on('set-state', (_e, patch) => {
  patchState(patch);
  if ('nextScene' in patch) buildMenu();   // "Skip the story" goes away once it's over
});
// right-clicking Margaret opens the same menu as the paw
ipcMain.on('show-menu', () => {
  if (win && !win.isDestroyed()) Menu.buildFromTemplate(menuTemplate()).popup({ window: win });
});
ipcMain.on('set-ignore', (_e, ignore) => {
  if (!win || win.isDestroyed()) return;
  if (ignore) win.setIgnoreMouseEvents(true, { forward: true });
  else win.setIgnoreMouseEvents(false);
});
ipcMain.handle('get-cursor', () => {
  const p = screen.getCursorScreenPoint();
  const wa = screen.getPrimaryDisplay().workArea;
  return {
    x: p.x - wa.x, y: p.y - wa.y,
    idle: powerMonitor.getSystemIdleTime(),          // seconds since anyone touched the mouse or keyboard
    steal: stealPref ?? (stealPref = readState().stealCursor !== false),
  };
});
ipcMain.on('warp-cursor', (_e, { x, y }) => {
  const wa = screen.getPrimaryDisplay().workArea;
  try { getWarper().stdin.write(`${Math.round(x + wa.x)} ${Math.round(y + wa.y)}\n`); } catch {}
});
ipcMain.on('log', (_e, msg) => console.log('[margaret]', msg));

// ---------- startup ----------
app.whenReady().then(() => {
  if (process.platform === 'darwin' && app.dock) app.dock.hide();

  try {
    config = loadConfig();
  } catch (e) {
    dialog.showErrorBox('Margaret could not read story.yaml', String(e.message || e));
    app.quit();
    return;
  }

  if (FAST) {
    // Fresh story every time you run the fast test.
    const from = Math.max(1, Number(process.env.MARGARET_FROM_SCENE) || 1);
    writeState({ visitAtLogin: false, nextScene: from - 1 });
  }

  // Keep the login item up to date every launch (also fixes the path if the app moved).
  if (!FAST && readState().visitAtLogin !== false) setLoginItem(true);

  if (shouldBeVisible()) {
    appear();
  } else {
    console.log(`[margaret] Hiding until ${appearTime().toString()}`);
    waitTimer = setInterval(checkTime, 30 * 1000);
    powerMonitor.on('resume', checkTime);
    powerMonitor.on('unlock-screen', checkTime);
  }
});

app.on('window-all-closed', (e) => e.preventDefault());
app.on('before-quit', () => {
  try { warper?.kill(); } catch {}
});
