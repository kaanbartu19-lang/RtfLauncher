// RTFLauncher sunucusu — ek özellikler: ekonomi, seviye, görevler, çark, kasalar, promosyon,
// bildirimler, profiller, gruplar, takas, şikâyet, etkinlikler, sunucular, admin araçları.
// server.js bu modülü `install(ctx)` ile bağlar; istemci { type:'rpc', id, op, args } gönderir.
const crypto = require('crypto');
const https = require('https');

const DEFAULT_CONFIG = {
  // RC sadece görevlerden kazanılır; giriş/oynama/seviye/davet RC vermez
  dailyReward: 0, rcPerMinute: 0, dailyPlayCap: 0, startRc: 0,
  xpPerMinute: 2, inviteReward: 0, inviteeReward: 0,
  dailyBonus: 1, questRcScale: 100,
  transferMinLevel: 10, transferMinDays: 7, transferFee: 10, transferDailyCap: 100,
  slowMode: 0, badWords: ['amk', 'aq', 'oç', 'piç', 'sik', 'yarrak', 'orospu', 'göt'], blockLinks: true,
  suspiciousRc: 150,
  rarityWeights: { common: 60, rare: 28, epic: 10, legendary: 2 },
  presets: [
    { id: 'performance', name: 'Performans', desc: 'Daha yüksek FPS, daha az takılma ve daha hızlı açılış', on: true,
      mods: ['AANobbMI', 'gvQqBUqZ', 'uXXizFIs', 'NNAgCjsB', '5ZwdcRci', 'LQ3K71Q1', '51shyZVL'] },
    { id: 'visual', name: 'Görsel', desc: 'Shader desteği, 3D skin katmanları, bağlantılı camlar, dinamik ışık', on: true,
      mods: ['YL57xq9U', 'zV5r3pPn', '1IjD5062', 'yBW8D80W', 'WhbRG4iK'] },
    { id: 'qol', name: 'Kolaylık', desc: 'Mod menüsü, açlık göstergesi, envanter kısayolları, zoom, kutu önizleme', on: true,
      mods: ['mOgUt4GM', 'EsAfCjCV', 'aC3cM3Vq', 'w7ThoJFB', '2M01OLQq', 'UVtY3ZAC', 'x1hIzbuY'] },
    { id: 'hud', name: 'Arayüz ve HUD', desc: 'Mini harita, FPS göstergesi, parlaklık ayarı', on: false,
      mods: ['xaeros-minimap', 'DIlqwRFH', 'wdLuzzEP'] },
    { id: 'pvp', name: 'PvP', desc: 'Dinamik nişangâh ve vuruş kutuları', on: false,
      mods: ['ZcR9weSm', 'geGZinIB'] },
    { id: 'social', name: 'Sosyal', desc: 'Sohbette oyuncu kafaları, Discord durumu, sohbet raporlarını kapatma', on: true,
      mods: ['Wb5oqrBJ', 'DFqQfIBR', 'qQyHxfxd'] }
  ],
  // bilinen hile modları (fabric mod id'leri) — K12
  cheatMods: ['meteor-client', 'wurst', 'aristois', 'liquidbounce', 'impact', 'inertia', 'bleachhack', 'future', 'rusherhack', 'thunderhack', 'xaeroplus-cheat', 'freecam-cheat', 'baritone', 'coffee', 'mio']
};

// Görevler: her gün havuzdan 3 tane (seviye 10+ için 4) rastgele seçilir. Az RC, çok emek.
const DIFF = { 1: 'Orta', 2: 'Zor', 3: 'Çok zor' };
const QUEST_POOL = [
  { id: 'play90', name: '1,5 saat oyna', goal: 90, stat: 'play', rc: 2, xp: 120, diff: 1 },
  { id: 'play180', name: '3 saat oyna', goal: 180, stat: 'play', rc: 5, xp: 240, diff: 2 },
  { id: 'play300', name: '5 saat oyna', goal: 300, stat: 'play', rc: 9, xp: 400, diff: 3 },
  { id: 'srv60', name: "RTFMC'de 1 saat oyna", goal: 60, stat: 'srvplay', rc: 3, xp: 120, diff: 1 },
  { id: 'srv150', name: "RTFMC'de 2,5 saat oyna", goal: 150, stat: 'srvplay', rc: 6, xp: 260, diff: 2 },
  { id: 'srv240', name: "RTFMC'de 4 saat oyna", goal: 240, stat: 'srvplay', rc: 10, xp: 420, diff: 3 },
  { id: 'sess120', name: 'Aralıksız 2 saat oyna', goal: 120, stat: 'longsess', max: true, rc: 5, xp: 200, diff: 2 },
  { id: 'sess240', name: 'Aralıksız 4 saat oyna', goal: 240, stat: 'longsess', max: true, rc: 10, xp: 380, diff: 3 },
  { id: 'dm5', name: '5 farklı arkadaşınla özelden yazış', goal: 5, stat: 'dmpeople', rc: 2, xp: 80, diff: 2 },
  { id: 'voice45', name: 'Sesli sohbette 45 dakika kal', goal: 45, stat: 'voice', rc: 3, xp: 120, diff: 2 }
];
const WEEKLY_POOL = [
  { id: 'w_play1200', name: 'Bu hafta 20 saat oyna', goal: 1200, stat: 'play', rc: 25, xp: 1500, diff: 2 },
  { id: 'w_play1800', name: 'Bu hafta 30 saat oyna', goal: 1800, stat: 'play', rc: 40, xp: 2200, diff: 3 },
  { id: 'w_srv600', name: "RTFMC'de 10 saat oyna", goal: 600, stat: 'srvplay', rc: 30, xp: 1600, diff: 2 },
  { id: 'w_srv1200', name: "RTFMC'de 20 saat oyna", goal: 1200, stat: 'srvplay', rc: 45, xp: 2600, diff: 3 },
  { id: 'w_days7', name: '7 gün boyunca her gün en az 1 saat oyna', goal: 7, stat: 'activedays', rc: 30, xp: 1400, diff: 3 },
  { id: 'w_qdone20', name: '20 günlük görev tamamla', goal: 20, stat: 'qdone', rc: 35, xp: 1800, diff: 3 },
  { id: 'w_long', name: 'Aralıksız 6 saat oyna', goal: 360, stat: 'longsess', max: true, rc: 20, xp: 900, diff: 3 },
  { id: 'w_voice300', name: 'Sesli sohbette 5 saat kal', goal: 300, stat: 'voice', rc: 15, xp: 800, diff: 2 }
];
const ACHIEVEMENTS = [
  { id: 'a_play100', name: 'Toplam 100 saat oyna', goal: 6000, from: 'play', rc: 40, diff: 2 },
  { id: 'a_play500', name: 'Toplam 500 saat oyna', goal: 30000, from: 'play', rc: 200, diff: 3 },
  { id: 'a_srv200', name: "RTFMC'de 200 saat oyna", goal: 12000, from: 'srvplay', rc: 120, diff: 3 },
  { id: 'a_q100', name: '100 görev tamamla', goal: 100, from: 'qdone', rc: 40, diff: 2 },
  { id: 'a_q500', name: '500 görev tamamla', goal: 500, from: 'qdone', rc: 200, diff: 3 },
  { id: 'a_streak30', name: '30 günlük seri yap', goal: 30, from: 'bestStreak', rc: 100, diff: 3 },
  { id: 'a_lvl30', name: '30. seviyeye ulaş', goal: 30, from: 'level', rc: 60, diff: 2 },
  { id: 'a_lvl60', name: '60. seviyeye ulaş', goal: 60, from: 'level', rc: 250, diff: 3 }
];
// seviye ödülleri RC değil: renk, görev yenileme hakkı ve ayrıcalık
const LEVEL_REWARDS = {
  5: { rerolls: 2, text: '2 görev yenileme hakkı' }, 10: { text: 'Günlük 4. görev' }, 15: { color: '#2bd4c4', text: 'Turkuaz isim rengi' },
  20: { rerolls: 3, text: '3 görev yenileme hakkı' }, 25: { color: '#ff7a1a', text: 'Alev isim rengi' }, 30: { text: 'Günlük 2. görev yenileme' },
  40: { color: '#e5e4e2', text: 'Platin isim rengi' }
};
const ROLE_PERMS = {
  owner: ['*'],
  admin: ['users', 'rc', 'ban', 'mute', 'shop', 'news', 'announce', 'notify', 'chat', 'reports', 'log', 'promo', 'events', 'config', 'gift', 'servers', 'presets', 'notes'],
  mod: ['users', 'mute', 'chat', 'reports', 'notes'],
  support: ['users', 'reports', 'notes']
};
const ROLE_NAME = { owner: 'Sahip', admin: 'Admin', mod: 'Moderatör', support: 'Destek' };

const levelFromXp = (xp) => { let lvl = 1, need = 100, rest = xp; while (rest >= need) { rest -= need; lvl++; need = Math.round(need * 1.15); } return { level: lvl, into: rest, need }; };
const weekId = () => { const d = new Date(); const y = d.getUTCFullYear(); const start = Date.UTC(y, 0, 1); return y + '-' + Math.floor((d - start) / 604800000); };
const pick = (list, wkey) => { const total = list.reduce((a, x) => a + (x[wkey] || 0), 0); let r = Math.random() * total; for (const x of list) { r -= (x[wkey] || 0); if (r <= 0) return x; } return list[list.length - 1]; };
const NAME_COLORS = { '#ff5c5c': 50, '#ffaa2b': 50, '#ffe14d': 50, '#1bd96a': 50, '#3e9bff': 50, '#b05cff': 75, '#ff5c8a': 75, '#2bd4c4': -1, '#ff7a1a': -1, '#e5e4e2': -1 };
const clean = (s, n) => String(s == null ? '' : s).trim().slice(0, n);

