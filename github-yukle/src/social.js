// Arkadaşlık sistemi + sohbet
(() => {
const R = window.RTF;
const $ = (s) => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const txt = (tag, cls, t) => { const e = el(tag, cls); e.textContent = t; return e; };
const low = (s) => String(s).toLowerCase();
const dmId = (a, b) => 'dm:' + [low(a), low(b)].sort().join('|');

const ICON = {
  chat: '<svg viewBox="0 0 24 24"><path d="M4 4h16v12H9l-5 4z"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  ok: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
  rm: '<svg viewBox="0 0 24 24"><path d="M15 19a6 6 0 0 0-12 0M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM16 11h6"/></svg>',
  rc: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9 8h4a2 2 0 0 1 0 4H9zm0 4l4 4"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>'
};

const S = {
  admin: false, rc: 0, owned: [], equipped: {}, style: {}, shop: [],
  ws: null, conn: 'off', me: null, friends: [], incoming: [], outgoing: [], onlineCount: 0,
  messages: {}, unread: {}, active: 'global', page: 'home', retry: 0, timer: null, denied: false
};

// ---------- kafa resmi ----------
// RTF skini olan oyuncunun kafası RTF sunucusundan, diğerleri mc-heads'ten gelir
const styleCache = new Map(), skinHeads = new Map();
const lowN = (s) => String(s || '').toLowerCase();
function rtfHead(name, v) {
  const k = lowN(name) + '|' + v; if (skinHeads.has(k)) return skinHeads.get(k);
  const base = String((R.config || {}).chatServer || '').replace(/^ws/, 'http').replace(/\/+$/, '');
  const p = fetch(base + '/api/skin/' + encodeURIComponent(name) + '.png?v=' + v).then(r => { if (!r.ok) throw new Error('yok'); return r.blob(); })
    .then(b => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(b); }))
    .then(src => new Promise((res, rej) => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'); g.drawImage(im, 8, 8, 8, 8, 0, 0, 8, 8); g.drawImage(im, 40, 8, 8, 8, 0, 0, 8, 8); res(c.toDataURL()); }; im.onerror = rej; im.src = src; }));
  skinHeads.set(k, p); p.catch(() => skinHeads.delete(k)); return p;
}
function headSrc(name, size, style) {
  const st = style || styleCache.get(lowN(name));
  const mc = 'https://mc-heads.net/avatar/' + encodeURIComponent(name) + '/' + (size || 40);
  return st && st.skin ? rtfHead(name, st.skin).catch(() => mc) : Promise.resolve(mc);
}
R.headSrc = headSrc;
R.rtfSkin = (name, v) => { const base = String((R.config || {}).chatServer || '').replace(/^ws/, 'http').replace(/\/+$/, ''); return fetch(base + '/api/skin/' + encodeURIComponent(name) + '.png?v=' + v).then(r => { if (!r.ok) throw new Error('yok'); return r.blob(); }).then(b => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(b); })); };
function head(name, online, style) {
  const h = el('div', 'head');
  if (style) styleCache.set(lowN(name), style);
  if (style && style.frame) { h.style.boxShadow = '0 0 0 2px ' + style.frame + ', 0 0 10px ' + style.frame + '88'; }
  const img = el('img'); img.alt = '';
  headSrc(name, 40, style).then(src => { img.src = src; });
  img.onerror = () => img.remove();
  h.append(img);
  if (online !== undefined) { const i = el('i', online ? 'on' : ''); h.append(i); }
  return h;
}

