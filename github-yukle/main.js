const { app, BrowserWindow, ipcMain, shell, dialog, safeStorage, nativeImage, Notification, globalShortcut, session } = require('electron');
const path = require('path');
const fs = require('fs');
const { execFile, spawn } = require('child_process');
const crypto = require('crypto');
const os = require('os');
const { Client, Authenticator } = require('minecraft-launcher-core');
const { Auth } = require('msmc');
const AdmZip = require('adm-zip');
const config = require('./config');

const ROOT = path.join(app.getPath('appData'), '.rtflauncher');
fs.mkdirSync(ROOT, { recursive: true });
const STORE = path.join(ROOT, 'launcher.json');
const UA = { 'User-Agent': 'RTFMC/RTFLauncher/' + app.getVersion() };

let win;
let running = null; // çalışan profilin id'si

// ================= kayıt =================
const DEFAULT_SETTINGS = {
  ram: 4, minRam: 1, javaMode: 'auto', javaPath: '', jvmArgs: '',
  width: 1280, height: 720, fullscreen: false, afterLaunch: 'hide',
  closeToTray: false, showSnapshots: false,
  theme: 'dark', accent: '#1bd96a', homeVideo: true, animations: true, splash: true, lang: 'tr',
  desktopNotify: true, sharedServers: false, autoBackup: true, perfMode: true, onboarded: false, javaPreset: 'balanced'
};
// hassas alanlar (hesap anahtarları, Microsoft yenileme belirteci) Windows'un güvenli deposuyla şifrelenir (K3)
const canEnc = () => { try { return safeStorage.isEncryptionAvailable(); } catch { return false; } };
const enc = (v) => (v && canEnc() && !String(v).startsWith('enc:')) ? 'enc:' + safeStorage.encryptString(String(v)).toString('base64') : v;
const dec = (v) => { if (typeof v === 'string' && v.startsWith('enc:')) { try { return safeStorage.decryptString(Buffer.from(v.slice(4), 'base64')); } catch { return null; } } return v; };
function encodeSecrets(s) {
  const o = { ...s, chatKey: {}, account: s.account ? { ...s.account } : null };
  for (const [k, v] of Object.entries(s.chatKey || {})) o.chatKey[k] = enc(v);
  if (o.account && o.account.refresh) o.account.refresh = enc(typeof o.account.refresh === 'string' ? o.account.refresh : JSON.stringify(o.account.refresh));
  return o;
}
function decodeSecrets(s) {
  for (const k of Object.keys(s.chatKey || {})) s.chatKey[k] = dec(s.chatKey[k]);
  if (s.account && typeof s.account.refresh === 'string' && s.account.refresh.startsWith('enc:')) { const d = dec(s.account.refresh); try { s.account.refresh = JSON.parse(d); } catch { s.account.refresh = d; } }
  return s;
}
function loadStore() {
  let s = {};
  try { s = JSON.parse(fs.readFileSync(STORE, 'utf8')); } catch {}
  const firstRun = !s.settings;
  s.settings = { ...DEFAULT_SETTINGS, ...(s.settings || {}) };
  if (!firstRun && s.settings.onboarded === false && (s.profiles || []).length) s.settings.onboarded = true; // eski kullanıcılar sihirbazı görmesin
  s.mods = s.mods || {}; s.chatKey = s.chatKey || {}; s.account = s.account || null;
  // eski sürüm-tabanlı kayıttan profillere geçiş
  if (!Array.isArray(s.profiles)) {
    s.profiles = [];
    const ids = new Set(Object.keys(s.mods));
    if (s.selected) ids.add(s.selected);
    ids.forEach(v => {
      const [loader, mc] = String(v).split(':');
      if (!mc) return;
      const id = loader + '-' + mc;
      s.profiles.push({ id, name: (loader === 'fabric' ? 'Fabric ' : 'Vanilla ') + mc, loader, mc, icon: null, color: loader === 'fabric' ? '#dbb37a' : '#5dbb3c', created: Date.now(), lastPlayed: 0, playTime: 0 });
      if (s.mods[v]) { s.mods[id] = s.mods[v]; delete s.mods[v]; }
    });
    if (s.selected && s.selected.includes(':')) s.selected = s.selected.replace(':', '-');
  }
  return s;
}
function saveStore() {
  fs.mkdirSync(ROOT, { recursive: true });
  let out = store; try { if (app.isReady()) out = encodeSecrets(store); } catch {}
  fs.writeFileSync(STORE, JSON.stringify(out, null, 2));
}
let store = loadStore();

const profile = (id) => store.profiles.find(p => p.id === id);
const instDir = (id) => path.join(ROOT, 'instances', String(id).replace(/[^A-Za-z0-9._-]/g, '_'));
const modsDir = (id) => path.join(instDir(id), 'mods');

// ================= pencere =================
function createWindow() {
  win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 1200, minHeight: 760,
    frame: false, backgroundColor: '#0f0f10', show: false,
    icon: path.join(__dirname, 'src/assets/icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  win.loadFile(path.join(__dirname, 'src/index.html'));
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { shell.openExternal(url); return { action: 'deny' }; });
}
// aynı anda tek launcher: ikinci kez açılırsa var olan pencere öne gelir
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });
  app.whenReady().then(() => { try { decodeSecrets(store); } catch {} startLocalServer(); createWindow(); setTimeout(() => { try { TOOLS.dataBackup(); } catch {} }, 5000); });
}

let localServer = null;
ipcMain.handle('local-reset', (_e, name) => { if (localServer && store.account && store.account.name.toLowerCase() === String(name).toLowerCase()) { localServer.resetKey(name); return true; } return false; });
// config'deki sohbet sunucusu bu bilgisayardaysa (localhost) launcher onu kendisi başlatır
async function startLocalServer() {
  const m = /^wss?:\/\/(localhost|127\.0\.0\.1):(\d+)/.exec(config.chatServer || '');
  if (!m) return;
  try {
    localServer = await require('./server/server.js').start({ port: Number(m[2]), host: '127.0.0.1', dbFile: path.join(ROOT, 'server-data.json') });
  } catch (e) {
    if (e.code !== 'EADDRINUSE') console.log('Yerel sunucu başlatılamadı:', e.message);
  }
}
app.on('window-all-closed', () => app.quit());
app.on('will-quit', () => { try { globalShortcut.unregisterAll(); } catch {} });

const send = (ch, data) => win && !win.isDestroyed() && win.webContents.send(ch, data);

