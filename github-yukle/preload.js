const { contextBridge, ipcRenderer } = require('electron');

const clean = (e) => { throw new Error(String(e && e.message || e).replace(/^Error invoking remote method '[^']+': (Error: )?/, '')); };
const call = (ch, ...a) => ipcRenderer.invoke(ch, ...a).catch(clean);

contextBridge.exposeInMainWorld('api', {
  win: (a) => ipcRenderer.send('win', a),
  on: (ch, fn) => ipcRenderer.on(ch, (_e, d) => fn(d)),
  init: () => call('init'),
  versions: () => call('versions'),
  launch: (id, quick) => call('launch', id, quick),
  deviceInfo: () => call('device-info'),
  tool: (name, ...args) => call('tool', name, ...args),
  voiceHotkeys: (on) => call('voice-hotkeys', on),
  select: (id) => call('select', id),
  loginMs: () => call('login-ms'),
  loginOffline: (n) => call('login-offline', n),
  logout: () => call('logout'),
  settings: (s) => call('settings', s),
  open: (w) => call('open', w),
  openPath: (p) => call('open-path', p),
  worlds: (p) => call('worlds', p),
  // profiller
  profileCreate: (p) => call('profile-create', p),
  profileUpdate: (id, p) => call('profile-update', id, p),
  profileIcon: (id) => call('profile-icon', id),
  profileDelete: (id) => call('profile-delete', id),
  profileDir: (id, sub) => call('profile-dir', id, sub),
  // modlar
  modsInstalled: (p) => call('mods-installed', p),
  modInstall: (id, p, t) => call('mod-install', id, p, t),
  modpackInstall: (id) => call('modpack-install', id),
  packCheck: () => call('pack-check'),
  packUpdate: (id) => call('pack-update', id),
  modRemove: (id, p) => call('mod-remove', id, p),
  modToggle: (id, p) => call('mod-toggle', id, p),
  // java
  javaList: () => call('java-list'),
  javaInstall: (m) => call('java-install', m),
  javaRemove: (m) => call('java-remove', m),
  pickJava: () => call('pick-java'),
  // kozmetik
  mcProfile: () => call('mc-profile'),
  skinData: () => call('skin-data'),
  skinUpload: (v, data) => call('skin-upload', v, data),
  skinFetchName: (n) => call('skin-fetch-name', n),
  capeSet: (id) => call('cape-set', id),
  // sohbet
  chatKey: (n, k) => call('chat-key', n, k),
  localReset: (n) => call('local-reset', n),
  updateCheck: () => call('update-check'),
  updateInstall: () => call('update-install')
});