// ---------- bağlantı ----------
function setConn(state, label) {
  S.conn = state;
  [$('#connFriends'), $('#connChat')].forEach(c => { c.className = 'conn ' + (state === 'on' ? 'on' : state === 'err' ? 'err' : ''); c.textContent = label; });
  $('#chatForm').classList.toggle('disabled', state !== 'on');
  render(); if (S.page === 'chat') renderLog();
}
function connect() {
  clearTimeout(S.timer);
  if (S.ws) { S.ws.onclose = null; S.ws.close(); S.ws = null; }
  const acc = R.account; const url = (R.config || {}).chatServer;
  if (!acc) { setConn('off', 'Giriş yapılmadı'); render(); return; }
  if (!url) { setConn('err', 'Sunucu ayarlanmamış'); render(); return; }
  setConn('off', 'Bağlanıyor…');
  let ws;
  try { ws = new WebSocket(url); } catch { setConn('err', 'Bağlanılamadı'); return retry(); }
  S.ws = ws;
  ws.onopen = async () => {
    S.retry = 0;
    const key = await R.api.chatKey(acc.name);
    let dev = {}; try { dev = await R.api.deviceInfo(); } catch {}
    ws.send(JSON.stringify({ type: 'hello', name: acc.name, key, status: R.playing ? 'Oynuyor: ' + R.playing : '', device: dev.id, deviceName: dev.name }));
  };
  ws.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } handle(m); };
  ws.onclose = () => { S.ws = null; if (!S.denied) { setConn('err', 'Bağlantı koptu, tekrar deneniyor'); retry(); } };
  ws.onerror = () => {};
}
function retry() {
  clearTimeout(S.timer);
  S.timer = setTimeout(connect, Math.min(30000, 2000 * 2 ** S.retry++));
}
const send = (o) => { if (S.ws && S.ws.readyState === 1) { S.ws.send(JSON.stringify(o)); return true; } R.toast('Sunucuya bağlı değilsin.'); return false; };
let rpcId = 0; const rpcWait = {};
function call(op, args) {
  return new Promise((resolve, reject) => {
    if (!S.ws || S.ws.readyState !== 1) return reject(new Error('Sunucuya bağlı değilsin.'));
    const id = ++rpcId; rpcWait[id] = { resolve, reject };
    S.ws.send(JSON.stringify({ type: 'rpc', id, op, args }));
    setTimeout(() => { if (rpcWait[id]) { delete rpcWait[id]; reject(new Error('Sunucu yanıt vermedi.')); } }, 15000);
  });
}
R.srv = { send, call, get state() { return S; }, get online() { return S.conn === 'on'; } };
R.call = call;
// kozmetik resimleri: ihtiyaç olunca sunucudan istenir, sürüm (v) değişmedikçe önbellekte kalır
const imgCache = {}, imgWant = {};
R.cosImg = (item) => {
  if (!item || !item.hasImg) return Promise.resolve(null);
  const c = imgCache[item.id];
  if (c && c.v === item.v) return Promise.resolve(c.img);
  return new Promise((res) => {
    if (imgWant[item.id]) { imgWant[item.id].res.push(res); return; }
    imgWant[item.id] = { v: item.v, res: [res] };
    if (S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify({ type: 'cosmetic_img', id: item.id }));
    setTimeout(() => { if (imgWant[item.id]) { imgWant[item.id].res.forEach(r => r(null)); delete imgWant[item.id]; } }, 15000);
  });
};