ipcMain.on('win', (_e, a) => {
  if (a === 'min') win.minimize();
  else if (a === 'max') win.isMaximized() ? win.unmaximize() : win.maximize();
  else if (a === 'close') win.close();
});

function publicStore() {
  return {
    settings: { ...store.settings, pinHash: undefined, hasPin: !!store.settings.pinHash }, selected: store.selected, profiles: store.profiles,
    account: store.account ? { name: store.account.name, type: store.account.type, uuid: store.account.uuid || null } : null,
    version: app.getVersion(), root: ROOT
  };
}
ipcMain.handle('init', () => ({ config, store: publicStore(), worlds: listWorlds() }));

ipcMain.handle('open', (_e, what) => {
  if (what === 'root') { fs.mkdirSync(ROOT, { recursive: true }); return shell.openPath(ROOT); }
  if (/^https?:\/\//.test(what)) return shell.openExternal(what);
});
ipcMain.handle('open-path', (_e, p) => {
  const r = path.resolve(String(p));
  if (r.startsWith(ROOT + path.sep)) { fs.mkdirSync(r, { recursive: true }); return shell.openPath(r); }
});
ipcMain.handle('settings', (_e, s) => { store.settings = { ...store.settings, ...s }; saveStore(); return publicStore(); });
ipcMain.handle('select', (_e, id) => { store.selected = id; saveStore(); });

// ================= dünyalar =================
function listWorldsIn(dir, prof) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => {
      const p = path.join(dir, d.name);
      let time = fs.statSync(p).mtimeMs;
      try { time = fs.statSync(path.join(p, 'level.dat')).mtimeMs; } catch {}
      let icon = null;
      try { icon = 'data:image/png;base64,' + fs.readFileSync(path.join(p, 'icon.png')).toString('base64'); } catch {}
      return { name: d.name, path: p, time, icon, profile: prof };
    });
  } catch { return []; }
}
function listWorlds(profId) {
  if (profId) return listWorldsIn(path.join(instDir(profId), 'saves'), profId).sort((a, b) => b.time - a.time);
  const all = listWorldsIn(path.join(ROOT, 'saves'), null);
  store.profiles.forEach(p => all.push(...listWorldsIn(path.join(instDir(p.id), 'saves'), p.id)));
  return all.sort((a, b) => b.time - a.time).slice(0, 2);
}
ipcMain.handle('worlds', (_e, profId) => listWorlds(profId));

// ================= hesap =================
ipcMain.handle('login-ms', async () => {
  const auth = new Auth('select_account');
  const xbox = await auth.launch('electron');
  const mc = await xbox.getMinecraft();
  store.account = { type: 'ms', name: mc.profile.name, uuid: mc.profile.id, refresh: xbox.save() };
  saveStore();
  return publicStore();
});
ipcMain.handle('login-offline', (_e, name) => {
  name = String(name || '').trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) throw new Error('İsim 3-16 karakter olmalı (harf, rakam, _).');
  store.account = { type: 'offline', name };
  saveStore();
  return publicStore();
});
ipcMain.handle('logout', () => { store.account = null; saveStore(); return publicStore(); });

async function msAuth() {
  const acc = store.account;
  const xbox = await new Auth('select_account').refresh(acc.refresh);
  const mc = await xbox.getMinecraft();
  acc.refresh = xbox.save(); acc.name = mc.profile.name; acc.uuid = mc.profile.id; saveStore();
  return mc;
}
async function getAuth() {
  const acc = store.account;
  if (!acc) throw new Error('Önce giriş yapmalısın.');
  if (acc.type === 'offline') return Authenticator.getAuth(acc.name);
  return (await msAuth()).mclc();
}

// ================= skin / pelerin (Mojang API, sadece Microsoft hesabı) =================
const MCS = 'https://api.minecraftservices.com/minecraft/profile';
async function mcToken() {
  if (!store.account || store.account.type !== 'ms') throw new Error('Skin ve pelerin için Microsoft hesabıyla giriş yapmalısın.');
  return (await msAuth()).mclc().access_token;
}
async function mcProfile(token) {
  const r = await fetch(MCS, { headers: { Authorization: 'Bearer ' + token } });
  if (!r.ok) throw new Error('Minecraft profili alınamadı (' + r.status + ')');
  return r.json();
}
ipcMain.handle('mc-profile', async () => mcProfile(await mcToken()));
// önizleme için oyuncunun gerçek skini (data URL). Çevrimdışı hesapta Minecraft'ın varsayılan Steve'i.
async function fetchPng(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(String(r.status));
  return 'data:image/png;base64,' + Buffer.from(await r.arrayBuffer()).toString('base64');
}
let steveCache = null;
const SKIN_CACHE = () => path.join(ROOT, 'skin-cache.json');
function skinCache(key, val) {
  let c = {}; try { c = JSON.parse(fs.readFileSync(SKIN_CACHE(), 'utf8')); } catch {}
  if (val === undefined) return c[key] || null;
  c[key] = val; try { fs.writeFileSync(SKIN_CACHE(), JSON.stringify(c)); } catch {}
  return val;
}
async function steve() {
  if (steveCache) return steveCache;
  const cached = skinCache('_steve'); if (cached) return (steveCache = cached);
  // Mojang'ın resmî varsayılan Steve dokuları (sırayla dene)
  const urls = [
    'https://textures.minecraft.net/texture/1a4af718455d4aab528e7a61f86fa25e6a369d1768dcb13f7df319a713eb810b',
    'https://textures.minecraft.net/texture/31f477eb1a7beee631c2ca64d06f8f68fa93a3386d04452ab27f43acdf1b60cb',
    'https://mc-heads.net/skin/MHF_Steve'
  ];
  for (const u of urls) {
    try { steveCache = skinCache('_steve', { src: await fetchPng(u), slim: false }); return steveCache; } catch {}
  }
  return { src: 'assets/default-skin.png', slim: false };
}
// launcher'dan yüklenen RTF skini (her hesap türü için; oyunda RTF modu olanlar görür)
async function rtfSkin(name) {
  const base = cosmeticsBase(); if (!base || !name) return null;
  try {
    const meta = await (await fetch(base + '/api/cosmetics/' + encodeURIComponent(name) + '?v=2')).json();
    if (!meta._ || !meta._.skin) return null;
    return { src: await fetchPng(base + '/api/skin/' + encodeURIComponent(name) + '.png?v=' + meta._.skin.v), slim: !!meta._.skin.slim, rtf: true };
  } catch { return null; }
}
ipcMain.handle('skin-fetch-name', async (_e, name) => {
  if (!/^[A-Za-z0-9_]{3,16}$/.test(String(name || ''))) throw new Error('Geçerli bir kullanıcı adı yaz.');
  try { return await fetchPng('https://mc-heads.net/skin/' + encodeURIComponent(name)); } catch { throw new Error('Bu oyuncunun skini bulunamadı.'); }
});
ipcMain.handle('skin-data', async () => {
  const acc = store.account;
  if (acc && acc.type !== 'ms') { const r = await rtfSkin(acc.name); if (r) return r; }
  if (!acc || acc.type !== 'ms' || !acc.uuid) return steve();
  try {
    const prof = await (await fetch('https://sessionserver.mojang.com/session/minecraft/profile/' + acc.uuid.replace(/-/g, ''))).json();
    const tex = JSON.parse(Buffer.from(prof.properties.find(p => p.name === 'textures').value, 'base64').toString());
    const skin = tex.textures.SKIN; if (!skin) return steve();
    return skinCache(acc.uuid, { src: await fetchPng(skin.url.replace(/^http:/, 'https:')), slim: !!(skin.metadata && skin.metadata.model === 'slim') });
  } catch { return skinCache(acc.uuid) || steve(); }
});
ipcMain.handle('skin-upload', async (_e, variant, data) => {
  let buf;
  if (typeof data === 'string' && /^data:image\/png;base64,/.test(data)) buf = Buffer.from(data.split(',')[1], 'base64');
  else {
    const res = await dialog.showOpenDialog(win, { title: 'Skin seç (64x64 PNG)', filters: [{ name: 'PNG', extensions: ['png'] }], properties: ['openFile'] });
    if (res.canceled || !res.filePaths[0]) return null;
    buf = fs.readFileSync(res.filePaths[0]);
  }
  const token = await mcToken();
  const form = new FormData();
  form.append('variant', variant === 'slim' ? 'slim' : 'classic');
  form.append('file', new Blob([buf], { type: 'image/png' }), 'skin.png');
  const r = await fetch(MCS + '/skins', { method: 'POST', headers: { Authorization: 'Bearer ' + token }, body: form });
  if (!r.ok) throw new Error('Skin yüklenemedi (' + r.status + '). Dosya 64x64 PNG olmalı.');
  return mcProfile(token);
});
ipcMain.handle('cape-set', async (_e, capeId) => {
  const token = await mcToken();
  const r = capeId
    ? await fetch(MCS + '/capes/active', { method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ capeId }) })
    : await fetch(MCS + '/capes/active', { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } });
  if (!r.ok) throw new Error('Pelerin değiştirilemedi (' + r.status + ')');
  return mcProfile(token);
});

