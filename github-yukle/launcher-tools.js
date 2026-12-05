// RTFLauncher araçları (ana süreç): sunucu ping, RAM önerisi, çökme analizi, oyun kaydı, mod güncellemeleri,
// profil kopyalama/dışa aktarma/paylaşma, başka launcher'lardan aktarma, dünya yedekleri, ekran görüntüleri,
// dosya bütünlüğü, hile/zararlı mod taraması, onarım, fabrika ayarları, veri yedekleme.
const fs = require('fs');
const path = require('path');
const os = require('os');
const net = require('net');
const dns = require('dns').promises;
const crypto = require('crypto');
const AdmZip = require('adm-zip');

module.exports = function tools(h) {
  const { ROOT, store, saveStore, instDir, profile, publicStore, installProject, installedMods, mr, send, shell, dialog, win, nativeImage, slug, gameLog } = h;
  const T = {};

  // ---------- Minecraft sunucu ping (Server List Ping) ----------
  const varint = (n) => { const b = []; do { let t = n & 0x7f; n >>>= 7; if (n) t |= 0x80; b.push(t); } while (n); return Buffer.from(b); };
  const str = (s) => { const b = Buffer.from(s, 'utf8'); return Buffer.concat([varint(b.length), b]); };
  function readVar(buf, off) { let n = 0, s = 0, b; do { if (off >= buf.length) return null; b = buf[off++]; n |= (b & 0x7f) << s; s += 7; } while (b & 0x80); return [n, off]; }
  async function resolve(address) {
    let [host, port] = String(address).trim().split(':'); port = Number(port) || 25565;
    if (!String(address).includes(':')) { try { const r = await dns.resolveSrv('_minecraft._tcp.' + host); if (r[0]) { host = r[0].name; port = r[0].port; } } catch {} }
    return { host, port };
  }
  T.ping = async (address) => {
    const { host, port } = await resolve(address);
    return await new Promise((res) => {
      const t0 = Date.now(); let buf = Buffer.alloc(0); let done = false;
      const fin = (v) => { if (done) return; done = true; sock.destroy(); res(v); };
      const sock = net.connect({ host, port, timeout: 5000 }, () => {
        const hs = Buffer.concat([varint(0), varint(767), str(host), Buffer.from([port >> 8, port & 255]), varint(1)]);
        sock.write(Buffer.concat([varint(hs.length), hs, varint(1), varint(0)]));
      });
      sock.on('data', (d) => {
        buf = Buffer.concat([buf, d]);
        const a = readVar(buf, 0); if (!a) return; const [len, o1] = a; if (buf.length < o1 + len) return;
        const b = readVar(buf, o1); const c = readVar(buf, b[1]); const json = buf.slice(c[1], c[1] + c[0]).toString('utf8');
        try {
          const j = JSON.parse(json);
          const motd = typeof j.description === 'string' ? j.description : (j.description && (j.description.text || '') + (j.description.extra || []).map(x => x.text || '').join('')) || '';
          fin({ online: true, ms: Date.now() - t0, players: j.players ? j.players.online : 0, max: j.players ? j.players.max : 0, version: j.version ? j.version.name : '', motd: motd.replace(/§./g, ''), icon: j.favicon || null });
        } catch { fin({ online: false }); }
      });
      sock.on('timeout', () => fin({ online: false })); sock.on('error', () => fin({ online: false }));
    });
  };

  // ---------- RAM önerisi ----------
  T.ramSuggest = (profId) => {
    const total = Math.round(os.totalmem() / 1073741824);
    let mods = 0; try { mods = fs.readdirSync(path.join(instDir(profId || store.selected || ''), 'mods')).filter(f => f.endsWith('.jar')).length; } catch {}
    let want = mods > 150 ? 8 : mods > 80 ? 6 : mods > 30 ? 5 : mods > 0 ? 4 : 3;
    const max = Math.max(2, Math.floor(total * 0.6));
    const ram = Math.min(want, max);
    const tier = total >= 16 && os.cpus().length >= 8 ? 'strong' : total >= 8 ? 'mid' : 'weak';
    return { total, mods, ram, tier, cpus: os.cpus().length, cpu: (os.cpus()[0] || {}).model || '' };
  };

  // ---------- oyun kaydı / çökme analizi ----------
  const logPaths = (profId) => [path.join(instDir(profId), 'logs', 'latest.log'), path.join(ROOT, 'logs', 'latest.log')];
  T.log = (profId, from) => {
    if (gameLog && gameLog.profile === profId && gameLog.lines.length) return { lines: gameLog.lines.slice(from || 0), total: gameLog.lines.length, live: gameLog.live };
    for (const p of logPaths(profId)) { try { const l = fs.readFileSync(p, 'utf8').split(/\r?\n/); return { lines: l.slice(from || 0), total: l.length, live: false }; } catch {} }
    return { lines: [], total: 0, live: false };
  };
  const CRASH = [
    [/java\.lang\.OutOfMemoryError/i, 'Oyunun belleği (RAM) yetmedi.', 'Ayarlar → Bellek bölümünden RAM\'i artır.'],
    [/UnsupportedClassVersionError|has been compiled by a more recent version of the Java Runtime/i, 'Yanlış Java sürümü kullanılıyor.', 'Ayarlar → Java\'da "Otomatik" seçili olsun.'],
    [/Incompatible mods? found|Mod resolution encountered an incompatible mod set|Some of your mods are incompatible/i, 'Bazı modlar birbiriyle ya da bu Minecraft sürümüyle uyumsuz.', null],
    [/requires (?:any version|version [^ ]+) of (?:mod )?'?([\w-]+)'?/i, null, null],
    [/Mixin apply (?:for mod ([\w-]+) )?failed|MixinApplyError|InvalidInjectionException/i, 'Bir mod oyunun kodunu değiştirirken hata verdi.', null],
    [/Could not find required mod: ([\w-]+)|Mod '([\w-]+)' .* requires/i, null, null],
    [/Duplicate mods? found|Found duplicate mod/i, 'Aynı mod iki kez yüklü.', 'Mods klasöründe aynı moddan birini sil.'],
    [/GLFW error|No OpenGL context|Pixel format not accelerated/i, 'Ekran kartı sürücüsü sorunu.', 'Ekran kartı sürücünü güncelle.'],
    [/Exception in server tick loop|Encountered an unexpected exception/i, 'Dünya ya da bir mod oyun sırasında hata verdi.', null]
  ];
  T.crash = (profId) => {
    const dir = path.join(instDir(profId), 'crash-reports'); let report = null, file = null;
    try { const f = fs.readdirSync(dir).filter(x => x.endsWith('.txt')).map(x => ({ x, t: fs.statSync(path.join(dir, x)).mtimeMs })).sort((a, b) => b.t - a.t)[0]; if (f && Date.now() - f.t < 30 * 60000) { file = path.join(dir, f.x); report = fs.readFileSync(file, 'utf8'); } } catch {}
    const log = T.log(profId).lines.join('\n');
    const text = (report || '') + '\n' + log.slice(-200000);
    const found = []; const mods = new Set();
    for (const [re, what, fix] of CRASH) { const m = re.exec(text); if (m) { const mod = m[1] || m[2]; if (mod) mods.add(mod); if (what) found.push({ what, fix }); } }
    // hata yığınında geçen mod kimlikleri
    const known = new Set(); try { fs.readdirSync(path.join(instDir(profId), 'mods')).forEach(f => known.add(f.toLowerCase())); } catch {}
    const stackMods = [...text.matchAll(/(?:Mod|mod) ['"]?([a-z0-9_-]{3,40})['"]? \(/g)].map(m => m[1]);
    stackMods.forEach(m => mods.add(m));
    const suspects = [...mods].filter(m => !['minecraft', 'java', 'fabricloader', 'fabric', 'mixinextras'].includes(m)).slice(0, 6);
    let summary = found.length ? found[0].what : (report ? 'Oyun bir hata yüzünden kapandı.' : 'Kesin bir sebep bulunamadı.');
    const fixes = found.map(f => f.fix).filter(Boolean);
    if (suspects.length) fixes.push('Sorunlu olabilecek modlar: ' + suspects.join(', ') + '. Bunları profilde kapatıp tekrar dene.');
    if (!fixes.length) fixes.push('Son eklediğin modu kapatıp tekrar dene. Sorun sürerse oyun kaydını bir yetkiliye gönder.');
    return { summary, fixes, suspects, report: file, hasReport: !!report };
  };

  // ---------- mod güncellemeleri ----------
  T.updates = async (profId) => {
    const p = profile(profId); if (!p) return [];
    const list = installedMods(profId); const out = [];
    const ids = Object.values(list).filter(m => !m.local && m.type !== 'resourcepack' || (m.type === 'resourcepack' && !m.local));
    for (const m of ids) {
      if (m.local) continue;
      try {
        const loaders = m.type === 'resourcepack' ? ['minecraft'] : m.type === 'shader' ? ['iris'] : ['fabric'];
        const vs = await mr(`/project/${m.project}/version?loaders=${encodeURIComponent(JSON.stringify(loaders))}&game_versions=${encodeURIComponent(JSON.stringify([p.mc]))}`);
        const v = vs.find(x => x.version_type === 'release') || vs[0];
        if (v && v.version_number !== m.version) out.push({ project: m.project, title: m.title, icon: m.icon, from: m.version, to: v.version_number, type: m.type || 'mod' });
      } catch {}
    }
    return out;
  };
  T.update = async (profId, projectId, type) => { await installProject(projectId, profId, new Set(), false, type || 'mod'); saveStore(); return installedMods(profId); };

  // ---------- profil kopyala / dışa aktar / paylaş ----------
  function copyDir(src, dst, skip) {
    fs.mkdirSync(dst, { recursive: true });
    for (const e of fs.readdirSync(src, { withFileTypes: true })) {
      if (skip && skip(e.name)) continue;
      const s = path.join(src, e.name), d = path.join(dst, e.name);
      if (e.isDirectory()) copyDir(s, d); else if (e.isFile()) fs.copyFileSync(s, d);
    }
  }
  T.copy = (profId, name, withWorlds) => {
    const p = profile(profId); if (!p) throw new Error('Profil bulunamadı.');
    const id = slug(name || p.name + ' kopya') + '-' + Math.random().toString(36).slice(2, 6);
    const np = { ...p, id, name: String(name || p.name + ' (kopya)').slice(0, 40), created: Date.now(), lastPlayed: 0, playTime: 0, pack: null };
    try { copyDir(instDir(p.id), instDir(id), (n) => (!withWorlds && n === 'saves') || n === 'logs' || n === 'crash-reports' || n === '.fabric'); } catch {}
    store.mods[id] = JSON.parse(JSON.stringify(store.mods[p.id] || {}));
    store.profiles.push(np); saveStore(); return publicStore();
  };
  T.export = async (profId) => {
    const p = profile(profId); if (!p) throw new Error('Profil bulunamadı.');
    const r = await dialog.showSaveDialog(win, { title: 'Profili dışa aktar', defaultPath: path.join(os.homedir(), 'Desktop', slug(p.name) + '.mrpack'), filters: [{ name: 'Modrinth mod paketi', extensions: ['mrpack'] }] });
    if (r.canceled || !r.filePath) return null;
    const zip = new AdmZip();
    const deps = { minecraft: p.mc }; if (p.loader === 'fabric') deps['fabric-loader'] = '*';
    zip.addFile('modrinth.index.json', Buffer.from(JSON.stringify({ formatVersion: 1, game: 'minecraft', versionId: '1.0.0', name: p.name, summary: 'RTFLauncher ile dışa aktarıldı', files: [], dependencies: deps }, null, 2)));
    for (const sub of ['mods', 'resourcepacks', 'shaderpacks', 'config']) {
      const d = path.join(instDir(p.id), sub);
      if (fs.existsSync(d)) zip.addLocalFolder(d, 'overrides/' + sub, (n) => !/rtf-cosmetics\.jar$/.test(n));
    }
    const opt = path.join(instDir(p.id), 'options.txt'); if (fs.existsSync(opt)) zip.addLocalFile(opt, 'overrides');
    zip.writeZip(r.filePath); shell.showItemInFolder(r.filePath);
    return r.filePath;
  };
  T.shareData = (profId) => {
    const p = profile(profId); if (!p) throw new Error('Profil bulunamadı.');
    const mods = Object.values(installedMods(profId)).filter(m => !m.local && !m.dep).map(m => ({ project: m.project, type: m.type || 'mod', title: m.title }));
    return { name: p.name, mc: p.mc, loader: p.loader, color: p.color, mods };
  };
  T.fromShare = async (data) => {
    if (!data || !data.mc || !['fabric', 'vanilla'].includes(data.loader)) throw new Error('Paylaşım verisi bozuk.');
    const id = slug(data.name || 'Paylaşılan profil') + '-' + Math.random().toString(36).slice(2, 6);
    store.profiles.push({ id, name: String(data.name || 'Paylaşılan profil').slice(0, 40), loader: data.loader, mc: data.mc, icon: null, color: data.color || '#5dbb3c', created: Date.now(), lastPlayed: 0, playTime: 0, ram: null });
    store.selected = id; fs.mkdirSync(instDir(id), { recursive: true }); saveStore();
    let n = 0; const failed = [];
    for (const m of (data.mods || []).slice(0, 300)) {
      n++; send('status', { text: 'Paylaşılan profil kuruluyor ' + n + '/' + data.mods.length, busy: true });
      try { await installProject(m.project, id, new Set(), false, m.type || 'mod'); } catch { failed.push(m.title || m.project); }
    }
    saveStore(); send('status', { text: 'Hazır', busy: false });
    return { store: publicStore(), failed };
  };

  // ---------- başka launcher'lardan aktarma ----------
  const A = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  function readJson(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return null; } }
  function countJars(d) { try { return fs.readdirSync(d).filter(f => f.endsWith('.jar')).length; } catch { return 0; } }
  T.importScan = () => {
    const found = [];
    const push = (source, name, dir, mc, loader) => { if (fs.existsSync(dir)) found.push({ source, name, dir, mc: mc || '', loader: loader || (countJars(path.join(dir, 'mods')) ? 'fabric' : 'vanilla'), mods: countJars(path.join(dir, 'mods')), worlds: (() => { try { return fs.readdirSync(path.join(dir, 'saves')).length; } catch { return 0; } })() }); };
    // Resmi launcher / TLauncher
    const mcDir = path.join(A, '.minecraft');
    if (fs.existsSync(mcDir)) push('Minecraft Launcher / TLauncher', '.minecraft', mcDir, '', null);
    // CurseForge
    for (const base of [path.join(os.homedir(), 'curseforge', 'minecraft', 'Instances'), path.join(os.homedir(), 'Documents', 'Curseforge', 'Minecraft', 'Instances')]) {
      try { fs.readdirSync(base).forEach(n => { const d = path.join(base, n); const j = readJson(path.join(d, 'minecraftinstance.json')) || {}; const loader = /fabric/i.test((j.baseModLoader || {}).name || '') ? 'fabric' : (j.baseModLoader ? 'other' : 'vanilla'); push('CurseForge', n, d, j.gameVersion, loader); }); } catch {}
    }
    // Modrinth App
    for (const base of [path.join(A, 'com.modrinth.theseus', 'profiles'), path.join(A, 'ModrinthApp', 'profiles')]) {
      try { fs.readdirSync(base).forEach(n => { const d = path.join(base, n); const j = readJson(path.join(d, 'profile.json')) || {}; const md = j.metadata || {}; push('Modrinth App', md.name || n, d, md.game_version, md.loader === 'fabric' ? 'fabric' : md.loader ? (md.loader === 'vanilla' ? 'vanilla' : 'other') : null); }); } catch {}
    }
    // Prism / MultiMC
    for (const base of [path.join(A, 'PrismLauncher', 'instances'), path.join(A, 'MultiMC', 'instances'), path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'MultiMC', 'instances')]) {
      try { fs.readdirSync(base).forEach(n => { const d = path.join(base, n); const pack = readJson(path.join(d, 'mmc-pack.json')); if (!pack) return; const comps = pack.components || []; const mc = (comps.find(c => c.uid === 'net.minecraft') || {}).version; const fab = comps.some(c => c.uid === 'net.fabricmc.fabric-loader'); const other = comps.some(c => /forge|quilt/.test(c.uid)); const inner = fs.existsSync(path.join(d, '.minecraft')) ? path.join(d, '.minecraft') : path.join(d, 'minecraft'); push(base.includes('Prism') ? 'Prism Launcher' : 'MultiMC', n, inner, mc, fab ? 'fabric' : other ? 'other' : 'vanilla'); }); } catch {}
    }
    return found;
  };
  T.importRun = (item, mcFallback) => {
    if (!item || !item.dir || !fs.existsSync(item.dir)) throw new Error('Klasör bulunamadı.');
    if (item.loader === 'other') throw new Error('Bu profil Forge/Quilt kullanıyor; RTFLauncher şimdilik Fabric ve Vanilla destekliyor.');
    const mc = item.mc || mcFallback; if (!mc) throw new Error('Minecraft sürümü anlaşılamadı.');
    const id = slug(item.name) + '-' + Math.random().toString(36).slice(2, 6);
    const prof = { id, name: String(item.name).slice(0, 40), loader: item.loader === 'fabric' ? 'fabric' : 'vanilla', mc, icon: null, color: '#3e9bff', created: Date.now(), lastPlayed: 0, playTime: 0, ram: null, imported: item.source };
    const dst = instDir(id);
    for (const sub of ['mods', 'resourcepacks', 'shaderpacks', 'config', 'saves', 'screenshots']) { const s = path.join(item.dir, sub); if (fs.existsSync(s)) copyDir(s, path.join(dst, sub)); }
    for (const f of ['options.txt', 'servers.dat']) { const s = path.join(item.dir, f); if (fs.existsSync(s)) { fs.mkdirSync(dst, { recursive: true }); fs.copyFileSync(s, path.join(dst, f)); } }
    fs.mkdirSync(dst, { recursive: true });
    store.profiles.push(prof); saveStore(); return publicStore();
  };

  // ---------- dünya yedekleri ----------
  const BK = path.join(ROOT, 'backups');
  T.backupWorld = (worldPath, profId) => {
    const r = path.resolve(String(worldPath)); if (!r.startsWith(ROOT + path.sep) || !fs.existsSync(r)) throw new Error('Dünya bulunamadı.');
    const dir = path.join(BK, 'worlds', String(profId || 'genel')); fs.mkdirSync(dir, { recursive: true });
    const name = path.basename(r) + ' ' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.zip';
    const zip = new AdmZip(); zip.addLocalFolder(r, path.basename(r), (n) => !/session\.lock$/.test(n)); zip.writeZip(path.join(dir, name));
    // her dünya için en fazla 10 yedek
    const mine = fs.readdirSync(dir).filter(f => f.startsWith(path.basename(r) + ' ')).sort(); while (mine.length > 10) fs.unlinkSync(path.join(dir, mine.shift()));
    return { file: path.join(dir, name) };
  };
  T.backups = (profId) => {
    const dir = path.join(BK, 'worlds', String(profId || 'genel'));
    try { return fs.readdirSync(dir).filter(f => f.endsWith('.zip')).map(f => { const s = fs.statSync(path.join(dir, f)); return { name: f, file: path.join(dir, f), size: s.size, time: s.mtimeMs }; }).sort((a, b) => b.time - a.time); } catch { return []; }
  };
  T.restoreWorld = (file, profId) => {
    const r = path.resolve(String(file)); if (!r.startsWith(BK + path.sep)) throw new Error('Yedek bulunamadı.');
    const saves = path.join(instDir(profId), 'saves'); fs.mkdirSync(saves, { recursive: true });
    const zip = new AdmZip(r); const top = zip.getEntries()[0].entryName.split('/')[0];
    let target = top; let i = 1; while (fs.existsSync(path.join(saves, target))) target = top + ' (yedek ' + (i++) + ')';
    zip.getEntries().forEach(e => { if (e.isDirectory) return; const rel = e.entryName.split('/').slice(1).join('/'); const d = path.resolve(saves, target, rel); if (!d.startsWith(path.resolve(saves) + path.sep)) return; fs.mkdirSync(path.dirname(d), { recursive: true }); fs.writeFileSync(d, e.getData()); });
    return { name: target };
  };
  T.deleteBackup = (file) => { const r = path.resolve(String(file)); if (r.startsWith(BK + path.sep)) fs.unlinkSync(r); return true; };
  T.autoBackup = (profId) => { // oyun açılmadan önce, son 24 saatte yedeklenmemiş dünyaları yedekle
    const saves = path.join(instDir(profId), 'saves'); let n = 0;
    try { fs.readdirSync(saves, { withFileTypes: true }).filter(d => d.isDirectory()).forEach(d => { const last = T.backups(profId).find(b => b.name.startsWith(d.name + ' ')); if (!last || Date.now() - last.time > 86400000) { try { T.backupWorld(path.join(saves, d.name), profId); n++; } catch {} } }); } catch {}
    return n;
  };

  // ---------- ekran görüntüleri ----------
  T.screenshots = () => {
    const out = [];
    for (const p of store.profiles) {
      const d = path.join(instDir(p.id), 'screenshots');
      try { fs.readdirSync(d).filter(f => /\.png$/i.test(f)).forEach(f => { const file = path.join(d, f); out.push({ file, name: f, profile: p.name, time: fs.statSync(file).mtimeMs }); }); } catch {}
    }
    out.sort((a, b) => b.time - a.time);
    return out.slice(0, 120).map(s => { try { const img = nativeImage.createFromPath(s.file); return { ...s, thumb: img.resize({ width: 360 }).toDataURL() }; } catch { return s; } });
  };
  T.screenshot = (file, full) => { const r = path.resolve(String(file)); if (!r.startsWith(ROOT + path.sep)) throw new Error('Yok.'); const img = nativeImage.createFromPath(r); return (full ? img : img.resize({ width: Math.min(1280, img.getSize().width) })).toJPEG(85).toString('base64'); };
  T.screenshotDelete = (file) => { const r = path.resolve(String(file)); if (r.startsWith(ROOT + path.sep)) fs.unlinkSync(r); return true; };
  T.showFile = (file) => { const r = path.resolve(String(file)); if (r.startsWith(ROOT + path.sep)) shell.showItemInFolder(r); };

  // ---------- güvenlik: mod taraması ----------
  T.scanMods = (profId, cheatList) => {
    const dir = path.join(instDir(profId), 'mods'); const res = { cheats: [], unknown: [], total: 0 };
    const known = new Set(Object.values(store.mods[profId] || {}).filter(m => !m.local).map(m => m.file));
    const cheats = new Set((cheatList || []).map(x => String(x).toLowerCase()));
    let files = []; try { files = fs.readdirSync(dir).filter(f => f.endsWith('.jar')); } catch {}
    res.total = files.length;
    for (const f of files) {
      if (f === 'rtf-cosmetics.jar') continue;
      let id = null, name = f;
      try { const z = new AdmZip(path.join(dir, f)); const e = z.getEntry('fabric.mod.json'); if (e) { const j = JSON.parse(e.getData().toString('utf8').replace(/^﻿/, '')); id = String(j.id || '').toLowerCase(); name = j.name || f; } } catch {}
      if (id && cheats.has(id) || cheats.has(f.toLowerCase().replace(/[-_ ].*$/, ''))) res.cheats.push({ file: f, id, name });
      else if (!known.has(f)) res.unknown.push({ file: f, id, name });
    }
    return res;
  };
  T.integrity = () => {
    const out = { ok: true, items: [] };
    const jar = global.rtfCosJar ? global.rtfCosJar('rtf-cosmetics-1.21.11.jar') : path.join(__dirname, 'mods', 'rtf-cosmetics-1.21.11.jar');
    try { const own = crypto.createHash('sha256').update(fs.readFileSync(jar)).digest('hex'); out.items.push({ name: 'RTF Cosmetics modu', hash: own.slice(0, 16), ok: true });
      for (const p of store.profiles) { const f = path.join(instDir(p.id), 'mods', 'rtf-cosmetics.jar'); if (fs.existsSync(f)) { const h = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex'); const ok = h === own; if (!ok) { out.ok = false; fs.copyFileSync(jar, f); } out.items.push({ name: p.name + ' profilindeki kozmetik modu', ok, fixed: !ok }); } } } catch (e) { out.items.push({ name: 'Kozmetik modu', ok: false, error: e.message }); out.ok = false; }
    return out;
  };

  // ---------- onarım / sıfırlama ----------
  T.repair = (profId) => {
    const p = profile(profId); if (!p) throw new Error('Profil bulunamadı.');
    let n = 0; const rm = (f) => { try { fs.rmSync(f, { recursive: true, force: true }); n++; } catch {} };
    rm(path.join(ROOT, 'versions', p.mc, p.mc + '.jar')); rm(path.join(ROOT, 'versions', p.mc, p.mc + '.json'));
    try { fs.readdirSync(path.join(ROOT, 'versions')).filter(v => v.startsWith('fabric-loader') && v.endsWith(p.mc)).forEach(v => rm(path.join(ROOT, 'versions', v))); } catch {}
    rm(path.join(instDir(p.id), '.fabric'));
    return { removed: n };
  };
  T.factoryReset = (DEFAULT_SETTINGS) => { store.settings = { ...DEFAULT_SETTINGS, onboarded: true }; saveStore(); return publicStore(); };
  T.dataBackup = () => {
    const dir = path.join(BK, 'launcher'); fs.mkdirSync(dir, { recursive: true });
    const day = new Date().toISOString().slice(0, 10);
    for (const f of ['launcher.json', 'server-data.json']) { const s = path.join(ROOT, f); const d = path.join(dir, day + '-' + f); if (fs.existsSync(s) && !fs.existsSync(d)) fs.copyFileSync(s, d); }
    const all = fs.readdirSync(dir).sort(); while (all.length > 14) fs.unlinkSync(path.join(dir, all.shift()));
    return true;
  };
  T.openBackups = () => { fs.mkdirSync(BK, { recursive: true }); return shell.openPath(BK); };
  return T;
};