function handle(m) {
  if (typeof m.type === 'string' && m.type.startsWith('voice_')) return R.emit('voice-msg', m);
  switch (m.type) {
    case 'welcome':
      S.me = m.name; S.denied = false; S.triedReset = false;
      if (m.key) R.api.chatKey(m.name, m.key);
      setConn('on', 'Çevrimiçi');
      break;
    case 'denied':
      if (!S.triedReset && R.account && /başka bir launcher/.test(m.text)) {
        S.triedReset = true;
        R.api.localReset(R.account.name).then(ok => { if (ok) { S.denied = false; setTimeout(connect, 300); } });
        S.denied = true; return;
      }
      S.denied = true; S.admin = false; R.emit('srv-state', S); setConn('err', 'İsim başka cihazda kayıtlı'); R.toast(m.text);
      break;
    case 'state':
      S.friends = m.friends; S.incoming = m.incoming; S.outgoing = m.outgoing; S.onlineCount = m.onlineCount;
      S.admin = m.admin; S.rc = m.rc; S.owned = m.owned; S.equipped = m.equipped; S.style = m.style; S.shop = m.shop;
      if (m.me) styleCache.set(lowN(m.me), m.style || {}); (m.friends || []).forEach(f => f.style && styleCache.set(lowN(f.name), f.style));
      S.notifUnread = m.unread;
      ['role', 'level', 'xp', 'into', 'need', 'playMinutes', 'blocked', 'group', 'servers', 'events', 'nameColor', 'verified', 'transfer', 'textChannels', 'skin'].forEach(k => S[k] = m[k]);
      if (S.group && !S.messages['grp:' + S.group]) S.messages['grp:' + S.group] = [];
      R.emit('srv-state', S); R.emit('server-news', m.news); R.emit('announcement', m.announcement);
      render();
      break;
    case 'rc':
      S.rc = m.rc; R.emit('srv-state', S);
      if (m.delta) R.toast((m.delta > 0 ? '+' : '') + m.delta + ' RC · ' + m.reason);
      break;
    case 'announce':
      R.toast('📢 ' + m.text);
      break;
    case 'deleted':
      if (S.messages[m.channel]) { S.messages[m.channel] = S.messages[m.channel].filter(x => x.id !== m.id); if (m.channel === S.active) renderLog(); }
      break;
    case 'admin_users': R.emit('admin-users', m.users); break;
    case 'cosmetic_img': {
      const want = imgWant[m.id];
      imgCache[m.id] = { v: want ? want.v : '', img: m.img };
      if (want) { want.res.forEach(r => r(m.img)); delete imgWant[m.id]; }
      break;
    }
    case 'admin_ok': R.emit('admin-ok', m.op); break;
    case 'history':
      S.messages[m.channel] = m.messages; renderChannels();
      if (m.channel === S.active) renderLog();
      break;
    case 'message': {
      const list = S.messages[m.channel] = S.messages[m.channel] || [];
      const ex = list.findIndex(x => x.id === m.message.id);
      if (ex >= 0) { list[ex] = m.message; if (S.page === 'chat' && S.active === m.channel) renderLog(); break; }
      if ((S.blocked || []).includes(low(m.message.from))) break;
      list.push(m.message); if (list.length > 200) list.shift();
      const visible = S.page === 'chat' && S.active === m.channel;
      if (!visible && m.message.from !== S.me) S.unread[m.channel] = (S.unread[m.channel] || 0) + 1;
      if (visible) appendMsg(m.message, list[list.length - 2]);
      renderChannels(); badges();
      if (!visible && m.channel.startsWith('dm:') && m.message.from !== S.me) R.toast(m.message.from + ': ' + m.message.text.slice(0, 80));
      break;
    }
    case 'error': R.toast(m.text); break;
    case 'rpc_res': { const w = rpcWait[m.id]; if (w) { delete rpcWait[m.id]; m.ok ? w.resolve(m.data) : w.reject(new Error(m.error)); } break; }
    case 'notify':
      R.emit('notify', m.notification);
      if (!/^(✉)/.test(m.notification.text)) R.toast(m.notification.text);
      break;
  }
}

// ---------- arkadaşlar sayfası ----------
function styledName(name, style, tag) {
  const wrap = el('span', 'sname');
  if (style && style.tag) { const t = txt('span', 'stag', '[' + style.tag.text + ']'); t.style.color = style.tag.color; wrap.append(t); }
  const b = txt(tag || 'b', '', name);
  if (style && style.color) b.style.color = style.color;
  b.classList.add('clickname'); b.title = name + ' profilini aç';
  b.onclick = (e) => { e.stopPropagation(); if (R.showProfile) R.showProfile(name); };
  wrap.append(b);
  if (style && style.verified) wrap.append(el('span', 'sver', '<svg viewBox="0 0 24 24"><path d="M12 2l2.4 2.2 3.2-.4.9 3.1 2.9 1.5-1 3 1 3-2.9 1.5-.9 3.1-3.2-.4L12 22l-2.4-2.2-3.2.4-.9-3.1L2.6 15.6l1-3-1-3 2.9-1.5.9-3.1 3.2.4zm-1.2 13.6l6-6-1.4-1.4-4.6 4.6-2.2-2.2-1.4 1.4z"/></svg>'));
  if (style && style.role) wrap.append(txt('span', 'sadmin', style.role.toLocaleUpperCase('tr')));
  else if (style && style.admin) wrap.append(txt('span', 'sadmin', 'ADMİN'));
  if (style && style.level) wrap.append(txt('span', 'slvl', String(style.level)));
  return wrap;
}
R.styledName = styledName; R.head = head;
function personRow(name, sub, online, actions, playing, style) {
  const r = el('div', 'person');
  r.append(head(name, online, style));
  const t = el('div', 'person-text'); t.append(styledName(name, style));
  if (sub) t.append(txt('span', playing ? 'is-playing' : '', sub));
  r.append(t);
  actions.forEach(([icon, cls, label, fn]) => { const b = el('button', 'icon-btn ' + cls, icon); b.title = label; b.setAttribute('aria-label', label); b.onclick = fn; r.append(b); });
  return r;
}
function notice(box, html) { box.innerHTML = ''; box.append(el('div', 'soc-empty', html)); }