// ================= sürümler =================
let manifest = null;
async function getManifest() {
  if (manifest) return manifest;
  manifest = await (await fetch('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json')).json();
  return manifest;
}
ipcMain.handle('versions', async () => {
  const m = await getManifest();
  const releases = m.versions.filter(v => v.type === 'release').map(v => v.id);
  const snapshots = m.versions.filter(v => v.type === 'snapshot').slice(0, 15).map(v => v.id);
  let fabric = [];
  try { fabric = (await (await fetch('https://meta.fabricmc.net/v2/versions/game')).json()).filter(g => g.stable).map(g => g.version); } catch {}
  return { releases, snapshots, fabric, latest: m.latest.release };
});

// ================= otomatik Java =================
const IS_WIN = process.platform === 'win32';
const javaDir = (major) => path.join(ROOT, 'runtime', 'java-' + major);
function javaBin(major) {
  const dir = javaDir(major);
  const p = path.join(dir, 'bin', IS_WIN ? 'javaw.exe' : 'java');
  return fs.existsSync(p) ? p : null;
}
async function requiredJava(mc) {
  try {
    const m = await getManifest();
    const v = m.versions.find(x => x.id === mc);
    const j = await (await fetch(v.url)).json();
    let major = (j.javaVersion && j.javaVersion.majorVersion) || 8;
    if (major === 16) major = 17;
    return major;
  } catch {
    const [, minor, patch] = String(mc).split('.').map(Number);
    if (minor <= 16) return 8;
    if (minor < 20 || (minor === 20 && (patch || 0) < 5)) return 17;
    return 21;
  }
}
const javaJobs = {};
async function installJava(major) {
  if (javaBin(major)) return javaBin(major);
  if (javaJobs[major]) return javaJobs[major];
  javaJobs[major] = (async () => {
    const os = IS_WIN ? 'windows' : process.platform === 'darwin' ? 'mac' : 'linux';
    const arch = process.arch === 'arm64' ? 'aarch64' : 'x64';
    const url = `https://api.adoptium.net/v3/binary/latest/${major}/ga/${os}/${arch}/jre/hotspot/normal/eclipse`;
    send('status', { text: 'Java ' + major + ' indiriliyor', busy: true });
    const r = await fetch(url, { headers: UA, redirect: 'follow' });
    if (!r.ok) throw new Error('Java ' + major + ' indirilemedi (' + r.status + ')');
    const total = Number(r.headers.get('content-length')) || 0;
    const chunks = []; let done = 0;
    const reader = r.body.getReader();
    for (;;) {
      const { done: end, value } = await reader.read();
      if (end) break;
      chunks.push(value); done += value.length;
      if (total) send('progress', { task: 'Java ' + major, done, total });
    }
    const buf = Buffer.concat(chunks);
    const tmp = path.join(ROOT, 'runtime', '_tmp-' + major);
    fs.rmSync(tmp, { recursive: true, force: true });
    fs.mkdirSync(tmp, { recursive: true });
    send('status', { text: 'Java ' + major + ' kuruluyor', busy: true });
    if (IS_WIN || buf[0] === 0x50) {
      new AdmZip(buf).extractAllTo(tmp, true);
    } else {
      const arc = path.join(tmp, 'java.tar.gz'); fs.writeFileSync(arc, buf);
      await new Promise((res, rej) => execFile('tar', ['-xzf', arc, '-C', tmp], (e) => e ? rej(e) : res()));
      fs.unlinkSync(arc);
    }
    const inner = fs.readdirSync(tmp).map(n => path.join(tmp, n)).find(p => fs.statSync(p).isDirectory());
    let home = inner;
    if (fs.existsSync(path.join(inner, 'Contents', 'Home'))) home = path.join(inner, 'Contents', 'Home');
    fs.rmSync(javaDir(major), { recursive: true, force: true });
    fs.renameSync(home, javaDir(major));
    fs.rmSync(tmp, { recursive: true, force: true });
    if (!IS_WIN) try { fs.chmodSync(path.join(javaDir(major), 'bin', 'java'), 0o755); } catch {}
    return javaBin(major);
  })().finally(() => { delete javaJobs[major]; });
  return javaJobs[major];
}
ipcMain.handle('java-list', () => [8, 17, 21].map(m => ({ major: m, installed: !!javaBin(m), path: javaBin(m) })));
ipcMain.handle('java-install', async (_e, major) => { await installJava(Number(major)); send('status', { text: 'Hazır', busy: false }); return true; });
ipcMain.handle('java-remove', (_e, major) => { fs.rmSync(javaDir(Number(major)), { recursive: true, force: true }); return true; });
ipcMain.handle('pick-java', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'java / javaw dosyasını seç', properties: ['openFile'], filters: IS_WIN ? [{ name: 'Java', extensions: ['exe'] }] : [] });
  return r.canceled ? null : r.filePaths[0];
});

