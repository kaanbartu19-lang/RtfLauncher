// RTFLauncher sunucusu: arkadaşlık, sohbet, RC para birimi, mağaza/kozmetik, admin paneli
// Çalıştır:  npm install  &&  npm start
// Ortam değişkenleri: PORT (varsayılan 8787), ADMINS (virgülle; boşsa ilk kayıt olan hesap sahip olur), DB_FILE
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const features = require('./features');

function start(opts = {}) {
const PORT = opts.port || Number(process.env.PORT) || 8787;
const DB_FILE = opts.dbFile || process.env.DB_FILE || path.join(__dirname, 'data.json');
const ADMINS = (opts.admins || process.env.ADMINS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const HISTORY = 100;
const DAILY_REWARD = 25;          // günlük giriş ödülü
const RC_PER_MINUTE = 1;          // oynanan dakika başına
const DAILY_PLAY_CAP = 120;       // günlük oynama ödülü üst sınırı
const START_RC = 100;             // yeni hesaba başlangıç

const TYPES = ['cape', 'wings', 'hat', 'aura'];
const RARITIES = ['common', 'rare', 'epic', 'legendary'];

// ---------- veri ----------
let db = {};
try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch {}
db.users = db.users || {}; db.channels = db.channels || {};
db.images = db.images || {};
db.shop = (db.shop || []).filter(i => TYPES.includes(i.type));
// eski sürümün eklediği örnek kozmetikleri bir kez temizle
if (!db.samplesRemoved) {
  db.samplesRemoved = true;
  const OLD = ['cape-anka', 'cape-gece', 'cape-zumrut', 'wings-anka', 'hat-tac', 'aura-alev', 'aura-buz'];
  db.shop = db.shop.filter(i => !OLD.includes(i.id)); OLD.forEach(id => delete db.images[id]);
  Object.values(db.users || {}).forEach(u => { if (u.owned) u.owned = u.owned.filter(o => !OLD.includes(o)); if (u.equipped) Object.keys(u.equipped).forEach(k => { if (OLD.includes(u.equipped[k])) u.equipped[k] = null; }); });
}
db.news = db.news || null; db.announcement = db.announcement || null;
db.extraAdmins = db.extraAdmins || [];
let saveT;
const save = () => { clearTimeout(saveT); saveT = setTimeout(() => fs.writeFile(DB_FILE, JSON.stringify(db), () => {}), 400); };

const low = (n) => String(n).toLowerCase();
const validName = (n) => typeof n === 'string' && /^[A-Za-z0-9_]{3,16}$/.test(n);
const dmId = (a, b) => 'dm:' + [low(a), low(b)].sort().join('|');
const hash = (k) => crypto.createHash('sha256').update(k).digest('hex');
const today = () => new Date().toISOString().slice(0, 10);
const isOwner = (n) => ADMINS.includes(low(n)) || db.owner === low(n);
let isAdmin = (n) => isOwner(n) || db.extraAdmins.includes(low(n));
function fixUser(u) {
  u.friends = u.friends || []; u.incoming = u.incoming || []; u.outgoing = u.outgoing || [];
  if (typeof u.rc !== 'number') u.rc = (db.config && db.config.startRc != null) ? db.config.startRc : START_RC;
  u.owned = u.owned || [];
  const eq = u.equipped || {}; u.equipped = { cape: eq.cape || null, wings: eq.wings || null, hat: eq.hat || null, aura: eq.aura || null };
  u.daily = u.daily || { day: '', played: 0 };
  return u;
}
Object.values(db.users).forEach(fixUser);

function style(n) {
  const s = ctx && ctx.extraStyle ? ctx.extraStyle(n) : {};
  if (isAdmin(n)) s.admin = true;
  return s;
}
let ctx = null;

// ---------- bağlantılar ----------
const online = new Map();
const status = new Map();
const sockOf = (n) => online.get(low(n));
function sendTo(name, obj) {
  const set = sockOf(name); if (!set) return;
  const s = JSON.stringify(obj);
  set.forEach(ws => ws.readyState === 1 && ws.send(s));
}
function broadcast(obj) {
  const s = JSON.stringify(obj);
  online.forEach(set => set.forEach(ws => ws.readyState === 1 && ws.send(s)));
}
function userView(n) {
  const u = db.users[low(n)];
  return { name: u ? u.name : n, online: online.has(low(n)), status: status.get(low(n)) || '', style: style(n) };
}
function stateFor(n) {
  const u = db.users[low(n)];
  const L = ctx.levelFromXp(u.xp || 0);
  return {
    type: 'state', me: u.name, admin: isAdmin(n), role: ctx.roleOf(n), rc: u.rc,
    level: L.level, xp: u.xp || 0, into: L.into, need: L.need, playMinutes: u.playMinutes || 0,
    unread: (u.notifications || []).filter(x => !x.read).length, blocked: u.blocked || [], group: u.group || null,
    nameColor: u.nameColor || null, verified: !!u.verified, textChannels: ctx.textChannels(),
    skin: ctx.skinOf(n) ? { v: ctx.skinOf(n).v, slim: ctx.skinOf(n).slim } : null,
    transfer: ctx.transferInfo ? ctx.transferInfo(u) : null,
    servers: db.servers || [], events: (db.events || []).filter(e => e.time > Date.now() - 3600000).sort((a, b) => a.time - b.time).slice(0, 5),
    owned: u.owned, equipped: u.equipped, style: style(n),
    friends: u.friends.map(userView),
    incoming: u.incoming.map(x => db.users[x] ? db.users[x].name : x),
    outgoing: u.outgoing.map(x => db.users[x] ? db.users[x].name : x),
    onlineCount: online.size,
    shop: db.shop.filter(i => !i.hidden).map(i => ({ ...i, price: ctx.shopPrice(i), basePrice: i.price, onSale: ctx.shopPrice(i) !== i.price })),
    news: db.news, announcement: db.announcement
  };
}
const pushState = (n) => db.users[low(n)] && sendTo(n, stateFor(n));
const pushToFriends = (n) => { const u = db.users[low(n)]; if (u) u.friends.forEach(pushState); };
const pushAll = () => online.forEach((_s, k) => pushState(k));

function addMessage(channel, from, text, extra) {
  const msg = Object.assign({ id: crypto.randomUUID(), from, text, time: Date.now(), style: style(from) }, extra || {});
  const list = db.channels[channel] = db.channels[channel] || [];
  list.push(msg); if (list.length > HISTORY) list.splice(0, list.length - HISTORY);
  save();
  return msg;
}
function deliver(channel, msg) {
  if (ctx.isPublic(channel)) return broadcast({ type: 'message', channel, message: msg });
  if (channel.startsWith('dm:')) { channel.slice(3).split('|').forEach(n => sendTo(n, { type: 'message', channel, message: msg })); return; }
  if (channel.startsWith('grp:')) { const g = db.groups && db.groups[channel.slice(4)]; if (g) g.members.forEach(n => sendTo(n, { type: 'message', channel, message: msg })); }
}
function equip(u, slot, id) {
  u.equipped[slot] = id;
  if (id && slot === 'cape') u.equipped.wings = null; // pelerin ve kanat aynı anda takılamaz
  if (id && slot === 'wings') u.equipped.cape = null;
  save();
}
function grant(u, amount, reason, by) { return ctx.grant(u, amount, reason, by); }
function kick(name, text) { const set = sockOf(name); if (set) set.forEach(s => { s.send(JSON.stringify({ type: 'denied', text })); s.close(); }); }

ctx = features.install({ db, save, low, sendTo, pushState: (n) => pushState(n), broadcast, online, TYPES, RARITIES, equip, isOwner, style, kick, pushAll: () => pushAll() });
isAdmin = ctx.isAdmin;
const CFG = () => db.config;

// ---------- sunucu ----------
const UPDATES = opts.updatesDir || process.env.UPDATES_DIR || path.join(__dirname, 'updates');
const server = http.createServer((req, res) => {
  // otomatik güncelleme dosyaları: GET /updates/<dosya>
  const u = decodeURIComponent((req.url || '').split('?')[0]);
  if (req.method === 'GET' && u.startsWith('/updates/')) {
    const name = path.basename(u.slice(9));
    const file = path.join(UPDATES, name);
    if (!name || name.startsWith('.') || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('Bulunamadı'); }
    const type = name.endsWith('.json') ? 'application/json; charset=utf-8' : 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': fs.statSync(file).size, 'Cache-Control': name.endsWith('.json') ? 'no-cache' : 'public, max-age=86400' });
    return fs.createReadStream(file).pipe(res);
  }
  // oyun içi gardırop: GET /api/wardrobe?name=&key=   POST /api/equip {name,key,slot,id}
  const authUser = (name, key) => { const p = db.users[low(name || '')]; return p && !p.banned && p.key && key && hash(String(key)) === p.key ? p : null; };
  if (req.method === 'GET' && u === '/api/wardrobe') {
    const qs = new URLSearchParams((req.url || '').split('?')[1] || '');
    const p = authUser(qs.get('name'), qs.get('key'));
    if (!p) { res.writeHead(403, { 'Content-Type': 'application/json' }); return res.end('{"error":"yetki"}'); }
    const owned = p.owned.map(id => db.shop.find(x => x.id === id)).filter(Boolean)
      .map(it => ({ id: it.id, type: it.type, name: it.name, rarity: it.rarity, v: it.v || 1, color: it.color || null, img: !!db.images[it.id], created: it.created || 0 }));
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify({ name: p.name, rc: p.rc, owned, equipped: p.equipped }));
  }
  if (req.method === 'POST' && u === '/api/equip') {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 4096) req.destroy(); });
    req.on('end', () => {
      let m = {}; try { m = JSON.parse(body); } catch {}
      const p = authUser(m.name, m.key);
      const fail = (c, t) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ error: t })); };
      if (!p) return fail(403, 'yetki');
      if (!TYPES.includes(m.slot)) return fail(400, 'slot');
      if (m.id && !p.owned.includes(m.id)) return fail(400, 'Bu kozmetik sende yok.');
      equip(p, m.slot, m.id || null);
      if (m.id) ctx.track(p, 'equip', 1);
      pushState(p.name);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, equipped: p.equipped }));
    });
    return;
  }
  if (req.method === 'GET' && u === '/api/public-config') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(ctx.publicConfig()));
  }
  // oyun içi: bildirimler, arkadaşlar, sohbet, mağaza
  if (u.startsWith('/api/game/')) {
    const qs = new URLSearchParams((req.url || '').split('?')[1] || '');
    const reply = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' }); res.end(JSON.stringify(o)); };
    const handle = (m) => {
      const p = authUser(m.name, m.key); if (!p) return reply(403, { error: 'yetki' });
      const me = p.name; const op = u.slice(10);
      try {
        if (op === 'poll') { // yeni bildirimler + arkadaşlar + son mesajlar
          const since = Number(m.since) || 0;
          const chans = ctx.publicIds().concat(p.friends.map(f => dmId(me, f))).concat(p.group ? ['grp:' + p.group] : []);
          const msgs = []; chans.forEach(c => (db.channels[c] || []).forEach(x => { if (x.time > since && !(p.blocked || []).includes(low(x.from))) msgs.push({ ...x, channel: c }); }));
          msgs.sort((a, b) => a.time - b.time);
          return reply(200, { now: Date.now(), rc: p.rc,
            notifications: (p.notifications || []).filter(n => n.time > since).slice(0, 20),
            friends: p.friends.map(f => ({ name: (db.users[f] || {}).name || f, online: online.has(f), status: status.get(f) || '' })),
            messages: msgs.slice(-80), channels: ctx.textChannels().map(c => ({ id: c.id === 'global' ? 'global' : 'ch:' + c.id, name: c.name, readonly: !!c.readonly })) });
        }
        if (op === 'send' && req.method === 'POST') {
          const text = String(m.text || '').trim().slice(0, 500); if (!text) return reply(400, { error: 'boş' });
          const ch = String(m.channel || 'global');
          if (!ctx.isPublic(ch) && !ch.startsWith('dm:') && ch !== 'grp:' + p.group) return reply(400, { error: 'kanal' });
          if (!ctx.canPost(me, ch)) return reply(400, { error: 'Bu kanala sadece yetkililer yazabilir.' });
          if (ch.startsWith('dm:')) { const other = ch.slice(3).split('|').find(x => x !== low(me)); if (!other || dmId(me, other) !== ch || !p.friends.includes(other)) return reply(400, { error: 'kanal' }); if ((db.users[other].blocked || []).includes(low(me))) return reply(400, { error: 'Bu kişi seni engellemiş.' }); }
          if (p.muted && !p.muteUntil) return reply(400, { error: 'Sohbette susturuldun.' });
          const f = ctx.filterChat(p, ch, text); if (f.error) return reply(400, { error: f.error });
          const msg = addMessage(ch, me, f.text);
          if (ch.startsWith('dm:') && f.text.length >= 4) ctx.trackDm(p, ch.slice(3).split('|').find(x => x !== low(me)));
          deliver(ch, msg);
          return reply(200, { ok: true });
        }
        if (op === 'buy' && req.method === 'POST') {
          const it = db.shop.find(x => x.id === m.id && !x.hidden); if (!it) return reply(400, { error: 'Kozmetik bulunamadı.' });
          if (p.owned.includes(it.id)) return reply(400, { error: 'Bu kozmetik zaten sende.' });
          const price = ctx.shopPrice(it); if (p.rc < price) return reply(400, { error: 'Yeterli RC yok.' });
          p.owned.push(it.id); grant(p, -price, it.name + ' satın alındı', me); equip(p, it.type, it.id); pushState(me);
          return reply(200, { ok: true, rc: p.rc });
        }
        if (op === 'emote' && req.method === 'POST') {
          const EM = ['wave', 'dance', 'salute', 'clap', 'cheer', 'facepalm'];
          if (!EM.includes(m.emote)) return reply(400, { error: 'emote' });
          p.emote = { id: m.emote, until: Date.now() + (m.emote === 'dance' ? 6000 : 3500) };
          return reply(200, { ok: true, until: p.emote.until });
        }
        if (op === 'emotes') { // ?names=a,b,c → etkin emote'lar
          const out = {}; String(m.names || '').split(',').slice(0, 100).forEach(n => { const x = db.users[low(n)]; if (x && x.emote && x.emote.until > Date.now()) out[low(n)] = { id: x.emote.id, until: x.emote.until }; });
          return reply(200, out);
        }
        if (op === 'shop') return reply(200, { rc: p.rc, owned: p.owned, items: db.shop.filter(i => !i.hidden).map(it => ({ id: it.id, type: it.type, name: it.name, rarity: it.rarity, v: it.v || 1, color: it.color || null, img: !!db.images[it.id], price: ctx.shopPrice(it) })) });
        return reply(404, { error: 'yok' });
      } catch (e) { return reply(500, { error: e.message }); }
    };
    if (req.method === 'POST') { let body = ''; req.on('data', c => { body += c; if (body.length > 8192) req.destroy(); }); req.on('end', () => { let m = {}; try { m = JSON.parse(body); } catch {} handle(m); }); return; }
    return handle(Object.fromEntries(qs));
  }
  // oyun içi mod: GET /api/cosmetics/<oyuncu>  ve  GET /api/img/<id>.png
  if (req.method === 'GET' && u.startsWith('/api/cosmetics/')) {
    const p = db.users[low(u.slice(15))];
    const out = {};
    if (p && !p.banned) {
      TYPES.forEach(t => {
        const id = p.equipped[t]; const it = id && db.shop.find(x => x.id === id);
        if (it) out[t] = { id: it.id, v: it.v || 1, color: it.color || null, img: !!db.images[it.id] };
      });
      if (/[?&]v=2/.test(req.url || '')) out._ = { rtf: true, skin: ctx.skinOf(p.name) ? { v: ctx.skinOf(p.name).v, slim: !!ctx.skinOf(p.name).slim } : null, verified: !!p.verified, role: ctx.roleOf(p.name) || null, emote: p.emote && p.emote.until > Date.now() ? p.emote.id : null, emoteUntil: p.emote ? p.emote.until : 0 };
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-cache' });
    return res.end(JSON.stringify(out));
  }
  if (req.method === 'GET' && u.startsWith('/api/skin/')) { // RTF skini: /api/skin/<oyuncu>.png
    const sk = ctx.skinOf(decodeURIComponent(u.slice(10).replace(/\.png$/, '')));
    if (!sk) { res.writeHead(404, { 'Access-Control-Allow-Origin': '*' }); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache', 'Access-Control-Allow-Origin': '*' });
    return res.end(Buffer.from(sk.data, 'base64'));
  }
  if (req.method === 'GET' && u.startsWith('/api/img/')) {
    const id = path.basename(u.slice(9)).replace(/\.png$/, '');
    const d = db.images[id];
    if (!d) { res.writeHead(404); return res.end(); }
    const buf = Buffer.from(d.split(',')[1], 'base64');
    res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': buf.length, 'Cache-Control': 'public, max-age=3600' });
    return res.end(buf);
  }
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('RTFLauncher sunucusu çalışıyor. Çevrimiçi: ' + online.size);
});
const wss = new WebSocketServer({ server, maxPayload: 1024 * 1024 });