function render() {
  badges();
  const fl = $('#friendList'), inc = $('#incoming'), out = $('#outgoing');
  $('#friendCount').textContent = S.friends.length;
  $('#inCount').textContent = S.incoming.length;
  if (!R.account) { [fl, inc, out].forEach(b => notice(b, 'Arkadaş eklemek için sol alttan giriş yap.')); renderChannels(); return; }
  if (S.conn !== 'on') { notice(fl, S.conn === 'err' ? 'Sohbet sunucusuna bağlanılamadı.' : 'Bağlanıyor…'); inc.innerHTML = ''; out.innerHTML = ''; renderChannels(); return; }

  fl.innerHTML = '';
  const sorted = [...S.friends].sort((a, b) => (b.online - a.online) || a.name.localeCompare(b.name));
  if (!sorted.length) notice(fl, 'Henüz arkadaşın yok. Yukarıdan kullanıcı adıyla ekleyebilirsin.');
  sorted.forEach(f => fl.append(personRow(f.name, f.online ? (f.status || 'Launcher\'da') : 'Çevrimdışı', f.online, [
    [ICON.chat, '', 'Mesaj gönder', () => openChat(dmId(S.me, f.name))],
    [ICON.rc, '', 'RC gönder', () => R.emit('rc-send', f.name)],
    ['<svg viewBox="0 0 24 24"><path d="M7 7h11l-3-3M17 17H6l3 3"/></svg>', '', 'Takas teklif et', () => R.tradeDialog && R.tradeDialog(f.name)],
    ['<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>', '', 'Profili gör', () => R.showProfile && R.showProfile(f.name)],
    [ICON.rm, 'no', 'Arkadaşlıktan çıkar', () => { if (confirmRemove(f.name)) send({ type: 'friend_remove', name: f.name }); }]
  ], f.online && f.status.startsWith('Oynuyor'), f.style)));

  inc.innerHTML = '';
  if (!S.incoming.length) notice(inc, 'Gelen istek yok.');
  S.incoming.forEach(n => inc.append(personRow(n, 'Arkadaşlık isteği gönderdi', undefined, [
    [ICON.ok, 'ok', 'Kabul et', () => send({ type: 'friend_accept', name: n })],
    [ICON.x, 'no', 'Reddet', () => send({ type: 'friend_decline', name: n })]
  ])));

  out.innerHTML = '';
  if (!S.outgoing.length) notice(out, 'Bekleyen istek yok.');
  S.outgoing.forEach(n => out.append(personRow(n, 'Yanıt bekleniyor', undefined, [
    [ICON.x, 'no', 'İsteği iptal et', () => send({ type: 'friend_cancel', name: n })]
  ])));
  renderChannels();
}
let pendingRemove = null;
function confirmRemove(name) {
  if (pendingRemove === name) { pendingRemove = null; return true; }
  pendingRemove = name; R.toast(name + ' arkadaşlıktan çıkarılsın mı? Onaylamak için tekrar tıkla.');
  setTimeout(() => { if (pendingRemove === name) pendingRemove = null; }, 4000);
  return false;
}
$('#addFriendForm').onsubmit = (e) => {
  e.preventDefault();
  const n = $('#addFriendName').value.trim();
  if (!/^[A-Za-z0-9_]{3,16}$/.test(n)) return R.toast('Geçerli bir Minecraft kullanıcı adı yaz.');
  if (S.conn !== 'on') return R.toast('Sohbet sunucusuna bağlı değilsin.');
  if (send({ type: 'friend_add', name: n })) { $('#addFriendName').value = ''; R.toast(n + ' kişisine istek gönderildi.'); }
};