// ================= profiller =================
function slug(s) { return String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24) || 'profil'; }
ipcMain.handle('profile-create', (_e, p) => {
  if (!p || !p.name || !p.mc || !['fabric', 'vanilla'].includes(p.loader)) throw new Error('Profil bilgileri eksik.');
  const id = slug(p.name) + '-' + Math.random().toString(36).slice(2, 6);
  const prof = { id, name: String(p.name).slice(0, 40), loader: p.loader, mc: p.mc, icon: null, color: p.color || '#5dbb3c', created: Date.now(), lastPlayed: 0, playTime: 0, ram: null };
  store.profiles.push(prof);
  store.selected = id;
  fs.mkdirSync(instDir(id), { recursive: true });
  saveStore();
  return publicStore();
});
ipcMain.handle('profile-update', (_e, id, patch) => {
  const p = profile(id); if (!p) throw new Error('Profil bulunamadı.');
  ['name', 'color', 'ram', 'mc', 'loader'].forEach(k => { if (patch[k] !== undefined) p[k] = patch[k]; });
  saveStore(); return publicStore();
});
ipcMain.handle('profile-icon', async (_e, id) => {
  const p = profile(id); if (!p) return publicStore();
  const r = await dialog.showOpenDialog(win, { title: 'Profil resmi seç', filters: [{ name: 'Resim', extensions: ['png', 'jpg', 'jpeg', 'webp'] }], properties: ['openFile'] });
  if (r.canceled) return publicStore();
  const ext = path.extname(r.filePaths[0]).slice(1).replace('jpg', 'jpeg');
  p.icon = 'data:image/' + ext + ';base64,' + fs.readFileSync(r.filePaths[0]).toString('base64');
  saveStore(); return publicStore();
});
ipcMain.handle('profile-delete', (_e, id) => {
  if (running === id) throw new Error('Bu profil şu an açık.');
  store.profiles = store.profiles.filter(p => p.id !== id);
  delete store.mods[id];
  fs.rmSync(instDir(id), { recursive: true, force: true });
  if (store.selected === id) store.selected = store.profiles[0] ? store.profiles[0].id : null;
  saveStore(); return publicStore();
});
ipcMain.handle('profile-dir', (_e, id, sub) => { const d = path.join(instDir(id), sub || ''); fs.mkdirSync(d, { recursive: true }); return d; });

// ================= başlat =================
async function prepareFabric(mc) {
  const loaders = await (await fetch(`https://meta.fabricmc.net/v2/versions/loader/${mc}`)).json();
  if (!loaders.length) throw new Error('Bu sürüm için Fabric bulunamadı.');
  const loader = (loaders.find(l => l.loader.stable) || loaders[0]).loader.version;
  const prof = await (await fetch(`https://meta.fabricmc.net/v2/versions/loader/${mc}/${loader}/profile/json`)).json();
  const dir = path.join(ROOT, 'versions', prof.id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, prof.id + '.json'), JSON.stringify(prof));
  return prof.id;
}