wss.on('connection', (ws) => {
  let me = null;
  let bucket = 25, last = Date.now();
  const err = (text) => ws.send(JSON.stringify({ type: 'error', text }));
  const ping = setInterval(() => ws.readyState === 1 && ws.ping(), 25000);

  ws.on('message', (raw) => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    const now = Date.now(); bucket = Math.min(25, bucket + (now - last) / 1000 * 6); last = now;
    if (bucket < 1) { if (m.type === 'rpc') return ws.send(JSON.stringify({ type: 'rpc_res', id: m.id, ok: false, error: 'Çok hızlısın, biraz yavaşla.' })); return err('Çok hızlısın, biraz yavaşla.'); }
    bucket -= 1;

    if (m.type === 'hello') {
      if (!validName(m.name)) return err('Geçersiz kullanıcı adı.');
      const key = low(m.name);
      let u = db.users[key];
      let newKey = null;
      if (!u) {
        newKey = crypto.randomBytes(24).toString('hex');
        u = db.users[key] = fixUser({ name: m.name, key: hash(newKey), created: Date.now() });
        if (!ADMINS.length && !db.owner) db.owner = key; // ilk kayıt olan hesap sahip olur
        save();
      } else if (!u.key) { // anahtarı sıfırlanmış hesap: yeni anahtar ver
        newKey = crypto.randomBytes(24).toString('hex'); u.key = hash(newKey); save();
      } else if (!m.key || hash(String(m.key)) !== u.key) {
        return ws.send(JSON.stringify({ type: 'denied', text: 'Bu isim başka bir launcher\'da kayıtlı.' }));
      }
      if (u.banned && u.banUntil && u.banUntil < Date.now()) { u.banned = false; u.banUntil = null; save(); }
      if (u.banned) return ws.send(JSON.stringify({ type: 'denied', text: 'Hesabın yasaklandı.' + (u.banUntil ? ' Bitiş: ' + new Date(u.banUntil).toLocaleString('tr-TR') + '.' : '') + (u.banReason ? ' Sebep: ' + u.banReason : '') }));
      me = u.name;
      ctx.onHello(u, { device: m.device, deviceName: m.deviceName });
      if (!online.has(key)) online.set(key, new Set());
      online.get(key).add(ws);
      if (typeof m.status === 'string') status.set(key, m.status.slice(0, 60));
      ws.send(JSON.stringify({ type: 'welcome', name: me, key: newKey }));
      if (u.daily.day !== today()) { u.daily = { day: today(), played: 0 }; if (CFG().dailyReward > 0) grant(u, CFG().dailyReward, 'Günlük giriş ödülü', 'sistem'); }
      if (typeof m.status === 'string') ctx.gameStatus(u, m.status);
      ws.send(JSON.stringify(stateFor(me)));
      ctx.publicIds().forEach(c => ws.send(JSON.stringify({ type: 'history', channel: c, messages: db.channels[c] || [] })));
      ws.send(JSON.stringify(ctx.voiceView(me)));
      u.friends.forEach(f => ws.send(JSON.stringify({ type: 'history', channel: dmId(me, f), messages: db.channels[dmId(me, f)] || [] })));
      if (u.group && db.groups[u.group]) ws.send(JSON.stringify({ type: 'history', channel: 'grp:' + u.group, messages: db.channels['grp:' + u.group] || [] }));
      pushToFriends(me);
      return;
    }
    if (!me) return err('Önce giriş yapılmalı.');
    const u = db.users[low(me)];
    if (!u || u.banned) return ws.close();

    // ---------- RPC (yeni özellikler) ----------
    if (m.type === 'rpc') {
      Promise.resolve().then(() => ctx.rpc(me, String(m.op), m.args)).then(
        (data) => ws.readyState === 1 && ws.send(JSON.stringify({ type: 'rpc_res', id: m.id, ok: true, data })),
        (e) => ws.readyState === 1 && ws.send(JSON.stringify({ type: 'rpc_res', id: m.id, ok: false, error: e.message || 'Hata' })));
      return;
    }
    // ---------- admin ----------
    if (String(m.type).startsWith('admin_')) {
      if (!isAdmin(me)) return err('Yetkin yok.');
      const PERM = { admin_users: 'users', admin_rc: 'rc', admin_ban: 'ban', admin_mute: 'mute', admin_admin: 'roles', admin_announce: 'announce', admin_news: 'news', admin_shop_save: 'shop', admin_shop_remove: 'shop', admin_delete_msg: 'chat', admin_clear_chat: 'chat' };
      if (PERM[m.type] && PERM[m.type] !== 'roles' && !ctx.can(me, PERM[m.type])) return err('Bu işlem için yetkin yok.');
      const t = m.name ? db.users[low(m.name)] : null;
      switch (m.type) {
        case 'admin_users':
          ws.send(JSON.stringify({ type: 'admin_users', users: Object.values(db.users).map(x => ({
            name: x.name, online: online.has(low(x.name)), rc: x.rc, banned: !!x.banned, muted: !!x.muted,
            admin: isAdmin(x.name), owner: isOwner(x.name), friends: x.friends.length, created: x.created || 0
          })).sort((a, b) => (b.online - a.online) || a.name.localeCompare(b.name)) }));
          return;
        case 'admin_rc': {
          if (!t) return err('Kullanıcı bulunamadı.');
          const amt = Math.trunc(Number(m.amount)); if (!amt) return;
          grant(t, amt, amt > 0 ? 'Admin tarafından eklendi' : 'Admin tarafından düşüldü', me);
          ctx.log(me, 'adm_rc', t.name, { amount: amt });
          pushState(t.name); break;
        }
        case 'admin_ban': {
          if (!t) return err('Kullanıcı bulunamadı.');
          if (isOwner(t.name)) return err('Sahip yasaklanamaz.');
          t.banned = !!m.banned; t.banReason = m.reason ? String(m.reason).slice(0, 120) : '';
          save();
          if (t.banned) { const set = sockOf(t.name); if (set) set.forEach(s => { s.send(JSON.stringify({ type: 'denied', text: 'Hesabın yasaklandı.' + (t.banReason ? ' Sebep: ' + t.banReason : '') })); s.close(); }); }
          break;
        }
        case 'admin_mute': {
          if (!t) return err('Kullanıcı bulunamadı.');
          t.muted = !!m.muted; save();
          sendTo(t.name, { type: 'announce', text: t.muted ? 'Sohbette susturuldun.' : 'Susturman kaldırıldı.' });
          break;
        }
        case 'admin_admin': {
          if (!isOwner(me)) return err('Sadece sahip admin atayabilir.');
          if (!t) return err('Kullanıcı bulunamadı.');
          db.extraAdmins = db.extraAdmins.filter(x => x !== low(t.name));
          if (m.admin) { db.extraAdmins.push(low(t.name)); db.roles[low(t.name)] = 'admin'; } else delete db.roles[low(t.name)];
          save(); pushState(t.name); break;
        }
        case 'admin_announce': {
          const text = String(m.text || '').trim().slice(0, 300);
          db.announcement = text ? { text, time: Date.now(), by: me } : null; save();
          if (text) broadcast({ type: 'announce', text, by: me });
          pushAll(); break;
        }
        case 'admin_news': {
          if (m.news === null) db.news = null;
          else if (Array.isArray(m.news)) db.news = m.news.slice(0, 10).map(n => ({ title: String(n.title || '').slice(0, 80), text: String(n.text || '').slice(0, 300), date: String(n.date || '').slice(0, 40), image: /^https:\/\//.test(n.image || '') ? n.image : '' }));
          save(); pushAll(); break;
        }
        case 'admin_shop_save': {
          const it = m.item || {};
          if (!TYPES.includes(it.type) || !it.name) return err('Kozmetik bilgileri eksik.');
          if (!RARITIES.includes(it.rarity)) return err('Nadirlik seç.');
          const id = it.id || (it.type + '-' + crypto.randomBytes(4).toString('hex'));
          const old = db.shop.find(x => x.id === id);
          let img = it.img;
          if (img) {
            if (!/^data:image\/png;base64,/.test(img) || img.length > 700000) return err('Resim PNG olmalı ve 500 KB\'ı geçmemeli.');
            db.images[id] = img;
          } else if (!old && it.type !== 'aura') return err('Resim yükle.');
          const item = {
            id, type: old ? old.type : it.type, name: String(it.name).slice(0, 40), rarity: it.rarity,
            price: Math.max(0, Math.trunc(Number(it.price) || 0)),
            color: /^#[0-9a-fA-F]{6}$/.test(it.color || '') ? it.color : (old && old.color) || '#ff7a1a',
            v: img ? crypto.createHash('md5').update(img).digest('hex').slice(0, 8) : (old ? old.v : ''),
            hasImg: !!(img || (old && old.hasImg)), created: old ? old.created : Date.now()
          };
          if (old) ['salePrice', 'saleUntil', 'featured', 'limitedUntil', 'set', 'hidden'].forEach(k => { if (old[k] !== undefined) item[k] = old[k]; });
          if (old) db.shop[db.shop.indexOf(old)] = item; else db.shop.unshift(item);
          ctx.log(me, old ? 'shop_edit' : 'shop_add', null, { item: item.name });
          save(); pushAll(); break;
        }
        case 'admin_shop_remove': {
          db.shop = db.shop.filter(x => x.id !== m.id); delete db.images[m.id];
          Object.values(db.users).forEach(x => { x.owned = x.owned.filter(o => o !== m.id); TYPES.forEach(t => { if (x.equipped[t] === m.id) x.equipped[t] = null; }); });
          save(); pushAll(); break;
        }
        case 'admin_delete_msg': {
          const list = db.channels[m.channel]; if (!list) return;
          db.channels[m.channel] = list.filter(x => x.id !== m.id); save();
          broadcast({ type: 'deleted', channel: m.channel, id: m.id });
          break;
        }
        case 'admin_clear_chat': {
          const cc = ctx.isPublic(m.channel) ? m.channel : 'global';
          db.channels[cc] = []; save();
          broadcast({ type: 'history', channel: cc, messages: [] });
          break;
        }
      }
      if (m.type !== 'admin_users') ws.send(JSON.stringify({ type: 'admin_ok', op: m.type }));
      return;
    }

    switch (m.type) {
      case 'status': {
        status.set(low(me), String(m.text || '').slice(0, 60));
        ctx.gameStatus(u, String(m.text || ''));
        pushToFriends(me);
        break;
      }
      case 'played': { // oynama süresi ödülü
        // süre, sunucunun gördüğü oyun oturumuyla sınırlanır (sahte süre gönderilemez)
        const minutes = ctx.creditPlay(u, m.minutes);
        if (u.daily.day !== today()) u.daily = { day: today(), played: 0 };
        const reward = Math.min(minutes * CFG().rcPerMinute, CFG().dailyPlayCap - u.daily.played);
        if (reward > 0) { u.daily.played += reward; grant(u, reward, minutes + ' dakika oynama ödülü', 'sistem'); }
        pushState(me);
        break;
      }
      case 'rc_send': {
        const t = db.users[low(m.name || '')];
        const amt = Math.trunc(Number(m.amount));
        if (!t || !u.friends.includes(low(t.name))) return err('Sadece arkadaşlarına RC gönderebilirsin.');
        if (!(amt > 0) || amt > u.rc) return err('Geçersiz miktar.');
        const terr = ctx.transferCheck(u, amt); if (terr) return err(terr);
        const fee = ctx.transferFee(amt);
        grant(u, -amt, t.name + ' kişisine gönderildi' + (fee ? ' (' + fee + ' RC kesinti)' : ''), me);
        grant(t, amt - fee, me + ' sana RC gönderdi', me);
        ctx.noteSent(u, amt);
        ctx.notify(t, 'rc', '💸 ' + me + ' sana ' + (amt - fee) + ' RC gönderdi.');
        pushState(me); pushState(t.name);
        break;
      }
      case 'buy': {
        const it = db.shop.find(x => x.id === m.id);
        if (!it) return err('Kozmetik bulunamadı.');
        if (u.owned.includes(it.id)) return err('Bu kozmetik zaten sende.');
        const price = ctx.shopPrice(it);
        if (it.hidden) return err('Bu kozmetik satışta değil.');
        if (u.rc < price) return err('Yeterli RC yok.');
        u.owned.push(it.id); grant(u, -price, it.name + ' satın alındı', me);
        equip(u, it.type, it.id); ctx.track(u, 'equip', 1);
        if (it.rarity === 'legendary' || it.rarity === 'epic') ctx.activity(me, '"' + it.name + '" kozmetiğini aldı');
        pushState(me);
        break;
      }
      case 'gift': {
        const it = db.shop.find(x => x.id === m.id);
        const t = db.users[low(m.name || '')];
        if (!it) return err('Kozmetik bulunamadı.');
        if (!t || !u.friends.includes(low(t.name))) return err('Sadece arkadaşlarına hediye edebilirsin.');
        { const gerr = ctx.transferCheck(u, 0); if (gerr) return err(gerr.replace('RC göndermek ve takas yapmak', 'Hediye göndermek')); }
        if (t.owned.includes(it.id)) return err(t.name + ' bu kozmetiğe zaten sahip.');
        const gprice = ctx.shopPrice(it);
        if (u.rc < gprice) return err('Yeterli RC yok.');
        t.owned.push(it.id); grant(u, -gprice, it.name + ' → ' + t.name + ' kişisine hediye edildi', me);
        ctx.notify(t, 'gift', '🎁 ' + me + ' sana "' + it.name + '" hediye etti!');
        save(); pushState(me); pushState(t.name);
        break;
      }
      case 'equip': {
        if (!TYPES.includes(m.slot)) return;
        if (m.id && !u.owned.includes(m.id)) return err('Bu kozmetik sende yok.');
        equip(u, m.slot, m.id || null);
        if (m.id) ctx.track(u, 'equip', 1);
        pushState(me);
        break;
      }
      case 'cosmetic_img': {
        const ids = Array.isArray(m.ids) ? m.ids.slice(0, 50) : [m.id];
        ids.forEach(id => { if (db.images[id]) ws.send(JSON.stringify({ type: 'cosmetic_img', id, img: db.images[id] })); });
        break;
      }
      case 'friend_add': {
        const t = low(m.name || '');
        const target = db.users[t];
        if (!target) return err('Böyle bir kullanıcı bulunamadı. Arkadaşının launcher\'ı en az bir kez açması gerekiyor.');
        if (t === low(me)) return err('Kendini ekleyemezsin.');
        if (u.friends.includes(t)) return err('Zaten arkadaşsınız.');
        if (u.incoming.includes(t)) {
          u.incoming = u.incoming.filter(x => x !== t); target.outgoing = target.outgoing.filter(x => x !== low(me));
          u.friends.push(t); target.friends.push(low(me)); ctx.track(u, 'friend', 1); ctx.track(target, 'friend', 1);
        } else if (!u.outgoing.includes(t)) {
          ctx.notify(target, 'friend', '👋 ' + me + ' sana arkadaşlık isteği gönderdi.');
          u.outgoing.push(t); target.incoming.push(low(me));
        }
        save(); pushState(me); pushState(target.name);
        break;
      }
      case 'friend_accept': case 'friend_decline': {
        const t = low(m.name || ''); const target = db.users[t];
        if (!target || !u.incoming.includes(t)) return;
        u.incoming = u.incoming.filter(x => x !== t); target.outgoing = target.outgoing.filter(x => x !== low(me));
        if (m.type === 'friend_accept') {
          u.friends.push(t); target.friends.push(low(me)); ctx.track(u, 'friend', 1); ctx.track(target, 'friend', 1);
          ctx.notify(target, 'friend', '🤝 ' + me + ' arkadaşlık isteğini kabul etti.'); ctx.activity(me, target.name + ' ile arkadaş oldu');
          const ch = dmId(me, t);
          sendTo(me, { type: 'history', channel: ch, messages: db.channels[ch] || [] });
          sendTo(t, { type: 'history', channel: ch, messages: db.channels[ch] || [] });
        }
        save(); pushState(me); pushState(target.name);
        break;
      }
      case 'friend_cancel': {
        const t = low(m.name || ''); const target = db.users[t]; if (!target) return;
        u.outgoing = u.outgoing.filter(x => x !== t); target.incoming = target.incoming.filter(x => x !== low(me));
        save(); pushState(me); pushState(target.name);
        break;
      }
      case 'friend_remove': {
        const t = low(m.name || ''); const target = db.users[t]; if (!target) return;
        u.friends = u.friends.filter(x => x !== t); target.friends = target.friends.filter(x => x !== low(me));
        save(); pushState(me); pushState(target.name);
        break;
      }
      case 'send': {
        if (u.muted && !u.muteUntil) return err('Sohbette susturuldun.');
        let text = String(m.text || '').trim().slice(0, 500);
        const ch = String(m.channel || '');
        let attach = null;
        if (m.attach && typeof m.attach === 'object') {
          if (m.attach.kind === 'image' && /^data:image\/(png|jpeg|webp);base64,/.test(m.attach.data || '') && m.attach.data.length < 400000) attach = { kind: 'image', data: m.attach.data };
          if (m.attach.kind === 'cosmetic' && db.shop.find(x => x.id === m.attach.id)) attach = { kind: 'cosmetic', id: m.attach.id };
        }
        if (!text && !attach) return;
        if (ch.startsWith('dm:')) {
          const other = ch.slice(3).split('|').find(x => x !== low(me));
          if (!other || dmId(me, other) !== ch || !u.friends.includes(other)) return err('Sadece arkadaşlarına mesaj atabilirsin.');
          if ((db.users[other].blocked || []).includes(low(me))) return err('Bu kişi seni engellemiş.');
        } else if (ch.startsWith('grp:')) {
          if (ch !== 'grp:' + u.group) return err('Bu grubun üyesi değilsin.');
        } else if (!ctx.isPublic(ch)) return;
        if (!ctx.canPost(me, ch)) return err('Bu kanala sadece yetkililer yazabilir.');
        if (text) { const f = ctx.filterChat(u, ch, text); if (f.error) return err(f.error); text = f.text; }
        const extra = {};
        if (attach) extra.attach = attach;
        if (m.replyTo) { const r = (db.channels[ch] || []).find(x => x.id === m.replyTo); if (r) extra.reply = { id: r.id, from: r.from, text: String(r.text || '').slice(0, 80) }; }
        const msg = addMessage(ch, me, text, extra);
        if (ch.startsWith('dm:') && text.length >= 4) ctx.trackDm(u, ch.slice(3).split('|').find(x => x !== low(me)));
        if (ch.startsWith('dm:')) { const other = ch.slice(3).split('|').find(x => x !== low(me)); const ou = db.users[other]; if (ou && !online.has(other)) ctx.notify(ou, 'message', '✉ ' + me + ': ' + (text || 'bir ek gönderdi').slice(0, 60)); }
        deliver(ch, msg);
        break;
      }
      case 'voice_join': case 'voice_leave': case 'voice_signal': case 'voice_flags': case 'voice_call': case 'voice_decline':
        ctx.voiceMessage(me, u, m, err); break;
      case 'edit_msg': case 'delete_own': {
        const list = db.channels[m.channel] || []; const msg = list.find(x => x.id === m.id);
        if (!msg || low(msg.from) !== low(me)) return err('Bu mesaj senin değil.');
        if (m.type === 'delete_own') { db.channels[m.channel] = list.filter(x => x.id !== m.id); save(); if (ctx.isPublic(m.channel)) broadcast({ type: 'deleted', channel: m.channel, id: m.id }); else { const ms = { type: 'deleted', channel: m.channel, id: m.id }; if (m.channel.startsWith('dm:')) m.channel.slice(3).split('|').forEach(n => sendTo(n, ms)); else if (m.channel.startsWith('grp:') && db.groups[m.channel.slice(4)]) db.groups[m.channel.slice(4)].members.forEach(n => sendTo(n, ms)); } return; }
        if (Date.now() - msg.time > 15 * 60000) return err('Mesajlar sadece 15 dakika içinde düzenlenebilir.');
        const f = ctx.filterChat(u, m.channel, String(m.text || '').trim().slice(0, 500), { edit: true }); if (f.error) return err(f.error);
        if (!f.text) return;
        msg.text = f.text; msg.edited = true; save();
        deliver(m.channel, msg);
        break;
      }
    }
  });

  ws.on('close', () => {
    clearInterval(ping);
    if (!me) return;
    const key = low(me); const set = online.get(key);
    if (set) { set.delete(ws); if (!set.size) { online.delete(key); status.delete(key); ctx.voiceLeave(me); pushToFriends(me); } }
  });
});

const api = { server, ctx, db, resetKey(name) { const u = db.users[low(name)]; if (u) { u.key = null; save(); } } };
return new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(PORT, opts.host, () => { resolve(api); console.log('RTFLauncher sunucusu port ' + PORT + (ADMINS.length ? ' — adminler: ' + ADMINS.join(', ') : ' — ilk kayıt olan hesap sahip olur')); });
});
}

module.exports = { start };
if (require.main === module) start().catch(e => { console.error(e.message); process.exit(1); });