// ---------- sohbet ----------
const chanId = (c) => c.id === 'global' ? 'global' : 'ch:' + c.id;
function channelList() {
  const tc = (S.textChannels && S.textChannels.length) ? S.textChannels : [{ id: 'global', name: 'genel' }];
  const list = tc.map(c => ({ id: chanId(c), label: c.name, global: true, desc: c.desc, readonly: c.readonly }));
  if (S.group && R.groupInfo) list.push({ id: 'grp:' + S.group, label: R.groupInfo.name || 'grup', grp: true });
  [...S.friends].sort((a, b) => (b.online - a.online) || a.name.localeCompare(b.name))
    .forEach(f => list.push({ id: dmId(S.me || '', f.name), label: f.name, friend: f }));
  return list;
}
const isVoice = (id) => typeof id === 'string' && id.startsWith('voice:');
function renderChannels() {
  const box = $('#channels'); box.innerHTML = '';
  const list = channelList();
  const firstDm = list.findIndex(c => c.friend), firstGrp = list.findIndex(c => c.grp);
  const chBtn = (c) => {
    const b = el('button', 'ch' + (c.id === S.active ? ' on' : ''));
    if (c.global) b.append(txt('span', 'ch-hash', c.readonly ? '📢' : '#')); else if (c.grp) b.append(txt('span', 'ch-hash', '👥')); else b.append(head(c.label, c.friend.online));
    b.append(txt('span', '', c.label));
    if (S.unread[c.id]) b.append(txt('b', 'badge', String(S.unread[c.id])));
    b.onclick = () => openChat(c.id);
    return b;
  };
  box.append(txt('div', 'ch-label', 'Metin kanalları'));
  list.filter(c => c.global).forEach(c => box.append(chBtn(c)));
  if (R.voiceList && S.conn === 'on') R.voiceList(box, S.active);
  if (firstGrp >= 0) {
    box.append(txt('div', 'ch-label', 'Grup')); box.append(chBtn(list[firstGrp]));
    const gid = 'g:' + S.group; const gi = R.voiceInfo ? R.voiceInfo(gid) : null;
    if (gi && (gi.count || gi.inIt)) { const vb = el('button', 'ch vch' + (S.active === 'voice:' + gid ? ' on' : '') + (gi.inIt ? ' live' : '')); vb.append(txt('span', 'ch-hash', '🔊'), txt('span', '', 'Grup sesi'), txt('small', 'vch-n', gi.count)); vb.onclick = () => openChat('voice:' + gid); box.append(vb); }
  }
  if (firstDm >= 0) box.append(txt('div', 'ch-label', 'Özel mesajlar'));
  list.filter(c => c.friend).forEach(c => box.append(chBtn(c)));
  if (firstDm < 0) box.append(el('div', 'soc-empty', 'Arkadaş ekleyince özel mesajlar burada görünür.'));
  if (!isVoice(S.active) && !list.find(c => c.id === S.active)) S.active = 'global';
  const callBtn = $('#chatCall');
  if (isVoice(S.active)) {
    const rid = S.active.slice(6); const vi = R.voiceInfo ? R.voiceInfo(rid) : { name: rid, count: 0 };
    $('#chatIco').textContent = rid.startsWith('c:') ? '📞' : '🔊';
    $('#chatTitle').textContent = vi.name;
    $('#chatSub').textContent = vi.count ? vi.count + ' kişi' : 'Boş';
    callBtn.classList.add('hidden');
    $('#chatForm').classList.add('hidden');
    return;
  }
  $('#chatForm').classList.remove('hidden');
  const cur = list.find(c => c.id === S.active) || list[0];
  $('#chatIco').textContent = cur.global ? (cur.readonly ? '📢' : '#') : cur.grp ? '👥' : '@';
  $('#chatTitle').textContent = cur.label;
  $('#chatSub').textContent = cur.global ? (cur.desc || '') + (S.conn === 'on' ? (cur.desc ? ' · ' : '') + S.onlineCount + ' kişi çevrimiçi' : '') : cur.grp ? 'Grup sohbeti' : (cur.friend.online ? (cur.friend.status || 'Çevrimiçi') : 'Çevrimdışı');
  $('#chatText').placeholder = cur.readonly && !S.admin ? 'Bu kanala sadece yetkililer yazabilir' : cur.global ? '#' + cur.label + ' kanalına mesaj yaz' : cur.grp ? 'Grubuna mesaj yaz' : cur.label + ' kişisine mesaj yaz';
  $('#chatText').disabled = !!(cur.readonly && !S.admin);
  callBtn.classList.toggle('hidden', !(cur.friend || cur.grp));
  callBtn.title = cur.grp ? 'Grup sesli sohbetine katıl' : cur.label + ' kişisini sesli ara';
  callBtn.onclick = () => { if (!R.voice) return; if (cur.grp) { R.voice.join('g:' + S.group); openChat('voice:g:' + S.group); } else { if (!cur.friend.online) return R.toast(cur.label + ' çevrimdışı.'); R.voice.call(cur.label); openChat('voice:' + R.voice.callRoom(S.me, cur.label)); } };
}
function fmtTime(t) {
  const d = new Date(t), now = new Date();
  const hm = d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === now.toDateString() ? 'Bugün ' + hm : d.toLocaleDateString('tr-TR') + ' ' + hm;
}
let replyTo = null;
function setReply(m) {
  replyTo = m ? m.id : null;
  $('#replyBar').classList.toggle('hidden', !m);
  if (m) { $('#replyText').textContent = m.from + ' kişisine yanıt: ' + String(m.text || '').slice(0, 80); $('#chatText').focus(); }
}
$('#replyCancel').onclick = () => setReply(null);
function linkify(box, text) {
  const meLow = low(S.me || '');
  String(text).split(/(@[A-Za-z0-9_]{3,16})/).forEach(part => {
    if (/^@[A-Za-z0-9_]{3,16}$/.test(part)) { const m = txt('span', 'mention' + (low(part.slice(1)) === meLow ? ' me' : ''), part); m.onclick = () => R.showProfile && R.showProfile(part.slice(1)); box.append(m); }
    else box.append(document.createTextNode(part));
  });
}
function msgEl(m, prev) {
  const cont = prev && prev.from === m.from && m.time - prev.time < 5 * 60000 && !m.reply;
  const mine = low(m.from) === low(S.me || '');
  const r = el('div', 'msg' + (cont ? ' cont' : '') + (m.text && S.me && new RegExp('@' + S.me + '\\b', 'i').test(m.text) ? ' ping' : ''));
  r.append(head(m.from, undefined, m.style));
  const b = el('div', 'msg-body');
  if (m.reply) { const rq = el('div', 'msg-reply'); rq.append(txt('b', '', m.reply.from), document.createTextNode(' ' + m.reply.text)); b.append(rq); }
  const meta = el('div', 'msg-meta'); meta.append(styledName(m.from, m.style), txt('span', '', fmtTime(m.time) + (m.edited ? ' · düzenlendi' : '')));
  b.append(meta);
  if (m.text) { const t = el('div', 'msg-text'); linkify(t, m.text); b.append(t); }
  if (m.attach && m.attach.kind === 'image') { const im = el('img', 'msg-img'); im.src = m.attach.data; im.alt = 'Gönderilen resim'; im.onclick = () => R.modal((box, close) => { box.classList.add('img-view'); const big = el('img'); big.src = m.attach.data; big.onclick = close; box.append(big); }); b.append(im); }
  if (m.attach && m.attach.kind === 'cosmetic') {
    const it = (S.shop || []).find(x => x.id === m.attach.id);
    if (it) {
      const c = el('div', 'msg-cos'); c.style.setProperty('--rar', { common: '#9aa3ad', rare: '#3e9bff', epic: '#b05cff', legendary: '#ffaa2b' }[it.rarity] || '#9aa3ad');
      const th = el('div', 'msg-cos-th'); if (R.cosThumb) R.cosThumb(it).then(src => { if (src) { const i = el('img'); i.src = src; th.append(i); } }).catch(() => {});
      const info = el('div'); info.append(txt('b', '', it.name), txt('span', '', ({ cape: 'Pelerin', wings: 'Kanat', hat: 'Şapka', aura: 'Aura' })[it.type] + ' · ' + it.price + ' RC'));
      const go = txt('button', 'mr-btn ghost', 'Gör'); go.onclick = () => { R.showPage('cosmetics'); R.emit('cos-focus', it.id); };
      c.append(th, info, go); b.append(c);
    }
  }
  r.append(b);
  const acts = el('div', 'msg-acts');
  const act = (icon, label, fn, cls) => { const x = el('button', cls || '', icon); x.title = label; x.setAttribute('aria-label', label); x.onclick = fn; acts.append(x); };
  act('<svg viewBox="0 0 24 24"><path d="M10 9V5l-7 7 7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11z"/></svg>', 'Yanıtla', () => setReply(m));
  if (mine && m.text && Date.now() - m.time < 15 * 60000) act('<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4"/></svg>', 'Düzenle', () => {
    const t = b.querySelector('.msg-text'); if (!t) return;
    const inp = el('input', 'msg-edit'); inp.value = m.text; inp.maxLength = 500; t.replaceWith(inp); inp.focus();
    inp.onkeydown = (e) => { if (e.key === 'Enter') { send({ type: 'edit_msg', channel: S.active, id: m.id, text: inp.value }); } if (e.key === 'Escape') renderLog(); };
    inp.onblur = () => setTimeout(renderLog, 150);
  });
  if (mine) act(ICON.trash, 'Sil', () => send({ type: 'delete_own', channel: S.active, id: m.id }), 'no');
  else {
    act('<svg viewBox="0 0 24 24"><path d="M5 21V4h11l-1 4 5 1-2 6H7"/></svg>', 'Şikâyet et', () => R.reportUser && R.reportUser(m.from, { channel: S.active, msg: m.id }), 'no');
    if (S.admin) act(ICON.trash, 'Mesajı sil (yetkili)', () => send({ type: 'admin_delete_msg', channel: S.active, id: m.id }), 'no');
  }
  r.append(acts);
  return r;
}
function renderLog() {
  const log = $('#chatLog'); log.innerHTML = '';
  if (isVoice(S.active)) { if (R.voiceStage) R.voiceStage(log, S.active.slice(6)); return; }
  const list = S.messages[S.active] || [];
  if (!R.account) { log.append(el('div', 'chat-empty', 'Sohbet etmek için sol alttan giriş yap.')); return; }
  if (S.conn !== 'on' && !list.length) { log.append(el('div', 'chat-empty', S.conn === 'err' ? 'Sohbet sunucusuna bağlanılamadı.<br>Sunucu adresi: config.js → chatServer' : 'Bağlanıyor…')); return; }
  if (!list.length) { log.append(el('div', 'chat-empty', 'Henüz mesaj yok. İlk mesajı sen yaz!')); return; }
  list.forEach((m, i) => log.append(msgEl(m, list[i - 1])));
  log.scrollTop = log.scrollHeight;
}
function appendMsg(m, prev) {
  const log = $('#chatLog');
  if (log.querySelector('.chat-empty')) return renderLog();
  const near = log.scrollHeight - log.scrollTop - log.clientHeight < 120;
  log.append(msgEl(m, prev));
  if (near || m.from === S.me) log.scrollTop = log.scrollHeight;
}
function openChat(id) {
  S.active = id; delete S.unread[id];
  if (S.page !== 'chat') R.showPage('chat');
  renderChannels(); renderLog(); badges();
  $('#chatText').focus();
}
$('#chatForm').onsubmit = (e) => {
  e.preventDefault();
  const t = $('#chatText').value.trim(); if (!t) return;
  send({ type: 'send', channel: S.active, text: t, replyTo });
  $('#chatText').value = ''; setReply(null); $('#emojiPop').classList.add('hidden');
};
// emoji
const EMOJI = '😀 😁 😂 🤣 😊 😍 😎 🤔 😅 😭 😡 👍 👎 👏 🙏 💪 🔥 ✨ 🎉 ❤️ 💔 💯 ⚔️ 🛡️ 🏹 ⛏️ 💎 🪙 🐉 🧟 💀 🌙 ☀️ 🎮 🏆 👀 😴 🤝 🙌 😇'.split(' ');
EMOJI.forEach(em => { const b = txt('button', '', em); b.type = 'button'; b.onclick = () => { const i = $('#chatText'); const p = i.selectionStart || i.value.length; i.value = i.value.slice(0, p) + em + i.value.slice(p); i.focus(); }; $('#emojiPop').append(b); });
$('#chatEmoji').onclick = (e) => { e.stopPropagation(); $('#emojiPop').classList.toggle('hidden'); };
document.addEventListener('click', (e) => { if (!$('#emojiPop').contains(e.target)) $('#emojiPop').classList.add('hidden'); });
// :kısakod: emojileri
const SHORT = { ':)': '🙂', ':D': '😄', ':(': '🙁', '<3': '❤️', ':fire:': '🔥', ':ok:': '👌', ':gg:': '🎮 GG', ':lol:': '😂', ':cool:': '😎' };
$('#chatText').addEventListener('input', (e) => { const i = e.target; const v = i.value.replace(/(^|\s)(:\)|:D|:\(|<3|:fire:|:ok:|:gg:|:lol:|:cool:)(?=\s$)/g, (m0, a, b) => a + SHORT[b]); if (v !== i.value) i.value = v; });
// resim gönderme
$('#chatAttach').onclick = () => $('#chatFile').click();
$('#chatFile').onchange = () => { const f = $('#chatFile').files[0]; $('#chatFile').value = ''; if (f) sendImage(f); };
$('#chatText').addEventListener('paste', (e) => { const f = [...(e.clipboardData || {}).files || []].find(x => /^image\//.test(x.type)); if (f) { e.preventDefault(); sendImage(f); } });
function sendImage(file) {
  const img = new Image(); const url = URL.createObjectURL(file);
  img.onload = () => {
    const max = 900, k = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
    let q = 0.82, data = c.toDataURL('image/jpeg', q);
    while (data.length > 380000 && q > 0.35) { q -= 0.1; data = c.toDataURL('image/jpeg', q); }
    if (data.length > 380000) return R.toast('Resim çok büyük.');
    send({ type: 'send', channel: S.active, text: $('#chatText').value.trim(), attach: { kind: 'image', data }, replyTo });
    $('#chatText').value = ''; setReply(null);
  };
  img.onerror = () => R.toast('Resim okunamadı.');
  img.src = url;
}
// kozmetik paylaşma
$('#chatCos').onclick = () => {
  const items = (S.shop || []).filter(x => (S.owned || []).includes(x.id));
  R.modal((box, close) => {
    box.append(txt('h2', '', 'Kozmetik paylaş'));
    if (!items.length) box.append(txt('p', 'muted', 'Henüz bir kozmetiğin yok.'));
    const list = el('div', 'pick-list');
    items.forEach(it => { const b = txt('button', 'pick', it.name); b.onclick = () => { send({ type: 'send', channel: S.active, text: '', attach: { kind: 'cosmetic', id: it.id } }); close(); }; list.append(b); });
    box.append(list);
    const c = txt('button', 'ghost', 'Kapat'); c.onclick = close; const a = el('div', 'modal-actions'); a.append(c); box.append(a);
  });
};

function badges() {
  const fb = $('#friendBadge'); fb.textContent = S.incoming.length; fb.classList.toggle('hidden', !S.incoming.length);
  const n = Object.values(S.unread).reduce((a, b) => a + b, 0);
  const cb = $('#chatBadge'); cb.textContent = n > 99 ? '99+' : n; cb.classList.toggle('hidden', !n);
}

// ---------- olaylar ----------
R.on('ready', connect);
R.on('open-dm', (name) => openChat(dmId(S.me, name)));
R.on('open-channel', (id) => openChat(id));
R.on('channels-changed', () => renderChannels());
R.on('voice-changed', () => { if (S.page === 'chat') { renderChannels(); if (isVoice(S.active)) renderLog(); } });
R.on('account', () => { if (R.config) { S.denied = false; S.messages = {}; S.unread = {}; connect(); } });
R.on('playing', (p) => { if (S.conn === 'on') send({ type: 'status', text: p ? 'Oynuyor: ' + p : '' }); });
R.on('played', (d) => { if (S.conn === 'on' && d.minutes > 0) send({ type: 'played', minutes: d.minutes }); });
R.on('page', (p) => {
  S.page = p;
  if (p === 'chat') { delete S.unread[S.active]; renderChannels(); renderLog(); badges(); }
  if (p === 'friends') render();
});
})();