ipcMain.handle('device-info', () => ({
  id: crypto.createHash('sha256').update(os.hostname() + '|' + os.userInfo().username + '|' + os.cpus().length + '|' + os.totalmem()).digest('hex').slice(0, 32),
  name: os.hostname(), ram: Math.round(os.totalmem() / 1073741824), cpus: os.cpus().length, cpu: (os.cpus()[0] || {}).model || ''
}));
ipcMain.handle('launch', async (_e, profId, quick) => {
  if (running) throw new Error('Oyun zaten açık.');
  const p = profile(profId); if (!p) throw new Error('Önce bir profil seç.');
  running = p.id;
  const S = store.settings;
  try {
    send('status', { text: 'Giriş doğrulanıyor', busy: true });
    const authorization = await getAuth();

    let javaPath = null;
    if (S.javaMode === 'manual' && S.javaPath) javaPath = S.javaPath;
    else {
      const major = await requiredJava(p.mc);
      javaPath = javaBin(major) || await installJava(major);
    }

    const version = { number: p.mc, type: 'release' };
    if (p.loader === 'fabric') { send('status', { text: 'Fabric hazırlanıyor', busy: true }); version.custom = await prepareFabric(p.mc); await ensureCosmeticsMod(p); }

    const ram = Math.max(1, Number(p.ram || S.ram) || 4);
    const qp = quick && ['singleplayer', 'multiplayer'].includes(quick.type) && quick.identifier ? { type: quick.type, identifier: String(quick.identifier).slice(0, 200) } : null;
    const opts = {
      authorization, root: ROOT, version, javaPath, ...(qp ? { quickPlay: qp } : {}),
      memory: { max: ram + 'G', min: Math.min(ram, Number(S.minRam) || 1) + 'G' },
      window: S.fullscreen ? { fullscreen: true } : { width: Number(S.width) || 1280, height: Number(S.height) || 720 },
      overrides: { detached: false, gameDirectory: instDir(p.id) }
    };
    const extra = String(S.jvmArgs || '').trim();
    opts.customArgs = extra ? extra.split(/\s+/) : [];
    const cosBase = cosmeticsBase(); if (cosBase) opts.customArgs.push('-Drtf.server=' + cosBase);
    try { // oyun içi gardırop için hesap anahtarı
      const disk = decodeSecrets(JSON.parse(fs.readFileSync(STORE, 'utf8'))); const keys = { ...(disk.chatKey || {}), ...store.chatKey };
      const nm = authorization && authorization.name; const ck = nm && (keys[nm] || keys[Object.keys(keys).find(k => k.toLowerCase() === nm.toLowerCase())]);
      if (ck) opts.customArgs.push('-Drtf.key=' + ck);
    } catch {}
    fs.mkdirSync(instDir(p.id), { recursive: true });
    // ortak sunucu listesi (C10)
    const sharedDat = path.join(ROOT, 'shared', 'servers.dat'), instDat = path.join(instDir(p.id), 'servers.dat');
    if (S.sharedServers && fs.existsSync(sharedDat)) { try { fs.copyFileSync(sharedDat, instDat); } catch {} }
    // otomatik dünya yedeği (C8)
    if (S.autoBackup !== false) { try { const n = TOOLS.autoBackup(p.id); if (n) send('status', { text: n + ' dünya yedeklendi', busy: true }); } catch {} }
    // hile modu kontrolü (K12): RTFMC sunucularına hile moduyla girilemez
    if (p.loader === 'fabric') {
      let cheatList = [], featured = [];
      try { const base = cosmeticsBase(); if (base) { const pc = await (await fetch(base + '/api/public-config')).json(); cheatList = pc.cheatMods || []; featured = (pc.servers || []).map(x => String(x.address).toLowerCase()); } } catch {}
      const scan = TOOLS.scanMods(p.id, cheatList);
      if (scan.cheats.length) {
        const target = qp && qp.type === 'multiplayer' ? String(qp.identifier).toLowerCase() : null;
        if (target && featured.some(f => target.startsWith(f))) throw new Error('Hile modu bulundu: ' + scan.cheats.map(c => c.name).join(', ') + '. RTFMC sunucularına bu modlarla girilemez; profilden kaldır.');
        send('warn', { text: 'Uyarı: hile olarak bilinen mod yüklü (' + scan.cheats.map(c => c.name).join(', ') + '). RTFMC sunucularında yasaklanabilirsin.' });
      }
    }
    gameLog.profile = p.id; gameLog.lines = []; gameLog.live = true; gameLog.server = qp && qp.type === 'multiplayer' ? qp.identifier : null;

    const launcher = new Client();
    let started = false; const t0 = Date.now();
    launcher.on('progress', x => send('progress', { task: x.type, done: x.task, total: x.total }));
    launcher.on('download-status', d => { if (d.total) send('progress', { task: 'indiriliyor', done: d.current, total: d.total }); });
    launcher.on('debug', d => console.log('[mclc]', d));
    launcher.on('data', d => {
      const text = String(d);
      for (const line of text.split(/\r?\n/)) {
        if (!line.trim()) continue;
        gameLog.lines.push(line); if (gameLog.lines.length > 5000) gameLog.lines.splice(0, 1000);
        const m = /Connecting to ([^,\s]+), (\d+)/.exec(line);
        if (m) { gameLog.server = m[1] + (m[2] !== '25565' ? ':' + m[2] : ''); send('game-server', { server: gameLog.server }); }
        if (/Stopping singleplayer server|Disconnecting from server|left the game/.test(line) && gameLog.server) { gameLog.server = null; send('game-server', { server: null }); }
      }
      send('game-log', { n: gameLog.lines.length });
      if (!started) {
        started = true;
        p.lastPlayed = Date.now(); saveStore(); send('store', publicStore());
        send('status', { text: 'Oyun açık', busy: false, playing: true, profile: p.id });
        if (S.afterLaunch === 'hide') win.minimize();
        // yerel sunucu launcher'la birlikte çalıştığı için kapatmak yerine küçült (kozmetikler ve sohbet açık kalsın)
        if (S.afterLaunch === 'close') { if (localServer) win.minimize(); else setTimeout(() => app.quit(), 1500); }
      }
    });
    launcher.on('close', code => {
      running = null; gameLog.live = false;
      if (S.sharedServers && fs.existsSync(instDat)) { try { fs.mkdirSync(path.dirname(sharedDat), { recursive: true }); fs.copyFileSync(instDat, sharedDat); } catch {} }
      if (code && code !== 0 && started) { try { send('crash', { profile: p.id, code, analysis: TOOLS.crash(p.id) }); } catch {} }
      const minutes = started ? Math.floor((Date.now() - t0) / 60000) : 0;
      p.playTime = (p.playTime || 0) + minutes; saveStore(); send('store', publicStore());
      if ((S.afterLaunch === 'hide' || (S.afterLaunch === 'close' && localServer)) && win && !win.isDestroyed()) { win.restore(); win.focus(); }
      send('worlds', listWorlds());
      send('played', { profile: p.id, minutes });
      send('status', { text: code === 0 || code === null ? 'Hazır' : 'Oyun kapandı (kod ' + code + ')', busy: false, playing: false });
    });

    send('status', { text: 'Dosyalar indiriliyor', busy: true });
    const proc = await launcher.launch(opts);
    if (!proc) throw new Error('Oyun başlatılamadı. Ayarlar → Java bölümünü kontrol et.');
    return true;
  } catch (err) {
    running = null;
    send('status', { text: 'Hazır', busy: false });
    throw err;
  }
});

// ================= Oyun içi kozmetik modu =================
const COS_MODS = { '1.21.11': 'rtf-cosmetics-1.21.11.jar' };
const FABRIC_API = 'P7dR8mSH';
// resources/mods altındaki daha yeni bir kopya (mod derleyicisi oraya koyar) paketlenmiş olanı geçersiz kılar
function cosJar(name) {
  const c = [path.join(process.resourcesPath || '', 'mods', name), path.join(__dirname, 'mods', name)].filter(f => { try { return fs.statSync(f).isFile(); } catch { return false; } });
  return c.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)[0] || path.join(__dirname, 'mods', name);
}
global.rtfCosJar = cosJar;
function cosmeticsBase() {
  const m = /^(wss?):\/\/([^/]+)/.exec(config.chatServer || '');
  if (!m) return null;
  const host = m[2].replace(/^localhost(?=:|$)/, '127.0.0.1');
  return (m[1] === 'wss' ? 'https://' : 'http://') + host;
}
async function ensureCosmeticsMod(p) {
  try {
    const dir = modsDir(p.id); fs.mkdirSync(dir, { recursive: true });
    const dest = path.join(dir, 'rtf-cosmetics.jar');
    const jar = COS_MODS[p.mc] && cosJar(COS_MODS[p.mc]);
    if (!jar || store.settings.cosmeticsMod === false) { try { fs.unlinkSync(dest); } catch {} return; }
    const src = fs.readFileSync(jar);
    if (!fs.existsSync(dest) || !fs.readFileSync(dest).equals(src)) fs.writeFileSync(dest, src);
    // mod Fabric API ister
    const hasApi = Object.values(installedMods(p.id)).some(m => m.project === FABRIC_API && m.enabled) ||
      fs.readdirSync(dir).some(f => /^fabric-api.*\.jar$/i.test(f));
    if (!hasApi) { send('status', { text: 'Fabric API kuruluyor', busy: true }); await installProject(FABRIC_API, p.id, new Set(), true); saveStore(); }
  } catch (e) { console.log('kozmetik modu hazırlanamadı:', e.message); }
}