function install(ctx) {
  const { db, save, low, sendTo, pushState, broadcast, online, TYPES, RARITIES, equip } = ctx;

  // ---------- veri ----------
  db.config = Object.assign({}, DEFAULT_CONFIG, db.config || {});
  db.log = db.log || []; db.promos = db.promos || {}; db.crates = db.crates || []; db.bundles = db.bundles || [];
  // ekonomi v2: RC sadece görevlerden — eski cömert ayarları bir kez düzelt
  if ((db.economyVersion || 1) < 2) {
    const c = db.config;
    Object.assign(c, { dailyReward: 0, rcPerMinute: 0, dailyPlayCap: 0, startRc: 0, inviteReward: 0, inviteeReward: 0, suspiciousRc: 150 });
    db.economyVersion = 2;
  }
  // ekonomi v3: çark ve rozetler kaldırıldı
  if ((db.economyVersion || 2) < 3) { db.config.dailyBonus = 1; delete db.config.wheel; delete db.badges; db.economyVersion = 3; }
  db.textChannels = db.textChannels || [
    { id: 'global', name: 'genel', desc: 'Herkesle sohbet' }, { id: 'yardim', name: 'yardım', desc: 'Soru sor, yardım al' },
    { id: 'ticaret', name: 'takas', desc: 'Kozmetik takası ve alışveriş' }, { id: 'duyuru', name: 'duyurular', desc: 'Sadece yetkililer yazabilir', readonly: true }
  ];
  db.voiceChannels = db.voiceChannels || [{ id: 'genel', name: 'Genel' }, { id: 'oyun', name: 'Oyun' }, { id: 'takilma', name: 'Takılma' }];
  db.skins = db.skins || {};
  ['dailyBonus', 'questRcScale', 'transferMinLevel', 'transferMinDays', 'transferFee', 'transferDailyCap'].forEach(k => { if (db.config[k] == null) db.config[k] = DEFAULT_CONFIG[k]; });
  db.trades = db.trades || []; db.groups = db.groups || {}; db.reports = db.reports || [];
  db.events = db.events || []; db.servers = db.servers || [{ name: 'RTFMC', address: 'play.rtfmc.net', featured: true }];
  db.activity = db.activity || []; db.shares = db.shares || {}; db.scheduled = db.scheduled || [];
  db.roles = db.roles || {};
  (db.extraAdmins || []).forEach(n => { if (!db.roles[n]) db.roles[n] = 'admin'; });

  function fixMore(u) {
    u.xp = u.xp || 0; u.playMinutes = u.playMinutes || 0; u.notifications = u.notifications || [];
    u.quests = u.quests || { day: '', week: '', d: {}, w: {}, claimed: [] };
    u.nameColor = u.nameColor || null; delete u.badge; delete u.badges; delete u.wheelDay;
    u.blocked = u.blocked || []; u.notes = u.notes || []; u.days = u.days || []; u.devices = u.devices || [];
    u.stats = u.stats || { play: u.playMinutes || 0, srvplay: 0, qdone: 0, bestStreak: 0 };
    u.streak = u.streak || { count: 0, last: '' }; u.achievements = u.achievements || []; u.rerolls = u.rerolls || 0;
    u.sent = u.sent || { day: '', amount: 0 };
    return u;
  }
  Object.values(db.users).forEach(fixMore);

  const roleOf = (n) => ctx.isOwner(n) ? 'owner' : (db.roles[low(n)] || null);
  const can = (n, perm) => { const r = roleOf(n); if (!r) return false; const p = ROLE_PERMS[r]; return p.includes('*') || p.includes(perm); };
  ctx.roleOf = roleOf; ctx.can = can;
  ctx.isAdmin = (n) => !!roleOf(n);

  function log(by, op, target, extra) {
    db.log.push(Object.assign({ time: Date.now(), by, op, target: target || null }, extra || {}));
    if (db.log.length > 3000) db.log.splice(0, db.log.length - 3000);
    save();
  }
  function notify(u, kind, text, extra) {
    if (!u) return;
    const n = Object.assign({ id: crypto.randomBytes(5).toString('hex'), time: Date.now(), kind, text, read: false }, extra || {});
    u.notifications.unshift(n); if (u.notifications.length > 60) u.notifications.length = 60;
    save();
    sendTo(u.name, { type: 'notify', notification: n });
  }
  function activity(name, text) {
    db.activity.push({ time: Date.now(), name, text }); if (db.activity.length > 400) db.activity.splice(0, db.activity.length - 400); save();
  }
  const adminsOnline = () => Object.keys(db.roles).concat(db.owner ? [db.owner] : []).filter(n => online.has(n));

  // RC hareketlerini kaydeden ve şüpheli hareketleri bildiren grant
  const recent = new Map();
  ctx.grant = function grant(u, amount, reason, by) {
    amount = Math.round(amount);
    u.rc = Math.max(0, Math.round(u.rc + amount));
    log(by || 'sistem', 'rc', u.name, { amount, reason, balance: u.rc });
    save();
    sendTo(u.name, { type: 'rc', rc: u.rc, delta: amount, reason });
    if (amount > 0 && (!by || !ctx.isAdmin(by)) && by !== 'sistem') {
      const k = low(u.name); const now = Date.now();
      const list = (recent.get(k) || []).filter(x => now - x.t < 3600000); list.push({ t: now, a: amount }); recent.set(k, list);
      const sum = list.reduce((a, x) => a + x.a, 0);
      if (sum >= db.config.suspiciousRc && !list.warned) {
        list.warned = true;
        adminsOnline().forEach(a => notify(db.users[a], 'alert', '⚠ Şüpheli hareket: ' + u.name + ' son 1 saatte ' + sum + ' RC kazandı.'));
        Object.keys(db.users).filter(n => ctx.isAdmin(n) && !online.has(n)).forEach(a => notify(db.users[a], 'alert', '⚠ Şüpheli hareket: ' + u.name + ' son 1 saatte ' + sum + ' RC kazandı.'));
      }
    }
  };
  ctx.notify = notify; ctx.log = log; ctx.activity = activity;

  // ---------- görevler / XP ----------
  const dayId = () => new Date().toISOString().slice(0, 10);
  const yesterday = () => new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  // kişiye ve güne göre sabit rastgele seçim
  function seeded(seed) { let h = crypto.createHash('sha256').update(seed).digest(); let i = 0; return () => { if (i >= 28) { h = crypto.createHash('sha256').update(h).digest(); i = 0; } const v = h.readUInt32BE(i) / 4294967296; i += 4; return v; }; }
  function draw(pool, n, rnd, exclude) { const left = pool.filter(x => !(exclude || []).includes(x.id)); const out = []; while (out.length < n && left.length) out.push(left.splice(Math.floor(rnd() * left.length), 1)[0]); return out; }
  const levelOf = (u) => levelFromXp(u.xp || 0).level;
  const dailyCount = (u) => levelOf(u) >= 10 ? 4 : 3;
  const freeRerolls = (u) => levelOf(u) >= 30 ? 2 : 1;
  function questState(u) {
    const d = dayId(), w = weekId();
    if (u.quests.day !== d) {
      u.quests.day = d; u.quests.d = {}; u.quests.claimed = (u.quests.claimed || []).filter(x => x.startsWith('w_'));
      u.quests.list = draw(QUEST_POOL, dailyCount(u), seeded(low(u.name) + '|' + d)).map(x => x.id); u.quests.rerolled = 0; u.quests.bonus = false; u.quests.notified = (u.quests.notified || []).filter(x => x.startsWith('w_'));
    }
    if (u.quests.week !== w) {
      u.quests.week = w; u.quests.w = {}; u.quests.claimed = (u.quests.claimed || []).filter(x => !x.startsWith('w_'));
      u.quests.wlist = draw(WEEKLY_POOL, 3, seeded(low(u.name) + '|w|' + w)).map(x => x.id); u.quests.notified = (u.quests.notified || []).filter(x => !x.startsWith('w_'));
    }
    if (u.quests.list && u.quests.list.some(id => !QUEST_POOL.find(x => x.id === id))) u.quests.list = null;
    if (u.quests.wlist && u.quests.wlist.some(id => !WEEKLY_POOL.find(x => x.id === id))) u.quests.wlist = null;
    if (!u.quests.list) u.quests.list = draw(QUEST_POOL, dailyCount(u), seeded(low(u.name) + '|' + d)).map(x => x.id);
    if (!u.quests.wlist) u.quests.wlist = draw(WEEKLY_POOL, 3, seeded(low(u.name) + '|w|' + w)).map(x => x.id);
    // 10. seviyeye gün içinde ulaşıldıysa 4. görevi ekle
    if (u.quests.list.length < dailyCount(u)) u.quests.list.push(...draw(QUEST_POOL, dailyCount(u) - u.quests.list.length, seeded(low(u.name) + '|x|' + d), u.quests.list).map(x => x.id));
    return u.quests;
  }
  const qRc = (rc) => Math.max(1, Math.round(rc * (db.config.questRcScale || 100) / 100));
  function giveLevelReward(u, lvl) {
    const r = LEVEL_REWARDS[lvl]; if (!r) return;
    if (r.rerolls) u.rerolls = (u.rerolls || 0) + r.rerolls;
    if (r.color) { u.ownedColors = u.ownedColors || []; if (!u.ownedColors.includes(r.color)) u.ownedColors.push(r.color); }
    notify(u, 'level', '🎁 Seviye ' + lvl + ' ödülü: ' + r.text);
  }
  function addXp(u, xp, boostable) {
    const before = levelFromXp(u.xp).level;
    const mult = boostable && u.boostUntil && u.boostUntil > Date.now() ? 2 : 1;
    u.xp += Math.max(0, Math.round(xp * mult));
    const after = levelFromXp(u.xp).level;
    for (let l = before + 1; l <= after; l++) giveLevelReward(u, l);
    if (after > before) { notify(u, 'level', '🎉 Seviye ' + after + ' oldun!'); activity(u.name, 'seviye ' + after + ' oldu'); }
    save();
  }
  // görev bitince bir kez haber ver (oyun içinde de bildirim olarak görünür)
  function notifyReady(u) {
    const q = u.quests; q.notified = q.notified || [];
    const ready = [];
    (q.list || []).forEach(id => { const d = QUEST_POOL.find(x => x.id === id); if (d && (q.d[d.stat] || 0) >= d.goal && !q.claimed.includes(id) && !q.notified.includes(id)) ready.push(d); });
    (q.wlist || []).forEach(id => { const d = WEEKLY_POOL.find(x => x.id === id); if (d && (q.w[d.stat] || 0) >= d.goal && !q.claimed.includes(id) && !q.notified.includes(id)) ready.push(d); });
    ready.forEach(d => { q.notified.push(d.id); notify(u, 'quest', '✅ Görev tamamlandı: ' + d.name + ' — ödülünü Ödüller sayfasından al (+' + qRc(d.rc) + ' RC)'); });
    u.achNotified = u.achNotified || [];
    ACHIEVEMENTS.forEach(a => { if (!u.achievements.includes(a.id) && !u.achNotified.includes(a.id) && achValue(u, a) >= a.goal) { u.achNotified.push(a.id); notify(u, 'quest', '🏆 Başarım hazır: ' + a.name + ' (+' + qRc(a.rc) + ' RC)'); } });
  }
  ctx.track = function track(u, stat, n) {
    if (!u || !(n > 0)) return;
    const q = questState(u);
    q.d[stat] = (q.d[stat] || 0) + n; q.w[stat] = (q.w[stat] || 0) + n;
    if (stat === 'play') {
      u.playMinutes += n; u.stats.play += n; addXp(u, n * db.config.xpPerMinute, true);
      if (q.d.play >= 60 && !q.d._active) { q.d._active = 1; q.w.activedays = (q.w.activedays || 0) + 1; }
    }
    if (stat === 'srvplay') u.stats.srvplay += n;
    notifyReady(u); save();
  };
  ctx.trackMax = function trackMax(u, stat, v) {
    if (!u) return; const q = questState(u);
    q.d[stat] = Math.max(q.d[stat] || 0, v); q.w[stat] = Math.max(q.w[stat] || 0, v); notifyReady(u); save();
  };
  ctx.trackDm = function trackDm(u, other) {
    if (!u) return; const q = questState(u); q.d._dm = q.d._dm || [];
    if (!q.d._dm.includes(low(other))) { q.d._dm.push(low(other)); q.d.dmpeople = q.d._dm.length; notifyReady(u); save(); }
  };

  // ---------- oyun oturumları (oynama süresi sunucuda doğrulanır) ----------
  const sessions = new Map();
  const featured = () => db.servers.filter(x => x.featured).map(x => low(x.address).replace(/:25565$/, ''));
  const isFeatured = (srv) => { if (!srv) return false; const a = low(srv).replace(/:25565$/, ''); return featured().some(f => a === f || a.endsWith('.' + f) || f.endsWith('.' + a)); };
  function srvFlush(u, s, now) { if (s.srvStart) { const min = Math.floor((now - s.srvStart) / 60000); if (min > 0) { ctx.track(u, 'srvplay', min); s.srvStart += min * 60000; } } }
  ctx.gameStatus = function gameStatus(u, text) {
    if (!u) return; const k = low(u.name), now = Date.now();
    const playing = /^Oynuyor/.test(text || ''); const sm = /sunucu: (\S+)/.exec(text || ''); const srv = sm ? sm[1] : null;
    let s = sessions.get(k);
    if (playing) {
      if (!s || s.ended) { s = { start: now, credited: 0, srv: null, srvStart: 0 }; sessions.set(k, s); }
      if (srv !== s.srv) { srvFlush(u, s, now); s.srv = srv; s.srvStart = isFeatured(srv) ? now : 0; }
    } else if (s && !s.ended) { srvFlush(u, s, now); s.srvStart = 0; s.srv = null; s.ended = now; }
  };
  ctx.creditPlay = function creditPlay(u, claimed) {
    const k = low(u.name), s = sessions.get(k), now = Date.now();
    if (!s) return 0;
    srvFlush(u, s, s.ended || now);
    const el = ((s.ended || now) - s.start) / 60000;
    const allowed = Math.max(0, Math.round(el) + (el >= 5 ? 1 : 0) - s.credited);
    const min = Math.max(0, Math.min(allowed, Math.trunc(Number(claimed) || 0), 600));
    s.credited += min;
    if (min > 0) { ctx.track(u, 'play', min); ctx.trackMax(u, 'longsess', s.credited); }
    if (s.ended) sessions.delete(k);
    return min;
  };
  setInterval(() => { // çökmüş/kapanmış oturumları ve sunucu sürelerini güncelle
    const now = Date.now();
    for (const [k, s] of sessions) { const u = db.users[k]; if (!u) { sessions.delete(k); continue; } if (s.ended && now - s.ended > 15 * 60000) sessions.delete(k); else if (!s.ended) srvFlush(u, s, now); }
  }, 60000).unref();

  // RC transferi kuralları (çoklu hesapla kasılmayı önler)
  ctx.transferCheck = function transferCheck(u, amount) {
    const c = db.config;
    if (levelOf(u) < c.transferMinLevel) return 'RC göndermek ve takas yapmak için en az ' + c.transferMinLevel + '. seviye olmalısın.';
    if (Date.now() - (u.created || 0) < c.transferMinDays * 86400000) return 'Hesabın en az ' + c.transferMinDays + ' günlük olmalı.';
    if (amount > 0) {
      if (u.sent.day !== dayId()) u.sent = { day: dayId(), amount: 0 };
      if (u.sent.amount + amount > c.transferDailyCap) return 'Günde en fazla ' + c.transferDailyCap + ' RC gönderebilirsin (bugün kalan: ' + Math.max(0, c.transferDailyCap - u.sent.amount) + ').';
    }
    return null;
  };
  ctx.transferInfo = (u) => { const r = ctx.transferCheck(u, 0); const left = u.sent.day === dayId() ? Math.max(0, db.config.transferDailyCap - u.sent.amount) : db.config.transferDailyCap; return { ok: !r, reason: r, fee: db.config.transferFee, left }; };
  ctx.transferFee = (amount) => Math.ceil(amount * (db.config.transferFee || 0) / 100);
  ctx.noteSent = (u, amount) => { if (u.sent.day !== dayId()) u.sent = { day: dayId(), amount: 0 }; u.sent.amount += amount; save(); };
  ctx.onHello = function onHello(u, info) {
    fixMore(u);
    const d = new Date().toISOString().slice(0, 10);
    if (!u.days.includes(d)) { u.days.push(d); if (u.days.length > 14) u.days.shift(); questState(u); u.quests.w.days = (u.quests.w.days || 0) + 1; }
    u.lastSeen = Date.now();
    // önceki seviyelerin RC dışı ödüllerini sessizce tamamla
    const lv = levelOf(u);
    Object.entries(LEVEL_REWARDS).forEach(([l, r]) => { if (Number(l) <= lv) { if (r.color) { u.ownedColors = u.ownedColors || []; if (!u.ownedColors.includes(r.color)) u.ownedColors.push(r.color); } } });
    if (info && info.device) {
      const dev = clean(info.device, 64);
      if (!u.devices.find(x => x.id === dev)) {
        if (u.devices.length) notify(u, 'security', '🔐 Hesabına yeni bir cihazdan girildi: ' + clean(info.deviceName || 'Bilinmeyen cihaz', 40));
        u.devices.push({ id: dev, name: clean(info.deviceName || 'Cihaz', 40), first: Date.now(), last: Date.now() });
      } else u.devices.find(x => x.id === dev).last = Date.now();
    }
    save();
  };

  // ---------- sohbet filtresi ----------
  const lastMsg = new Map();
  ctx.filterChat = function filterChat(u, channel, text, opts) {
    const now = Date.now(), key = low(u.name) + '|' + channel;
    if (u.muteUntil && u.muteUntil > now) return { error: 'Sohbette susturuldun (' + new Date(u.muteUntil).toLocaleString('tr-TR') + ' tarihine kadar).' };
    if (u.muteUntil && u.muteUntil <= now) { u.muted = false; u.muteUntil = null; save(); }
    if (!(opts && opts.edit) && ctx.isPublic(channel) && db.config.slowMode > 0 && !ctx.isAdmin(u.name)) {
      const l = lastMsg.get(key) || 0;
      if (now - l < db.config.slowMode * 1000) return { error: 'Yavaş mod açık: ' + Math.ceil((db.config.slowMode * 1000 - (now - l)) / 1000) + ' sn bekle.' };
    }
    lastMsg.set(key, now);
    let t = text;
    for (const w of db.config.badWords || []) {
      if (!w) continue;
      const re = new RegExp('(^|[^a-zçğıöşü])(' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?=$|[^a-zçğıöşü])', 'giu');
      t = t.replace(re, (m0, a, b) => a + '*'.repeat(b.length));
    }
    if (db.config.blockLinks && ctx.isPublic(channel) && !ctx.isAdmin(u.name) && /(https?:\/\/|www\.|discord\.gg)/i.test(t)) return { error: 'Genel sohbette link paylaşılamaz.' };
    if (!(opts && opts.edit)) ctx.track(u, 'chat', 1);
    return { text: t };
  };

  // ---------- profil görünümü ----------
  const itemView = (id) => { const it = db.shop.find(x => x.id === id); return it ? { id: it.id, type: it.type, name: it.name, rarity: it.rarity, hasImg: it.hasImg, v: it.v, color: it.color } : null; };
  ctx.extraStyle = (n) => {
    const u = db.users[low(n)]; if (!u) return {};
    const s = {};
    if (u.nameColor) s.color = u.nameColor;
    const r = roleOf(n); if (r) s.role = ROLE_NAME[r];
    const lv = levelFromXp(u.xp || 0).level; s.level = lv;
    if (u.group && db.groups[u.group]) s.tag = { text: db.groups[u.group].tag, color: db.groups[u.group].color };
    if (u.verified) s.verified = true;
    if (db.skins[low(n)]) { s.skin = db.skins[low(n)].v; if (db.skins[low(n)].slim) s.slim = true; }
    return s;
  };
  function publicProfile(n) {
    const u = db.users[low(n)]; if (!u) return null;
    const L = levelFromXp(u.xp);
    return {
      name: u.name, online: online.has(low(n)), level: L.level, xp: u.xp, playMinutes: u.playMinutes, created: u.created || 0, lastSeen: u.lastSeen || 0,
      achievements: u.achievements.length,
      equipped: Object.fromEntries(TYPES.map(t => [t, u.equipped[t] ? itemView(u.equipped[t]) : null])),
      owned: u.owned.length, friends: u.friends.length, rc: undefined,
      group: u.group && db.groups[u.group] ? { name: db.groups[u.group].name, tag: db.groups[u.group].tag, color: db.groups[u.group].color } : null,
      role: roleOf(n) ? ROLE_NAME[roleOf(n)] : null, verified: !!u.verified, style: ctx.style(n)
    };
  }
  function shopPrice(it) { return it.saleUntil && it.saleUntil > Date.now() && it.salePrice != null ? it.salePrice : it.price; }
  ctx.shopPrice = shopPrice;

  // ---------- zamanlanmış bildirimler ----------
  setInterval(() => {
    const now = Date.now(); let changed = false;
    db.scheduled = db.scheduled.filter(s => {
      if (s.at > now) return true;
      sendNotify(s.by, s.target, s.text); changed = true; return false;
    });
    if (changed) save();
  }, 15000).unref();
  function sendNotify(by, target, text) {
    let list = [];
    if (target === 'all') list = Object.values(db.users);
    else if (target === 'online') list = [...online.keys()].map(k => db.users[k]).filter(Boolean);
    else if (String(target).startsWith('group:')) { const g = db.groups[String(target).slice(6)]; list = g ? g.members.map(m => db.users[m]).filter(Boolean) : []; }
    else { const t = db.users[low(target)]; if (t) list = [t]; }
    list.forEach(u => notify(u, 'admin', '📢 ' + text, { by }));
    return list.length;
  }

  // ---------- metin kanalları ----------
  ctx.textChannels = () => db.textChannels;
  ctx.isPublic = (ch) => ch === 'global' || (typeof ch === 'string' && ch.startsWith('ch:') && db.textChannels.some(c => 'ch:' + c.id === ch));
  ctx.publicIds = () => db.textChannels.map(c => c.id === 'global' ? 'global' : 'ch:' + c.id);
  ctx.canPost = (name, ch) => { if (!ctx.isPublic(ch)) return true; const c = db.textChannels.find(x => (x.id === 'global' ? 'global' : 'ch:' + x.id) === ch); return !(c && c.readonly) || ctx.isAdmin(name); };

  // ---------- sesli sohbet (WebRTC sinyal aktarımı) ----------
  // odalar: v:<kanal> herkese açık, g:<grup> grup, c:<a>|<b> özel arama
  const rooms = new Map(); const inRoom = new Map(); const vflags = new Map(); const rings = new Map();
  const callId = (a, b) => { a = low(a); b = low(b); return 'c:' + (a < b ? a + '|' + b : b + '|' + a); };
  function roomAllowed(name, room, u) {
    if (room.startsWith('v:')) return db.voiceChannels.some(c => 'v:' + c.id === room);
    if (room.startsWith('g:')) return u.group && room === 'g:' + u.group;
    if (room.startsWith('c:')) { const ps = room.slice(2).split('|'); return ps.includes(low(name)) && ps.every(p => db.users[p]) && (u.friends.includes(ps.find(p => p !== low(name)))); }
    return false;
  }
  function voiceView(forName) {
    const u = db.users[low(forName)] || {};
    const view = {};
    for (const [id, set] of rooms) {
      const pub = id.startsWith('v:'), mine = set.has(low(forName)), grp = id.startsWith('g:') && u.group && id === 'g:' + u.group;
      if (pub || mine || grp) view[id] = [...set].map(n => ({ name: (db.users[n] || {}).name || n, ...(vflags.get(n) || {}) }));
    }
    return { type: 'voice_state', rooms: view, channels: db.voiceChannels, me: inRoom.get(low(forName)) || null };
  }
  function voicePush() { for (const n of online.keys()) sendTo(n, voiceView(n)); }
  function voiceLeave(name, silent) {
    const k = low(name), room = inRoom.get(k); if (!room) return;
    const set = rooms.get(room); if (set) { set.delete(k); set.forEach(n => sendTo(n, { type: 'voice_peer_left', name: (db.users[k] || {}).name || name })); if (!set.size) rooms.delete(room); }
    inRoom.delete(k); vflags.delete(k);
    // iki kişilik arama tek kişi kalınca biter
    if (room.startsWith('c:') && set && set.size === 1) { const other = [...set][0]; sendTo(other, { type: 'voice_ended', room }); voiceLeave(other, true); }
    if (!silent) voicePush();
  }
  ctx.voiceLeave = voiceLeave;
  ctx.voiceView = voiceView;
  setInterval(() => { // sesli sohbet dakikaları: odada en az 2 kişi varken ve kulaklık kapalı değilken sayılır
    for (const [, set] of rooms) { if (set.size < 2) continue; set.forEach(n => { const f = vflags.get(n) || {}; if (!f.deaf) ctx.track(db.users[n], 'voice', 1); }); }
  }, 60000).unref();
  ctx.voiceMessage = function voiceMessage(me, u, m, err) {
    const k = low(me);
    switch (m.type) {
      case 'voice_join': {
        const room = String(m.room || '');
        if (!roomAllowed(me, room, u)) return err('Bu ses kanalına giremezsin.');
        if (inRoom.get(k) === room) return;
        voiceLeave(me, true);
        if (!rooms.has(room)) rooms.set(room, new Set());
        const set = rooms.get(room);
        if (set.size >= 10) return err('Bu ses kanalı dolu (en fazla 10 kişi).');
        const peers = [...set].map(n => (db.users[n] || {}).name || n);
        set.add(k); inRoom.set(k, room); vflags.set(k, { muted: !!m.muted, deaf: !!m.deaf });
        sendTo(me, { type: 'voice_joined', room, peers });
        if (room.startsWith('c:')) rings.delete(room);
        voicePush(); return;
      }
      case 'voice_leave': {
        const room = inRoom.get(k);
        voiceLeave(me);
        if (room && room.startsWith('c:') && rings.has(room)) { const r = rings.get(room); rings.delete(room); sendTo(r.to, { type: 'voice_ring_cancel', from: me, room }); }
        return;
      }
      case 'voice_signal': {
        const t = low(m.to || ''); const room = inRoom.get(k);
        if (!room || inRoom.get(t) !== room) return;
        const data = m.data && typeof m.data === 'object' ? m.data : null; if (!data) return;
        if (JSON.stringify(data).length > 20000) return;
        sendTo(t, { type: 'voice_signal', from: me, data }); return;
      }
      case 'voice_flags': {
        if (!inRoom.has(k)) return;
        vflags.set(k, { muted: !!m.muted, deaf: !!m.deaf }); voicePush(); return;
      }
      case 'voice_call': {
        const t = db.users[low(m.to || '')];
        if (!t || !u.friends.includes(low(t.name))) return err('Sadece arkadaşlarını arayabilirsin.');
        if ((t.blocked || []).includes(k)) return err('Bu kişi seni engellemiş.');
        if (!online.has(low(t.name))) return err(t.name + ' şu an çevrimiçi değil.');
        const room = callId(me, t.name);
        rings.set(room, { from: me, to: t.name, at: Date.now() });
        sendTo(t.name, { type: 'voice_ring', from: me, room });
        setTimeout(() => { const r = rings.get(room); if (r && r.at && Date.now() - r.at >= 29000) { rings.delete(room); sendTo(t.name, { type: 'voice_ring_cancel', from: me, room }); sendTo(me, { type: 'voice_missed', name: t.name }); if (!online.has(low(t.name)) || inRoom.get(low(t.name)) !== room) notify(t, 'message', '📞 ' + me + ' seni aradı.'); } }, 30000).unref();
        return;
      }
      case 'voice_decline': {
        const room = callId(me, m.from || ''); if (!rings.has(room)) return;
        rings.delete(room); sendTo(m.from, { type: 'voice_declined', name: me });
        return;
      }
    }
  };

  // ---------- RTF skinleri (her hesap türü için; oyunda RTF modu olanlara görünür) ----------
  ctx.skinOf = (name) => db.skins[low(name)] || null;
  // ---------- RPC ----------
  const ops = {};
  const need = (cond, msg) => { if (!cond) throw new Error(msg); };
  const U = (n) => db.users[low(n || '')];

  // ===== kullanıcı =====
  const withProg = (src, def, claimed) => { const v = src[def.stat] || 0; return { id: def.id, name: def.name, goal: def.goal, rc: qRc(def.rc), xp: def.xp, diff: DIFF[def.diff], level: def.diff, progress: Math.min(def.goal, v), claimed: claimed.includes(def.id) }; };
  const achValue = (u, a) => a.from === 'level' ? levelOf(u) : (u.stats[a.from] || 0);
  ops.overview = (me, u) => {
    const q = questState(u); const L = levelFromXp(u.xp);
    const quests = q.list.map(id => QUEST_POOL.find(x => x.id === id)).filter(Boolean).map(d => withProg(q.d, d, q.claimed));
    const weekly = q.wlist.map(id => WEEKLY_POOL.find(x => x.id === id)).filter(Boolean).map(d => withProg(q.w, d, q.claimed));
    const achievements = ACHIEVEMENTS.map(a => ({ id: a.id, name: a.name, goal: a.goal, rc: qRc(a.rc), diff: DIFF[a.diff], level: a.diff, progress: Math.min(a.goal, achValue(u, a)), claimed: u.achievements.includes(a.id), unit: ['play', 'srvplay'].includes(a.from) ? 'min' : '' }));
    const today = dayId();
    const nextReward = Object.keys(LEVEL_REWARDS).map(Number).filter(l => l > L.level).sort((a, b) => a - b)[0];
    const streakAlive = u.streak.last === today || u.streak.last === yesterday();
    return {
      level: L.level, xp: u.xp, into: L.into, need: L.need, playMinutes: u.playMinutes, rc: u.rc,
      quests, weekly, achievements,
      rerolls: Math.max(0, freeRerolls(u) - (q.rerolled || 0)) + u.rerolls, bonusDone: !!q.bonus, dailyBonus: db.config.dailyBonus + streakBonus(u.streak.count + (u.streak.last === today ? 0 : 1)),
      streak: streakAlive ? u.streak.count : 0, bestStreak: u.stats.bestStreak, boostUntil: u.boostUntil && u.boostUntil > Date.now() ? u.boostUntil : 0,
      nextReward: nextReward ? { level: nextReward, text: LEVEL_REWARDS[nextReward].text } : null,
      transfer: { minLevel: db.config.transferMinLevel, minDays: db.config.transferMinDays, fee: db.config.transferFee, cap: db.config.transferDailyCap, ok: !ctx.transferCheck(u, 0) },
      unread: u.notifications.filter(n => !n.read).length, nameColor: u.nameColor,
      inviteCode: u.name, invited: !!u.invitedBy, inviteCount: Object.values(db.users).filter(x => low(x.invitedBy || '') === low(u.name)).length,
      canInvite: !u.invitedBy && Date.now() - (u.created || 0) < 7 * 86400000, verified: !!u.verified,
      devices: u.devices, role: roleOf(me) ? ROLE_NAME[roleOf(me)] : null, perms: roleOf(me) ? ROLE_PERMS[roleOf(me)] : []
    };
  };
  const streakBonus = (n) => Math.min(3, Math.floor(n / 5));
  ops.quest_reroll = (me, u, a) => {
    const q = questState(u); const i = q.list.indexOf(a.id);
    need(i >= 0, 'Görev bulunamadı.'); need(!q.claimed.includes(a.id), 'Tamamlanmış görev yenilenemez.');
    const def = QUEST_POOL.find(x => x.id === a.id); need((q.d[def.stat] || 0) < def.goal, 'Tamamlanmış görev yenilenemez.');
    const free = (q.rerolled || 0) < freeRerolls(u);
    need(free || u.rerolls > 0, 'Yenileme hakkın kalmadı.');
    const cand = QUEST_POOL.filter(x => !q.list.includes(x.id) && (q.d[x.stat] || 0) < x.goal);
    need(cand.length, 'Şu an değiştirilecek başka görev yok.');
    q.list[i] = cand[Math.floor(Math.random() * cand.length)].id;
    if (free) q.rerolled = (q.rerolled || 0) + 1; else u.rerolls--;
    save(); return ops.overview(me, u);
  };
  ops.quest_claim = (me, u, a) => {
    const q = questState(u);
    const ach = ACHIEVEMENTS.find(x => x.id === a.id);
    if (ach) {
      need(!u.achievements.includes(ach.id), 'Bu ödülü zaten aldın.'); need(achValue(u, ach) >= ach.goal, 'Başarım henüz tamamlanmadı.');
      u.achievements.push(ach.id); ctx.grant(u, qRc(ach.rc), 'Başarım: ' + ach.name, 'sistem'); notify(u, 'quest', '🏆 Başarım açıldı: ' + ach.name); activity(u.name, '"' + ach.name + '" başarımını açtı');
      save(); return ops.overview(me, u);
    }
    const daily = q.list.includes(a.id) && QUEST_POOL.find(x => x.id === a.id);
    const def = daily || (q.wlist.includes(a.id) && WEEKLY_POOL.find(x => x.id === a.id));
    need(def, 'Görev bulunamadı.');
    need(!q.claimed.includes(def.id), 'Bu ödülü zaten aldın.');
    const prog = (daily ? q.d : q.w)[def.stat] || 0;
    need(prog >= def.goal, 'Görev henüz tamamlanmadı.');
    q.claimed.push(def.id); ctx.grant(u, qRc(def.rc), 'Görev: ' + def.name, 'sistem'); addXp(u, def.xp);
    if (daily) {
      q.w.qdone = (q.w.qdone || 0) + 1; u.stats.qdone++;
      if (!q.bonus && q.list.every(id => q.claimed.includes(id))) {
        q.bonus = true;
        const today = dayId();
        u.streak = { count: u.streak.last === yesterday() ? u.streak.count + 1 : u.streak.last === today ? u.streak.count : 1, last: today };
        u.stats.bestStreak = Math.max(u.stats.bestStreak, u.streak.count);
        const bonus = db.config.dailyBonus + streakBonus(u.streak.count);
        if (bonus > 0) ctx.grant(u, bonus, 'Günün tüm görevleri (seri: ' + u.streak.count + ')', 'sistem');
        notify(u, 'quest', '🔥 Bugünün tüm görevlerini bitirdin! Seri: ' + u.streak.count + ' gün · +' + bonus + ' RC');
        if (u.streak.count > 0 && u.streak.count % 7 === 0) { u.rerolls += 1; notify(u, 'quest', '🔥 ' + u.streak.count + ' günlük seri! +1 görev yenileme hakkı'); }
      }
    } else q.w.qdone = q.w.qdone || 0;
    save();
    return ops.overview(me, u);
  };
  ops.notif_list = (me, u) => u.notifications;
  ops.notif_read = (me, u, a) => { u.notifications.forEach(n => { if (a.all || (a.ids || []).includes(n.id)) n.read = true; }); save(); return u.notifications; };
  ops.notif_clear = (me, u) => { u.notifications = []; save(); return []; };
  ops.leaderboard = (me, u, a) => {
    const kind = ['play', 'rc', 'level'].includes(a.kind) ? a.kind : 'play';
    const val = (x) => kind === 'play' ? x.playMinutes || 0 : kind === 'rc' ? x.rc : x.xp || 0;
    return Object.values(db.users).filter(x => !x.banned).sort((x, y) => val(y) - val(x)).slice(0, 25)
      .map((x, i) => ({ rank: i + 1, name: x.name, value: kind === 'level' ? levelFromXp(x.xp || 0).level : val(x), style: ctx.style(x.name), online: online.has(low(x.name)) }));
  };
  ops.promo_redeem = (me, u, a) => {
    const code = clean(a.code, 32).toUpperCase(); const p = db.promos[code];
    need(p, 'Geçersiz kod.');
    need(!p.expires || p.expires > Date.now(), 'Bu kodun süresi dolmuş.');
    need(!p.max || p.usedBy.length < p.max, 'Bu kodun kullanım hakkı bitmiş.');
    need(!p.usedBy.includes(low(me)), 'Bu kodu zaten kullandın.');
    p.usedBy.push(low(me));
    const got = [];
    if (p.rc) { ctx.grant(u, p.rc, 'Promosyon kodu: ' + code, 'sistem'); got.push(p.rc + ' RC'); }
    if (p.item) { const it = db.shop.find(x => x.id === p.item); if (it && !u.owned.includes(it.id)) { u.owned.push(it.id); got.push(it.name); } }
    save(); pushState(me); log(me, 'promo_use', null, { code });
    return { got: got.join(' + ') || 'ödül' };
  };
  ops.invite_redeem = (me, u, a) => {
    need(!u.invitedBy, 'Zaten bir davet kodu kullandın.');
    need(Date.now() - (u.created || 0) < 7 * 86400000, 'Davet kodu sadece ilk 7 gün içinde kullanılabilir.');
    const inv = U(a.code); need(inv && low(inv.name) !== low(me), 'Geçersiz davet kodu.');
    need(low(inv.invitedBy || '') !== low(me), 'Seni davet eden kişinin kodunu kullanamazsın.');
    need(low(inv.name) !== low(me) && (inv.devices || []).every(d => !(u.devices || []).some(x => x.id === d.id)), 'Kendi kendini davet edemezsin.');
    u.invitedBy = inv.name;
    addXp(u, 150); addXp(inv, 250);
    if (db.config.inviteeReward) ctx.grant(u, db.config.inviteeReward, inv.name + ' davetiyle katıldın', 'sistem');
    if (db.config.inviteReward) ctx.grant(inv, db.config.inviteReward, me + ' davetinle katıldı', 'sistem');
    notify(inv, 'invite', '🎉 ' + me + ' davet kodunla katıldı! +250 XP');

    save(); return { ok: true };
  };
  ops.profile_get = (me, u, a) => { const p = publicProfile(a.name); need(p, 'Oyuncu bulunamadı.'); return p; };
  ops.activity = (me, u) => {
    const set = new Set(u.friends.concat([low(me)]));
    return db.activity.filter(x => set.has(low(x.name))).slice(-40).reverse();
  };
  ops.color_set = (me, u, a) => {
    const COLORS = NAME_COLORS;
    if (!a.color) { u.nameColor = null; save(); pushState(me); return { ok: true }; }
    need(COLORS[a.color] != null, 'Geçersiz renk.');
    u.ownedColors = u.ownedColors || [];
    if (!u.ownedColors.includes(a.color)) { need(COLORS[a.color] >= 0, 'Bu renk bir seviye ödülü.'); need(u.rc >= COLORS[a.color], 'Yeterli RC yok.'); u.ownedColors.push(a.color); ctx.grant(u, -COLORS[a.color], 'İsim rengi', 'sistem'); }
    u.nameColor = a.color; save(); pushState(me); return { ok: true, owned: u.ownedColors };
  };
  ops.colors = (me, u) => ({ owned: u.ownedColors || [], current: u.nameColor, prices: NAME_COLORS, locked: { '#2bd4c4': '15. seviye', '#ff7a1a': '25. seviye', '#e5e4e2': '40. seviye' } });

  // mağaza: kasalar, paketler
  ops.store_extra = () => ({
    crates: db.crates.map(c => ({ ...c, items: c.items.map(i => ({ ...itemView(i.id), weight: i.weight })).filter(x => x.id) })),
    bundles: db.bundles.map(b => ({ ...b, items: b.items.map(itemView).filter(Boolean) }))
  });
  ops.crate_open = (me, u, a) => {
    const c = db.crates.find(x => x.id === a.id); need(c, 'Kasa bulunamadı.');
    need(u.rc >= c.price, 'Yeterli RC yok.');
    const pool = c.items.map(i => ({ ...i, it: db.shop.find(x => x.id === i.id) })).filter(i => i.it);
    need(pool.length, 'Bu kasa boş.');
    pool.forEach(p => { if (!p.weight) p.weight = db.config.rarityWeights[p.it.rarity] || 10; });
    const win = pick(pool, 'weight');
    ctx.grant(u, -c.price, 'Kasa: ' + c.name, 'sistem');
    let dup = false, refund = 0;
    if (u.owned.includes(win.it.id)) { dup = true; refund = Math.round(c.price * 0.4); ctx.grant(u, refund, 'Kasa: tekrar çıkan kozmetik iadesi', 'sistem'); }
    else { u.owned.push(win.it.id); if (win.it.rarity === 'legendary') { activity(me, 'kasadan efsanevi "' + win.it.name + '" çıkardı!'); broadcast({ type: 'announce', text: '✨ ' + me + ' kasadan efsanevi "' + win.it.name + '" çıkardı!' }); } }
    ctx.track(u, 'crate', 1); save(); pushState(me);
    return { item: itemView(win.it.id), dup, refund, pool: pool.map(p => itemView(p.it.id)) };
  };
  ops.bundle_buy = (me, u, a) => {
    const b = db.bundles.find(x => x.id === a.id); need(b, 'Paket bulunamadı.');
    const missing = b.items.filter(id => !u.owned.includes(id) && db.shop.find(x => x.id === id));
    need(missing.length, 'Bu paketteki her şey zaten sende.');
    need(u.rc >= b.price, 'Yeterli RC yok.');
    u.owned.push(...missing); ctx.grant(u, -b.price, 'Paket: ' + b.name, 'sistem'); save(); pushState(me);
    return { added: missing.length };
  };

  // takas
  ops.trade_offer = (me, u, a) => {
    const t = U(a.to); need(t && u.friends.includes(low(t.name)), 'Sadece arkadaşlarınla takas yapabilirsin.');
    const give = (a.give || []).filter(id => u.owned.includes(id)).slice(0, 8), want = (a.want || []).filter(id => t.owned.includes(id)).slice(0, 8);
    const rc = Math.max(0, Math.trunc(Number(a.rc) || 0));
    need(give.length || want.length || rc, 'Takasa bir şey ekle.');
    need(rc <= u.rc, 'Yeterli RC yok.');
    const terr = ctx.transferCheck(u, rc); need(!terr, terr);
    need(!ctx.transferCheck(t, 0), t.name + ' henüz takas yapamıyor (' + db.config.transferMinLevel + '. seviye ve ' + db.config.transferMinDays + ' günlük hesap gerekli).');
    const tr = { id: crypto.randomBytes(5).toString('hex'), from: u.name, to: t.name, give, want, rc, state: 'open', time: Date.now() };
    db.trades.push(tr); save();
    notify(t, 'trade', '🔁 ' + me + ' sana takas teklifi gönderdi.', { trade: tr.id });
    return tr;
  };
  ops.trade_list = (me) => db.trades.filter(x => (low(x.from) === low(me) || low(x.to) === low(me)) && x.state === 'open')
    .map(x => ({ ...x, giveItems: x.give.map(itemView), wantItems: x.want.map(itemView) }));
  ops.trade_respond = (me, u, a) => {
    const tr = db.trades.find(x => x.id === a.id && x.state === 'open'); need(tr, 'Teklif bulunamadı.');
    if (a.cancel) { need(low(tr.from) === low(me), 'Bu teklif senin değil.'); tr.state = 'cancelled'; save(); return { ok: true }; }
    need(low(tr.to) === low(me), 'Bu teklif sana değil.');
    const f = U(tr.from);
    if (!a.accept) { tr.state = 'declined'; save(); notify(f, 'trade', me + ' takas teklifini reddetti.'); return { ok: true }; }
    need(tr.give.every(id => f.owned.includes(id)) && tr.want.every(id => u.owned.includes(id)) && f.rc >= tr.rc, 'Takas artık geçerli değil.');
    tr.give.forEach(id => { f.owned = f.owned.filter(x => x !== id); TYPES.forEach(t => { if (f.equipped[t] === id) f.equipped[t] = null; }); if (!u.owned.includes(id)) u.owned.push(id); });
    tr.want.forEach(id => { u.owned = u.owned.filter(x => x !== id); TYPES.forEach(t => { if (u.equipped[t] === id) u.equipped[t] = null; }); if (!f.owned.includes(id)) f.owned.push(id); });
    if (tr.rc) { const ferr = ctx.transferCheck(f, tr.rc); need(!ferr, 'Takas artık geçerli değil: ' + ferr); const fee = ctx.transferFee(tr.rc); ctx.grant(f, -tr.rc, 'Takas: ' + me, f.name); ctx.grant(u, tr.rc - fee, 'Takas: ' + f.name + (fee ? ' (' + fee + ' RC kesinti)' : ''), f.name); ctx.noteSent(f, tr.rc); }
    tr.state = 'done'; save(); pushState(me); pushState(f.name);
    notify(f, 'trade', '✅ ' + me + ' takas teklifini kabul etti.'); log(me, 'trade', f.name, { give: tr.give, want: tr.want, rc: tr.rc });
    return { ok: true };
  };

  // gruplar
  const groupView = (g) => g && ({ id: g.id, name: g.name, tag: g.tag, color: g.color, owner: g.owner, members: g.members.map(m => ({ name: (U(m) || {}).name || m, online: online.has(m), owner: m === low(g.owner) })), invites: g.invites || [] });
  ops.group_get = (me, u) => ({ group: u.group ? groupView(db.groups[u.group]) : null, invites: Object.values(db.groups).filter(g => (g.invites || []).includes(low(me))).map(g => ({ id: g.id, name: g.name, tag: g.tag, color: g.color })) });
  ops.group_create = (me, u, a) => {
    need(!u.group, 'Önce mevcut grubundan ayrıl.');
    const name = clean(a.name, 24), tag = clean(a.tag, 5).toUpperCase();
    need(name.length >= 3 && /^[A-Z0-9]{2,5}$/.test(tag), 'İsim en az 3 karakter, etiket 2-5 harf/rakam olmalı.');
    need(!Object.values(db.groups).some(g => g.tag === tag), 'Bu etiket kullanılıyor.');
    const id = crypto.randomBytes(4).toString('hex');
    db.groups[id] = { id, name, tag, color: /^#[0-9a-f]{6}$/i.test(a.color || '') ? a.color : '#3e9bff', owner: me, members: [low(me)], invites: [], created: Date.now() };
    u.group = id; save(); activity(me, '"' + name + '" grubunu kurdu'); pushState(me);
    return ops.group_get(me, u);
  };
  ops.group_invite = (me, u, a) => {
    const g = db.groups[u.group]; need(g && low(g.owner) === low(me), 'Sadece grup kurucusu davet edebilir.');
    const t = U(a.name); need(t, 'Oyuncu bulunamadı.'); need(!t.group, t.name + ' zaten bir grupta.');
    g.invites = g.invites || []; if (!g.invites.includes(low(t.name))) g.invites.push(low(t.name));
    save(); notify(t, 'group', '👥 ' + me + ' seni "' + g.name + '" grubuna davet etti.'); return ops.group_get(me, u);
  };
  ops.group_join = (me, u, a) => {
    const g = db.groups[a.id]; need(g && (g.invites || []).includes(low(me)), 'Davet bulunamadı.'); need(!u.group, 'Önce mevcut grubundan ayrıl.');
    g.invites = g.invites.filter(x => x !== low(me)); g.members.push(low(me)); u.group = g.id; save();
    g.members.forEach(m => pushState(m)); return ops.group_get(me, u);
  };
  ops.group_leave = (me, u) => {
    const g = db.groups[u.group]; need(g, 'Bir grupta değilsin.');
    g.members = g.members.filter(x => x !== low(me)); u.group = null;
    if (!g.members.length) delete db.groups[g.id]; else if (low(g.owner) === low(me)) g.owner = (U(g.members[0]) || {}).name || g.members[0];
    save(); pushState(me); (g.members || []).forEach(m => pushState(m)); return ops.group_get(me, u);
  };
  ops.group_kick = (me, u, a) => {
    const g = db.groups[u.group]; need(g && low(g.owner) === low(me), 'Sadece grup kurucusu çıkarabilir.');
    const t = U(a.name); need(t && t.group === g.id && low(t.name) !== low(me), 'Üye bulunamadı.');
    g.members = g.members.filter(x => x !== low(t.name)); t.group = null; save(); pushState(t.name); return ops.group_get(me, u);
  };

  // engelle / şikâyet
  ops.block = (me, u, a) => { const t = low(a.name || ''); u.blocked = u.blocked.filter(x => x !== t); if (a.on) u.blocked.push(t); save(); pushState(me); return u.blocked; };
  ops.report = (me, u, a) => {
    const t = U(a.name); need(t, 'Oyuncu bulunamadı.');
    const msg = a.msg && db.channels[a.channel] ? db.channels[a.channel].find(x => x.id === a.msg) : null;
    db.reports.push({ id: crypto.randomBytes(4).toString('hex'), by: me, target: t.name, reason: clean(a.reason, 300), message: msg ? msg.text : null, time: Date.now(), state: 'open' });
    save(); Object.keys(db.users).filter(n => can(n, 'reports')).forEach(n => notify(db.users[n], 'report', '🚩 Yeni şikâyet: ' + t.name));
    return { ok: true };
  };
  ops.events = () => db.events.filter(e => e.time > Date.now() - 86400000).sort((a, b) => a.time - b.time);
  ops.servers = () => db.servers;
  ops.share_put = (me, u, a) => {
    const data = a.data; need(data && typeof data === 'object', 'Profil verisi yok.');
    const s = JSON.stringify(data); need(s.length < 200000, 'Profil çok büyük.');
    let code; do { code = 'RTF-' + crypto.randomBytes(3).toString('hex').toUpperCase(); } while (db.shares[code]);
    db.shares[code] = { data, by: me, time: Date.now() }; save(); return { code };
  };
  ops.share_get = (me, u, a) => { const s = db.shares[clean(a.code, 20).toUpperCase()]; need(s, 'Kod bulunamadı.'); return s; };
  ops.devices = (me, u) => u.devices;
  ops.device_remove = (me, u, a) => { u.devices = u.devices.filter(d => d.id !== a.id); if (a.all) { u.devices = []; u.key = null; } save(); return u.devices; };

  // Microsoft hesabı doğrulama (K1): launcher Mojang'a "join" yapar, sunucu hasJoined ile kontrol eder
  ops.verify_start = (me, u) => { u.verifyId = crypto.randomBytes(10).toString('hex'); save(); return { serverId: u.verifyId }; };
  ops.verify_check = (me, u) => new Promise((resolve, reject) => {
    need(u.verifyId, 'Önce doğrulama başlat.');
    const url = 'https://sessionserver.mojang.com/session/minecraft/hasJoined?username=' + encodeURIComponent(me) + '&serverId=' + u.verifyId;
    https.get(url, { timeout: 8000 }, (r) => {
      let b = ''; r.on('data', c => b += c); r.on('end', () => {
        try { const j = JSON.parse(b); if (j && low(j.name) === low(me)) { u.verified = true; u.verifyId = null; save(); pushState(me); return resolve({ verified: true }); } } catch {}
        reject(new Error('Microsoft doğrulaması başarısız.'));
      });
    }).on('error', () => reject(new Error('Mojang sunucusuna ulaşılamadı.')));
  });

  // ===== admin =====
  const A = (perm, fn) => (me, u, a) => { need(can(me, perm), 'Bu işlem için yetkin yok.'); return fn(me, u, a || {}); };
  ops.adm_overview = A('users', () => {
    const users = Object.values(db.users); const day = Date.now() - 86400000;
    const sales = {}; db.log.filter(l => l.op === 'rc' && /satın alındı$/.test(l.reason || '')).forEach(l => { const n = l.reason.replace(/ satın alındı$/, ''); sales[n] = (sales[n] || 0) + 1; });
    const owners = {}; users.forEach(x => x.owned.forEach(id => owners[id] = (owners[id] || 0) + 1));
    const days = []; for (let i = 6; i >= 0; i--) { const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10); days.push({ day: d, count: users.filter(x => (x.days || []).includes(d)).length }); }
    return {
      total: users.length, online: online.size, today: users.filter(x => (x.lastSeen || 0) > day).length,
      newToday: users.filter(x => (x.created || 0) > day).length, rcTotal: users.reduce((a, x) => a + x.rc, 0),
      playTotal: users.reduce((a, x) => a + (x.playMinutes || 0), 0), banned: users.filter(x => x.banned).length,
      reportsOpen: db.reports.filter(r => r.state === 'open').length, days,
      topItems: db.shop.map(it => ({ name: it.name, rarity: it.rarity, owners: owners[it.id] || 0 })).sort((a, b) => b.owners - a.owners).slice(0, 6),
      rcFlow: (() => { let inn = 0, out = 0; db.log.filter(l => l.op === 'rc' && l.time > Date.now() - 7 * 86400000).forEach(l => l.amount > 0 ? inn += l.amount : out -= l.amount); return { in: inn, out }; })()
    };
  });
  ops.adm_users = A('users', () => Object.values(db.users).map(x => ({
    name: x.name, online: online.has(low(x.name)), rc: x.rc, banned: !!x.banned, banUntil: x.banUntil || null, muted: !!(x.muted || (x.muteUntil && x.muteUntil > Date.now())), muteUntil: x.muteUntil || null,
    role: roleOf(x.name), level: levelFromXp(x.xp || 0).level, playMinutes: x.playMinutes || 0, lastSeen: x.lastSeen || 0, created: x.created || 0, friends: x.friends.length, verified: !!x.verified, owned: x.owned.length
  })));
  ops.adm_user = A('users', (me, u, a) => {
    const t = U(a.name); need(t, 'Oyuncu bulunamadı.');
    return { ...publicProfile(t.name), rc: t.rc, banned: !!t.banned, banReason: t.banReason || '', banUntil: t.banUntil || null, muteUntil: t.muteUntil || null, muted: !!t.muted,
      ownedItems: t.owned.map(itemView).filter(Boolean), notes: t.notes, devices: t.devices.length, invitedBy: t.invitedBy || null,
      log: db.log.filter(l => low(l.target || '') === low(t.name) || low(l.by) === low(t.name)).slice(-60).reverse(), roleKey: roleOf(t.name) };
  });
  ops.adm_note = A('notes', (me, u, a) => { const t = U(a.name); need(t, 'Oyuncu bulunamadı.'); t.notes.push({ by: me, text: clean(a.text, 300), time: Date.now() }); save(); return t.notes; });
  ops.adm_rc = A('rc', (me, u, a) => {
    const amount = Math.trunc(Number(a.amount)); need(amount && Math.abs(amount) <= 1000000, 'Geçerli bir miktar gir.');
    const reason = clean(a.reason, 120) || (amount > 0 ? 'Admin hediyesi' : 'Admin düzeltmesi');
    let list = [];
    if (a.target === 'all') list = Object.values(db.users);
    else if (a.target === 'online') list = [...online.keys()].map(k => db.users[k]).filter(Boolean);
    else list = (Array.isArray(a.names) ? a.names : [a.name]).map(U).filter(Boolean);
    need(list.length, 'Kimseyi seçmedin.');
    list.forEach(t => {
      ctx.grant(t, amount, reason, me);
      notify(t, 'rc', (amount > 0 ? '💰 ' + me + ' sana ' + amount + ' RC gönderdi' : '➖ Hesabından ' + (-amount) + ' RC düşüldü') + (reason ? ': ' + reason : ''));
      pushState(t.name);
    });
    log(me, 'adm_rc', a.target === 'all' || a.target === 'online' ? a.target : list.map(x => x.name).join(', '), { amount, reason, count: list.length });
    return { count: list.length };
  });
  ops.adm_log = A('log', (me, u, a) => {
    let l = db.log; if (a.kind === 'rc') l = l.filter(x => x.op === 'rc'); else if (a.kind === 'admin') l = l.filter(x => x.op !== 'rc');
    if (a.q) { const q = low(a.q); l = l.filter(x => low(x.by).includes(q) || low(x.target || '').includes(q) || low(x.reason || '').includes(q)); }
    return l.slice(-300).reverse();
  });
  ops.adm_config = A('config', (me, u, a) => {
    if (a.set) {
      const c = a.set, d = db.config;
      ['dailyReward', 'rcPerMinute', 'dailyPlayCap', 'startRc', 'xpPerMinute', 'inviteReward', 'inviteeReward', 'slowMode', 'suspiciousRc', 'dailyBonus', 'questRcScale', 'transferMinLevel', 'transferMinDays', 'transferFee', 'transferDailyCap'].forEach(k => { if (c[k] != null && isFinite(c[k])) d[k] = Math.max(0, Math.trunc(Number(c[k]))); });
      if (Array.isArray(c.badWords)) d.badWords = c.badWords.map(w => clean(w, 30).toLowerCase()).filter(Boolean).slice(0, 300);
      if (c.blockLinks != null) d.blockLinks = !!c.blockLinks;
      if (c.rarityWeights) RARITIES.forEach(r => { if (c.rarityWeights[r] != null) d.rarityWeights[r] = Math.max(0, Number(c.rarityWeights[r]) || 0); });
      if (Array.isArray(c.cheatMods)) d.cheatMods = c.cheatMods.map(x => clean(x, 60).toLowerCase()).filter(Boolean);
      save(); log(me, 'config', null, {});
    }
    return db.config;
  });
  ops.adm_economy = A('config', () => {
    const top = (pool, n) => pool.map(x => qRc(x.rc)).sort((a, b) => b - a).slice(0, n).reduce((a, x) => a + x, 0);
    const dayMax = top(QUEST_POOL, 4) + db.config.dailyBonus + 5;
    const since = Date.now() - 7 * 86400000; let made = 0, spent = 0;
    db.log.forEach(x => { if (x.op === 'rc' && x.time > since) { if (x.amount > 0 && x.by === 'sistem') made += x.amount; if (x.amount < 0) spent -= x.amount; } });
    const avg = (pool) => pool.reduce((a, x) => a + qRc(x.rc), 0) / pool.length;
    return { dayTypical: Math.round(avg(QUEST_POOL) * 3 + db.config.dailyBonus), dayMax, weekMax: dayMax * 7 + top(WEEKLY_POOL, 3), made7: made, spent7: spent,
      quests: QUEST_POOL.map(x => ({ name: x.name, rc: qRc(x.rc), diff: DIFF[x.diff] })), weekly: WEEKLY_POOL.map(x => ({ name: x.name, rc: qRc(x.rc), diff: DIFF[x.diff] })) };
  });
  ops.adm_gift = A('gift', (me, u, a) => {
    const t = U(a.name); const it = db.shop.find(x => x.id === a.id); need(t && it, 'Oyuncu ya da kozmetik bulunamadı.');
    if (a.remove) { t.owned = t.owned.filter(x => x !== it.id); TYPES.forEach(s => { if (t.equipped[s] === it.id) t.equipped[s] = null; }); }
    else { need(!t.owned.includes(it.id), 'Bu kozmetik zaten onda.'); t.owned.push(it.id); notify(t, 'gift', '🎁 Yönetimden hediye: ' + it.name); }
    save(); pushState(t.name); log(me, a.remove ? 'gift_remove' : 'gift', t.name, { item: it.name }); return { ok: true };
  });
  ops.adm_promo = A('promo', (me, u, a) => {
    if (a.save) {
      const code = clean(a.save.code, 32).toUpperCase().replace(/[^A-Z0-9_-]/g, ''); need(code.length >= 3, 'Kod en az 3 karakter olmalı.');
      const old = db.promos[code];
      db.promos[code] = { code, rc: Math.max(0, Math.trunc(Number(a.save.rc) || 0)), item: a.save.item || null, max: Math.max(0, Math.trunc(Number(a.save.max) || 0)),
        expires: a.save.expires ? Number(a.save.expires) : null, usedBy: old ? old.usedBy : [], created: old ? old.created : Date.now(), by: me };
      log(me, 'promo_save', null, { code });
    }
    if (a.remove) { delete db.promos[a.remove]; log(me, 'promo_remove', null, { code: a.remove }); }
    save(); return Object.values(db.promos).map(p => ({ ...p, uses: p.usedBy.length }));
  });
  ops.adm_shop_meta = A('shop', (me, u, a) => {
    const it = db.shop.find(x => x.id === a.id); need(it, 'Kozmetik bulunamadı.');
    if (a.salePrice !== undefined) it.salePrice = a.salePrice == null || a.salePrice === '' ? null : Math.max(0, Math.trunc(Number(a.salePrice)));
    if (a.saleUntil !== undefined) it.saleUntil = a.saleUntil ? Number(a.saleUntil) : null;
    if (a.featured !== undefined) it.featured = !!a.featured;
    if (a.limitedUntil !== undefined) it.limitedUntil = a.limitedUntil ? Number(a.limitedUntil) : null;
    if (a.set !== undefined) it.set = clean(a.set, 30) || null;
    if (a.hidden !== undefined) it.hidden = !!a.hidden;
    save(); ctx.pushAll(); log(me, 'shop_meta', null, { item: it.name }); return it;
  });
  ops.adm_crate = A('shop', (me, u, a) => {
    if (a.save) {
      const c = a.save; const id = c.id || 'crate-' + crypto.randomBytes(3).toString('hex');
      const item = { id, name: clean(c.name, 30) || 'Kasa', price: Math.max(0, Math.trunc(Number(c.price) || 0)), color: /^#[0-9a-f]{6}$/i.test(c.color || '') ? c.color : '#b05cff',
        items: (c.items || []).filter(i => db.shop.find(x => x.id === (i.id || i))).map(i => ({ id: i.id || i, weight: i.weight ? Number(i.weight) : 0 })) };
      const i = db.crates.findIndex(x => x.id === id); if (i >= 0) db.crates[i] = item; else db.crates.push(item);
      log(me, 'crate_save', null, { name: item.name });
    }
    if (a.remove) db.crates = db.crates.filter(x => x.id !== a.remove);
    save(); return ops.store_extra();
  });
  ops.adm_bundle = A('shop', (me, u, a) => {
    if (a.save) {
      const b = a.save; const id = b.id || 'bundle-' + crypto.randomBytes(3).toString('hex');
      const item = { id, name: clean(b.name, 30) || 'Paket', price: Math.max(0, Math.trunc(Number(b.price) || 0)), items: (b.items || []).filter(x => db.shop.find(s => s.id === x)) };
      const i = db.bundles.findIndex(x => x.id === id); if (i >= 0) db.bundles[i] = item; else db.bundles.push(item);
      log(me, 'bundle_save', null, { name: item.name });
    }
    if (a.remove) db.bundles = db.bundles.filter(x => x.id !== a.remove);
    save(); return ops.store_extra();
  });
  ops.adm_ban = A('ban', (me, u, a) => {
    const t = U(a.name); need(t, 'Oyuncu bulunamadı.'); need(!ctx.isOwner(t.name), 'Sahip yasaklanamaz.');
    need(!roleOf(t.name) || roleOf(me) === 'owner', 'Yetkili birini sadece sahip yasaklayabilir.');
    t.banned = !!a.banned; t.banReason = clean(a.reason, 120); t.banUntil = a.banned && a.until ? Number(a.until) : null; save();
    if (t.banned) ctx.kick(t.name, 'Hesabın yasaklandı.' + (t.banUntil ? ' Bitiş: ' + new Date(t.banUntil).toLocaleString('tr-TR') + '.' : '') + (t.banReason ? ' Sebep: ' + t.banReason : ''));
    log(me, a.banned ? 'ban' : 'unban', t.name, { reason: t.banReason, until: t.banUntil });
    return { ok: true };
  });
  ops.adm_mute = A('mute', (me, u, a) => {
    const t = U(a.name); need(t, 'Oyuncu bulunamadı.');
    t.muted = !!a.muted; t.muteUntil = a.muted && a.until ? Number(a.until) : null; save();
    notify(t, 'mod', t.muted ? '🔇 Sohbette susturuldun' + (t.muteUntil ? ' (' + new Date(t.muteUntil).toLocaleString('tr-TR') + ' tarihine kadar)' : '') + (a.reason ? '. Sebep: ' + clean(a.reason, 120) : '.') : '🔊 Susturman kaldırıldı.');
    log(me, a.muted ? 'mute' : 'unmute', t.name, { until: t.muteUntil, reason: clean(a.reason, 120) });
    return { ok: true };
  });
  ops.adm_role = (me, u, a) => {
    need(roleOf(me) === 'owner', 'Sadece sahip yetki verebilir.');
    const t = U(a.name); need(t && !ctx.isOwner(t.name), 'Oyuncu bulunamadı.');
    if (a.role && ROLE_PERMS[a.role] && a.role !== 'owner') db.roles[low(t.name)] = a.role; else delete db.roles[low(t.name)];
    db.extraAdmins = Object.keys(db.roles).filter(k => db.roles[k] === 'admin');
    save(); pushState(t.name); log(me, 'role', t.name, { role: a.role || null });
    notify(t, 'role', a.role ? 'Sana "' + ROLE_NAME[a.role] + '" yetkisi verildi.' : 'Yetkin kaldırıldı.');
    return { ok: true };
  };
  ops.adm_notify = A('notify', (me, u, a) => {
    const text = clean(a.text, 300); need(text, 'Mesaj boş.');
    if (a.at && Number(a.at) > Date.now() + 30000) { db.scheduled.push({ by: me, target: a.target || 'all', text, at: Number(a.at) }); save(); log(me, 'notify_schedule', a.target, { text }); return { scheduled: true }; }
    const n = sendNotify(me, a.target || 'all', text); log(me, 'notify', a.target, { text, count: n });
    if (a.popup) broadcast({ type: 'announce', text, by: me });
    return { count: n };
  });
  ops.adm_scheduled = A('notify', (me, u, a) => { if (a.remove != null) db.scheduled.splice(a.remove, 1); save(); return db.scheduled; });
  ops.adm_events = A('events', (me, u, a) => {
    if (a.save) {
      const e = a.save; const id = e.id || crypto.randomBytes(3).toString('hex');
      const item = { id, title: clean(e.title, 60), desc: clean(e.desc, 300), time: Number(e.time) || Date.now(), reward: Math.max(0, Math.trunc(Number(e.reward) || 0)) };
      const i = db.events.findIndex(x => x.id === id); if (i >= 0) db.events[i] = item; else { db.events.push(item); sendNotify(me, 'all', '📅 Yeni etkinlik: ' + item.title + ' — ' + new Date(item.time).toLocaleString('tr-TR')); }
    }
    if (a.remove) db.events = db.events.filter(x => x.id !== a.remove);
    save(); return db.events.sort((x, y) => x.time - y.time);
  });
  ops.adm_reports = A('reports', (me, u, a) => {
    if (a.resolve) { const r = db.reports.find(x => x.id === a.resolve); if (r) { r.state = 'closed'; r.closedBy = me; save(); log(me, 'report_close', r.target, {}); } }
    return db.reports.slice(-200).reverse();
  });
  ops.adm_servers = A('servers', (me, u, a) => {
    if (Array.isArray(a.list)) { db.servers = a.list.slice(0, 20).map(s => ({ name: clean(s.name, 30), address: clean(s.address, 80), featured: !!s.featured, desc: clean(s.desc, 120) })).filter(s => s.name && s.address); save(); ctx.pushAll(); }
    return db.servers;
  });
  ops.adm_presets = A('presets', (me, u, a) => {
    if (Array.isArray(a.list)) { db.config.presets = a.list.slice(0, 12).map(p => ({ id: clean(p.id, 20) || crypto.randomBytes(3).toString('hex'), name: clean(p.name, 30), desc: clean(p.desc, 120), on: !!p.on, mods: (p.mods || []).map(m => clean(m, 40)).filter(Boolean).slice(0, 40) })); save(); }
    return db.config.presets;
  });
  ops.adm_chat = A('chat', (me, u, a) => {
    if (a.slowMode != null) db.config.slowMode = Math.max(0, Math.min(300, Math.trunc(Number(a.slowMode) || 0)));
    if (Array.isArray(a.badWords)) db.config.badWords = a.badWords.map(w => clean(w, 30).toLowerCase()).filter(Boolean);
    if (a.blockLinks != null) db.config.blockLinks = !!a.blockLinks;
    save(); return { slowMode: db.config.slowMode, badWords: db.config.badWords, blockLinks: db.config.blockLinks };
  });

  // herkese açık (giriş gerektirmeyen) ayarlar: kurulum sihirbazı ve hile listesi
  ctx.publicConfig = () => ({ presets: db.config.presets, cheatMods: db.config.cheatMods, servers: db.servers });

  ctx.rpc = async function rpc(me, op, args) {
    const fn = ops[op]; if (!fn) throw new Error('Bilinmeyen işlem.');
    const u = db.users[low(me)]; if (!u) throw new Error('Giriş yapılmadı.');
    return await fn(me, u, args || {});
  };
  ops.skin_set = (me, u, a) => {
    const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(a.data || ''));
    need(m, 'Skin PNG olmalı.');
    const buf = Buffer.from(m[1], 'base64');
    need(buf.length < 60000 && buf.readUInt32BE(0) === 0x89504e47, 'Geçersiz PNG.');
    const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
    need(w === 64 && h === 64, 'Skin 64x64 olmalı.');
    db.skins[low(me)] = { data: m[1], slim: !!a.slim, v: Date.now().toString(36) };
    save(); log(me, 'skin', null, {}); pushState(me); (u.friends || []).forEach(f => online.has(f) && pushState(f)); return { ok: true, v: db.skins[low(me)].v };
  };
  ops.skin_clear = (me, u) => { delete db.skins[low(me)]; save(); pushState(me); (u.friends || []).forEach(f => online.has(f) && pushState(f)); return { ok: true }; };
  ops.adm_channels = A('chat', (me, u, a) => {
    if (a.text) {
      const list = a.text.slice(0, 20).map(c => ({ id: clean(c.id, 20).toLowerCase().replace(/[^a-z0-9-]/g, '') || crypto.randomBytes(3).toString('hex'), name: clean(c.name, 24).toLowerCase().replace(/\s+/g, '-'), desc: clean(c.desc, 80), readonly: !!c.readonly })).filter(c => c.name);
      if (!list.find(c => c.id === 'global')) list.unshift({ id: 'global', name: 'genel', desc: 'Herkesle sohbet' });
      db.textChannels = list;
    }
    if (a.voice) db.voiceChannels = a.voice.slice(0, 12).map(c => ({ id: clean(c.id, 20).toLowerCase().replace(/[^a-z0-9-]/g, '') || crypto.randomBytes(3).toString('hex'), name: clean(c.name, 24) })).filter(c => c.name);
    if (a.text || a.voice) { save(); log(me, 'channels', null, {}); Object.keys(db.users).filter(n => online.has(n)).forEach(n => pushState(n)); voicePush(); }
    return { text: db.textChannels, voice: db.voiceChannels };
  });

  ctx.QUESTS = QUEST_POOL; ctx.levelFromXp = levelFromXp; ctx.publicProfile = publicProfile;
  return ctx;
}

module.exports = { install, DEFAULT_CONFIG, levelFromXp };