// ================= Modrinth: kur / kaldır / aç-kapa =================
async function mr(url) {
  const r = await fetch('https://api.modrinth.com/v2' + url, { headers: UA });
  if (!r.ok) throw new Error('Modrinth yanıt vermedi (' + r.status + ')');
  return r.json();
}
async function download(url, dest) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error('İndirme başarısız (' + r.status + ')');
  fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
}
// içerik türleri: mod / kaynak paketi / shader
const CTYPES = {
  mod: { dir: 'mods', loaders: ['fabric'], name: 'Mod' },
  resourcepack: { dir: 'resourcepacks', loaders: ['minecraft'], name: 'Kaynak paketi' },
  shader: { dir: 'shaderpacks', loaders: ['iris'], name: 'Shader' }
};
const IRIS = 'YL57xq9U';
const typeOf = (m) => (m && m.type) || 'mod';
async function installProject(projectId, profId, seen, isDep, type) {
  type = type || 'mod';
  if (seen.has(projectId)) return;
  seen.add(projectId);
  const p = profile(profId);
  const T = CTYPES[type];
  if (type !== 'resourcepack' && p.loader !== 'fabric') throw new Error(T.name + ' yüklemek için Fabric profili seç.');
  const list = store.mods[profId] = store.mods[profId] || {};
  if (isDep && Object.values(list).some(m => m.project === projectId)) return;
  const q = `loaders=${encodeURIComponent(JSON.stringify(T.loaders))}&game_versions=${encodeURIComponent(JSON.stringify([p.mc]))}`;
  let versions = await mr(`/project/${projectId}/version?${q}`);
  if (!versions.length && type === 'resourcepack') versions = await mr(`/project/${projectId}/version?loaders=${encodeURIComponent('["minecraft"]')}`);
  if (!versions.length && type === 'shader') versions = await mr(`/project/${projectId}/version?loaders=${encodeURIComponent('["iris"]')}`);
  if (!versions.length) throw new Error('Bu içerik ' + p.mc + ' için mevcut değil.');
  const v = versions.find(x => x.version_type === 'release') || versions[0];
  const file = v.files.find(f => f.primary) || v.files[0];
  const dir = path.join(instDir(profId), T.dir);
  fs.mkdirSync(dir, { recursive: true });
  const key = v.project_id;
  if (list[key]) { const od = path.join(instDir(profId), CTYPES[typeOf(list[key])].dir); try { fs.unlinkSync(path.join(od, list[key].file)); } catch {} try { fs.unlinkSync(path.join(od, list[key].file + '.disabled')); } catch {} }
  send('mod-progress', { projectId, text: file.filename });
  await download(file.url, path.join(dir, file.filename));
  let title = projectId, icon = null, slugName = projectId;
  try { const pr = await mr('/project/' + key); title = pr.title; icon = pr.icon_url; slugName = pr.slug; } catch {}
  list[key] = { project: key, slug: slugName, file: file.filename, version: v.version_number, title, icon, dep: !!isDep, enabled: true, type };
  saveStore();
  if (type === 'mod') {
    for (const d of v.dependencies || []) {
      if (d.dependency_type === 'required' && d.project_id) {
        try { await installProject(d.project_id, profId, seen, true, 'mod'); } catch (e) { console.log('bağımlılık atlandı', d.project_id, e.message); }
      }
    }
  }
  // shader için Iris (ve Sodium) gerekir
  if (type === 'shader') {
    const hasIris = Object.values(list).some(m => m.project === IRIS) || fs.readdirSync(modsDir(profId)).some(f => /^iris.*\.jar$/i.test(f));
    if (!hasIris) await installProject(IRIS, profId, seen, true, 'mod');
  }
}
function installedMods(profId) {
  const list = store.mods[profId] || {};
  for (const id of Object.keys(list)) {
    const m = list[id];
    m.project = m.project || id; m.type = typeOf(m);
    const dir = path.join(instDir(profId), CTYPES[m.type].dir);
    const on = fs.existsSync(path.join(dir, m.file)), off = fs.existsSync(path.join(dir, m.file + '.disabled'));
    if (!on && !off) delete list[id]; else m.enabled = on;
  }
  // elle eklenen ya da mod paketinden gelen dosyaları da göster
  const known = new Set(Object.values(list).map(m => m.type + '/' + m.file));
  for (const [type, T] of Object.entries(CTYPES)) {
    let files = []; try { files = fs.readdirSync(path.join(instDir(profId), T.dir)); } catch {}
    for (const f of files) {
      const base = f.replace(/\.disabled$/, '');
      if (base === 'rtf-cosmetics.jar' || known.has(type + '/' + base)) continue;
      if (type === 'mod' && !/\.jar$/i.test(base)) continue;
      if (type !== 'mod' && !/\.zip$/i.test(base) && !fs.statSync(path.join(instDir(profId), T.dir, f)).isDirectory()) continue;
      const k = 'local:' + type + ':' + base;
      list[k] = { project: k, slug: k, file: base, version: 'yerel', title: base.replace(/\.(jar|zip)$/i, ''), icon: null, dep: false, enabled: f === base, type, local: true };
      known.add(type + '/' + base);
    }
  }
  return list;
}
const findMod = (profId, projectOrSlug) => {
  const list = store.mods[profId] || {};
  return Object.keys(list).find(k => k === projectOrSlug || list[k].slug === projectOrSlug);
};
ipcMain.handle('mods-installed', (_e, profId) => installedMods(profId));
ipcMain.handle('mod-install', async (_e, projectId, profId, type) => {
  const p = profile(profId);
  if (!p) throw new Error('Profil seç.');
  await installProject(projectId, profId, new Set(), false, type || 'mod');
  saveStore();
  return installedMods(profId);
});
ipcMain.handle('mod-remove', (_e, projectId, profId) => {
  const list = store.mods[profId] || {}; const k = findMod(profId, projectId);
  if (k) {
    const dir = path.join(instDir(profId), CTYPES[typeOf(list[k])].dir);
    try { fs.unlinkSync(path.join(dir, list[k].file)); } catch {}
    try { fs.unlinkSync(path.join(dir, list[k].file + '.disabled')); } catch {}
    delete list[k]; saveStore();
  }
  return installedMods(profId);
});
ipcMain.handle('mod-toggle', (_e, projectId, profId) => {
  const list = store.mods[profId] || {}; const k = findMod(profId, projectId);
  if (k) {
    const m = list[k], dir = path.join(instDir(profId), CTYPES[typeOf(m)].dir);
    const on = path.join(dir, m.file), off = on + '.disabled';
    if (fs.existsSync(on)) fs.renameSync(on, off); else if (fs.existsSync(off)) fs.renameSync(off, on);
    saveStore();
  }
  return installedMods(profId);
});

// ================= Mod paketi (.mrpack) kurulumu =================
async function installPack(projectId, intoId) {
  const versions = await mr(`/project/${projectId}/version?loaders=${encodeURIComponent('["fabric"]')}`);
  const v = versions.find(x => x.version_type === 'release') || versions[0];
  if (!v) throw new Error('Bu mod paketinin Fabric sürümü yok.');
  const file = v.files.find(f => f.primary) || v.files[0];
  let title = projectId, icon = null;
  try { const pr = await mr('/project/' + projectId); title = pr.title; icon = pr.icon_url; } catch {}
  send('status', { text: title + ' indiriliyor', busy: true });
  const r = await fetch(file.url, { headers: UA });
  if (!r.ok) throw new Error('Mod paketi indirilemedi.');
  const zip = new AdmZip(Buffer.from(await r.arrayBuffer()));
  const idx = JSON.parse(zip.readAsText('modrinth.index.json'));
  const mc = idx.dependencies && idx.dependencies.minecraft;
  if (!mc) throw new Error('Mod paketi okunamadı.');
  if (!idx.dependencies['fabric-loader'] && Object.keys(idx.dependencies).some(k => /forge|quilt/.test(k))) throw new Error('Bu mod paketi Fabric değil.');
  const loader = idx.dependencies['fabric-loader'] ? 'fabric' : 'vanilla';
  const existing = intoId ? profile(intoId) : null;
  const id = existing ? existing.id : slug(title) + '-' + Math.random().toString(36).slice(2, 6);
  const prof = existing || { id, name: String(title).slice(0, 40), loader, mc, icon: null, color: '#5dbb3c', created: Date.now(), lastPlayed: 0, playTime: 0, ram: null };
  prof.pack = { project: projectId, version: v.version_number, versionId: v.id }; prof.mc = mc; prof.loader = loader;
  const dir = instDir(id); fs.mkdirSync(dir, { recursive: true });
  if (existing) { // güncelleme: eski paket modlarını temizle (elle eklenenler ve dünyalar kalır)
    const old = existing.packFiles || []; old.forEach(f => { try { fs.unlinkSync(path.resolve(dir, f)); } catch {} });
  }
  const files = (idx.files || []).filter(f => !f.env || f.env.client !== 'unsupported');
  let n = 0;
  const queue = files.slice();
  const worker = async () => {
    while (queue.length) {
      const f = queue.shift();
      const dest = path.resolve(dir, f.path);
      if (!dest.startsWith(path.resolve(dir) + path.sep)) continue; // güvenlik: klasör dışına yazma
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      try { await download(f.downloads[0], dest); } catch (e) { console.log('paket dosyası atlandı', f.path, e.message); }
      n++; send('status', { text: `${title}: ${n}/${files.length} dosya`, busy: true });
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  prof.packFiles = files.map(f => f.path);
  for (const e of zip.getEntries()) {
    const m = /^(client-overrides|overrides)\/(.+)$/.exec(e.entryName);
    if (!m || e.isDirectory) continue;
    const dest = path.resolve(dir, m[2]);
    if (!dest.startsWith(path.resolve(dir) + path.sep)) continue;
    if (existing && /^(options\.txt|servers\.dat|saves\/)/.test(m[2]) && fs.existsSync(dest)) continue; // oyuncunun ayarlarını ezme
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, e.getData());
  }
  if (!existing && icon) { try { const ir = await fetch(icon); const ct = ir.headers.get('content-type') || 'image/png'; prof.icon = 'data:' + ct + ';base64,' + Buffer.from(await ir.arrayBuffer()).toString('base64'); } catch {} }
  if (!existing) store.profiles.push(prof);
  store.selected = id; saveStore();
  send('status', { text: 'Hazır', busy: false });
  return publicStore();
}
ipcMain.handle('modpack-install', (_e, projectId) => installPack(projectId, null));
ipcMain.handle('pack-check', async () => {
  const out = [];
  for (const p of store.profiles.filter(x => x.pack)) {
    try { const vs = await mr(`/project/${p.pack.project}/version?loaders=${encodeURIComponent('["fabric"]')}`); const v = vs.find(x => x.version_type === 'release') || vs[0]; if (v && v.version_number !== p.pack.version) out.push({ profile: p.id, name: p.name, from: p.pack.version, to: v.version_number }); } catch {}
  }
  return out;
});
ipcMain.handle('pack-update', (_e, profId) => { const p = profile(profId); if (!p || !p.pack) throw new Error('Bu profil bir mod paketi değil.'); return installPack(p.pack.project, profId); });

// ================= araçlar =================
const gameLog = { profile: null, lines: [], live: false, server: null };
const TOOLS = require('./launcher-tools')({ ROOT, store, saveStore, instDir, profile, publicStore, installProject, installedMods, mr, send: (...a) => send(...a), shell, dialog, get win() { return win; }, nativeImage, slug, gameLog });
// sesli sohbet kısayolları sadece bir ses kanalındayken açık (oyundayken de çalışır)
ipcMain.handle('voice-hotkeys', (_e, on) => {
  try {
    globalShortcut.unregister('CommandOrControl+Shift+M'); globalShortcut.unregister('CommandOrControl+Shift+D');
    if (on) { globalShortcut.register('CommandOrControl+Shift+M', () => send('voice-hotkey', 'mute')); globalShortcut.register('CommandOrControl+Shift+D', () => send('voice-hotkey', 'deaf')); }
  } catch {}
  return !!on;
});
ipcMain.handle('tool', async (_e, name, ...args) => {
  if (name === 'factoryReset') return TOOLS.factoryReset(DEFAULT_SETTINGS);
  if (name === 'pinSet') { const pin = String(args[0] || ''); store.settings.pinHash = pin ? crypto.createHash('sha256').update('rtf|' + pin).digest('hex') : null; saveStore(); return publicStore(); }
  if (name === 'pinCheck') return !store.settings.pinHash || crypto.createHash('sha256').update('rtf|' + String(args[0] || '')).digest('hex') === store.settings.pinHash;
  if (name === 'msVerifyJoin') return msVerifyJoin(args[0]);
  if (name === 'notify') { try { new Notification({ title: 'RTFLauncher', body: String(args[0] || '').slice(0, 200) }).show(); } catch {} return true; }
  const fn = TOOLS[name]; if (!fn) throw new Error('Bilinmeyen araç: ' + name);
  return await fn(...args);
});
// Microsoft doğrulaması (K1): Mojang oturum sunucusuna "join" bildirimi, sonra RTF sunucusu hasJoined ile kontrol eder
async function msVerifyJoin(serverId) {
  if (!store.account || store.account.type !== 'ms') throw new Error('Doğrulama için Microsoft hesabıyla giriş yapmalısın.');
  const mc = await msAuth();
  const token = mc.mcToken || (mc.mclc && mc.mclc().access_token);
  const r = await fetch('https://sessionserver.mojang.com/session/minecraft/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ accessToken: token, selectedProfile: String(mc.profile.id).replace(/-/g, ''), serverId }) });
  if (r.status !== 204 && !r.ok) throw new Error('Mojang doğrulaması reddetti (' + r.status + ').');
  return true;
}

// ================= sohbet anahtarı (isim başına) =================
ipcMain.handle('chat-key', (_e, name, key) => {
  name = String(name).toLowerCase();
  try { const disk = decodeSecrets(JSON.parse(fs.readFileSync(STORE, 'utf8'))); store.chatKey = { ...(disk.chatKey || {}), ...store.chatKey }; } catch {}
  if (key) { store.chatKey[name] = key; saveStore(); }
  return store.chatKey[name] || null;
});

// ================= otomatik güncelleme =================
// Sunucu <updateUrl>/latest.json yayınlar: { version, file, sha256, size, notes, date }
function updateBase() {
  if (config.updateUrl) return config.updateUrl.replace(/\/$/, '');
  const m = /^(wss?):\/\/([^/]+)/.exec(config.chatServer || '');
  if (!m || /^(localhost|127\.)/.test(m[2])) return null; // yerel sunucuda güncelleme yayını yok
  return (m[1] === 'wss' ? 'https://' : 'http://') + m[2] + '/updates';
}
const newer = (a, b) => {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0); }
  return false;
};
let latest = null, updating = false;
function verifyUpdate(j) {
  let pub; try { pub = fs.readFileSync(path.join(__dirname, 'build', 'update-public.pem'), 'utf8'); } catch { return true; } // anahtar yoksa eski davranış
  if (!j.sig) return false;
  const payload = JSON.stringify({ version: j.version, file: j.file, sha256: j.sha256, size: j.size });
  try { return crypto.verify(null, Buffer.from(payload), pub, Buffer.from(j.sig, 'base64')); } catch { return false; }
}
async function checkUpdate() {
  if (process.windowsStore) return null; // Store sürümü güncellemeleri Microsoft Store'dan alır
  const base = updateBase();
  if (!base) return null;
  try {
    const r = await fetch(base + '/latest.json?t=' + Date.now(), { headers: UA });
    if (!r.ok) return null;
    const j = await r.json();
    // imza kontrolü (K10): latest.json RTFMC'nin özel anahtarıyla imzalanmış olmalı
    if (j && j.version && !verifyUpdate(j)) { console.log('güncelleme imzası geçersiz, yok sayıldı'); return null; }
    if (j && j.version && j.file && newer(j.version, app.getVersion())) {
      latest = { ...j, url: /^https?:/.test(j.file) ? j.file : base + '/' + encodeURIComponent(j.file) };
      send('update-available', { version: latest.version, current: app.getVersion(), notes: latest.notes || '', size: latest.size || 0 });
      return latest;
    }
  } catch (e) { console.log('güncelleme kontrolü başarısız:', e.message); }
  return null;
}
ipcMain.handle('update-check', () => checkUpdate().then(l => l ? { version: l.version, current: app.getVersion(), notes: l.notes || '' } : null));
ipcMain.handle('update-install', async () => {
  if (!latest) throw new Error('Yeni sürüm bulunamadı.');
  if (updating) return;
  if (running) throw new Error('Önce oyunu kapat.');
  updating = true;
  try {
    const r = await fetch(latest.url, { headers: UA });
    if (!r.ok) throw new Error('Güncelleme indirilemedi (' + r.status + ')');
    const total = Number(r.headers.get('content-length')) || latest.size || 0;
    const hash = crypto.createHash('sha256');
    const dest = path.join(os.tmpdir(), 'RTFLauncher-Setup-' + latest.version + '.exe');
    const out = fs.createWriteStream(dest);
    const reader = r.body.getReader(); let done = 0;
    for (;;) {
      const { done: end, value } = await reader.read();
      if (end) break;
      hash.update(value); out.write(Buffer.from(value)); done += value.length;
      if (total) send('update-progress', { done, total });
    }
    await new Promise((res, rej) => out.end(e => e ? rej(e) : res()));
    if (latest.sha256 && hash.digest('hex') !== latest.sha256.toLowerCase()) { fs.unlinkSync(dest); throw new Error('İndirilen dosya bozuk, tekrar dene.'); }
    if (process.platform !== 'win32') { shell.showItemInFolder(dest); return 'manual'; }
    // sessiz kurulum: kurulum bitince launcher kendini yeniden açar
    spawn(dest, ['/S'], { detached: true, stdio: 'ignore' }).unref();
    setTimeout(() => app.quit(), 300);
    return 'installing';
  } finally { updating = false; }
});
app.whenReady().then(() => {
  // sesli sohbet: mikrofon izni sadece launcher'ın kendi sayfasına verilir
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb, details) => cb(perm === 'media' ? /^file:/.test((details && details.requestingUrl) || wc.getURL()) : perm === 'notifications' || perm === 'clipboard-sanitized-write'));
  session.defaultSession.setPermissionCheckHandler((wc, perm, origin) => perm === 'media' ? /^file:/.test(origin || (wc && wc.getURL()) || '') : true);
  setTimeout(checkUpdate, 8000);
  setInterval(checkUpdate, 30 * 60 * 1000);
});
