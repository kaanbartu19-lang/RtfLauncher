// Admin paneli — rol tabanlı; genel bakış, oyuncular, RC, kayıtlar, mağaza, kodlar, bildirimler,
// etkinlikler, haberler, sunucular, sohbet, şikâyetler, ekonomi ayarları, kurulum setleri, yetkililer
(() => {
const R = window.RTF;
const { $, el, txt } = R;
const fmt = (n) => new Intl.NumberFormat('tr-TR').format(n || 0);
const hours = (m) => m >= 60 ? Math.floor(m / 60) + ' sa' : (m || 0) + ' dk';
const S = () => R.srv.state;
const send = (o) => R.srv.send(o);
const call = (op, a) => R.call(op, a);
const dt = (t) => t ? new Date(t).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';
const btn = (label, cls, fn) => { const b = el('button', 'mr-btn ' + (cls || ''), label); b.onclick = fn; return b; };
const L = (t, c) => { const l = txt('label', 'fld', t); l.append(c); return l; };
const inp = (ph, v, type) => { const i = el('input'); if (type) i.type = type; i.placeholder = ph || ''; if (v != null) i.value = v; return i; };
const cardEl = (title, sub) => { const c = el('section', 'set-card'); if (title) c.append(txt('h2', '', title)); if (sub) c.append(txt('p', 'muted small', sub)); return c; };
async function safe(fn, ok) { try { const r = await fn(); if (ok) R.toast(typeof ok === 'function' ? ok(r) : ok); return r; } catch (e) { R.toast(e.message); return null; } }
const RAR = { common: ['Sıradan', '#9aa3ad'], rare: ['Nadir', '#3e9bff'], epic: ['Destansı', '#b05cff'], legendary: ['Efsanevi', '#ffaa2b'] };
const TN = { cape: 'Pelerin', wings: 'Kanat', hat: 'Şapka', aura: 'Aura' };
const DUR = [['1 saat', 3600e3], ['1 gün', 86400e3], ['7 gün', 7 * 86400e3], ['30 gün', 30 * 86400e3], ['Kalıcı', 0]];

// iki aşamalı onay (K7)
function confirmDialog(title, text, okLabel, onOk, typed) {
  R.modal((box, close) => {
    box.append(txt('h2', '', title), txt('p', '', text));
    let t = null;
    if (typed) { t = inp('Onaylamak için "' + typed + '" yaz'); box.append(t); }
    const a = el('div', 'modal-actions');
    a.append(txt('button', 'ghost', 'Vazgeç'), txt('button', 'primary red', okLabel));
    a.children[0].onclick = close;
    a.children[1].onclick = async () => { if (typed && t.value.trim().toUpperCase() !== typed.toUpperCase()) return R.toast('Onay metni eşleşmedi.'); close(); await onOk(); };
    box.append(a);
  });
}

// ---------- düzen ----------
const TABS = [
  ['overview', 'Genel bakış', 'users', '<path d="M4 13h6V4H4zm0 7h6v-5H4zm10 0h6v-9h-6zm0-16v5h6V4z"/>'],
  ['users', 'Oyuncular', 'users', '<path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0zm15-9a3 3 0 1 0 0-6M18 20h4a6 6 0 0 0-4-5.6"/>'],
  ['rc', 'RC gönder', 'rc', '<circle cx="12" cy="12" r="9"/><path d="M9 8h4a2 2 0 0 1 0 4H9zm0 4l4 4"/>'],
  ['log', 'İşlem kaydı', 'log', '<path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5"/>'],
  ['shop', 'Kozmetikler', 'shop', '<path d="M8 2l4 2 4-2 6 4-3 4-2-1v13H7V9L5 10 2 6z"/>'],
  ['crates', 'Kasa · Paket', 'shop', '<path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/>'],
  ['promo', 'Promosyon kodları', 'promo', '<path d="M3 7h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM10 7v12"/>'],
  ['notify', 'Duyuru ve bildirim', 'notify', '<path d="M3 10v4h3l6 5V5L6 10zM15 8.5v7a4 4 0 0 0 0-7z"/>'],
  ['events', 'Etkinlikler', 'events', '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'],
  ['news', 'Haberler', 'news', '<path d="M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 9h7M7 13h7"/>'],
  ['servers', 'Sunucular', 'servers', '<path d="M3 4h18v6H3zm0 10h18v6H3z"/>'],
  ['chat', 'Sohbet', 'chat', '<path d="M4 4h16v12H9l-5 4z"/>'],
  ['reports', 'Şikâyetler', 'reports', '<path d="M5 21V4h11l-1 4 5 1-2 6H7"/>'],
  ['economy', 'Ekonomi ayarları', 'config', '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'],
  ['presets', 'Kurulum setleri', 'presets', '<path d="M12 3l8 4-8 4-8-4zM4 12l8 4 8-4M4 17l8 4 8-4"/>'],
  ['staff', 'Yetkililer', 'owner', '<path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z"/>']
];
let tab = 'overview', perms = [], role = null;
const can = (p) => p === 'owner' ? role === 'Sahip' : (perms.includes('*') || perms.includes(p));
const page = $('#page-admin');
page.innerHTML = '';
const head = el('div', 'adm-head'); head.append(txt('h1', '', 'Admin Paneli'), txt('span', 'conn', '')); head.lastChild.id = 'admConn';
const roleTag = txt('span', 'adm-role', ''); head.append(roleTag);
const wrap = el('div', 'adm-wrap'); const nav = el('nav', 'adm-nav'); const body = el('div', 'adm-body'); body.id = 'admBody';
wrap.append(nav, body); page.append(head, wrap);
function drawNav() {
  nav.innerHTML = '';
  TABS.filter(t => can(t[2])).forEach(([k, l, , icon]) => {
    const b = el('button', 'adm-nav-i' + (tab === k ? ' on' : ''), '<svg viewBox="0 0 24 24">' + icon + '</svg>');
    b.append(txt('span', '', l));
    if (k === 'reports' && openReports) b.append(txt('b', 'badge', String(openReports)));
    b.onclick = () => { tab = k; drawNav(); render(); };
    nav.append(b);
  });
}
let openReports = 0;
async function render() {
  const c = $('#admConn'); c.className = 'conn ' + (R.srv.online ? 'on' : 'err'); c.textContent = R.srv.online ? 'Sunucuya bağlı' : 'Bağlı değil';
  body.innerHTML = '';
  if (!S().admin || !R.srv.online) { body.append(el('div', 'mr-empty', 'Bu sayfayı görmek için yetkili olmalı ve sunucuya bağlı olmalısın.')); return; }
  if (!perms.length) { const o = await safe(() => call('overview')); if (o) { perms = o.perms || []; role = o.role; roleTag.textContent = role || ''; drawNav(); } }
  const fn = VIEWS[tab]; if (fn) await fn(body);
}
const VIEWS = {};

// ---------- genel bakış ----------
VIEWS.overview = async (b) => {
  const o = await safe(() => call('adm_overview')); if (!o) return;
  openReports = o.reportsOpen; drawNav();
  const stats = el('div', 'adm-kpis');
  [['Toplam oyuncu', fmt(o.total), ''], ['Şu an çevrimiçi', fmt(o.online), 'g'], ['Bugün giren', fmt(o.today), ''], ['Bugün yeni', fmt(o.newToday), ''],
   ['Dolaşımdaki RC', fmt(o.rcTotal), 'y'], ['Toplam oynama', hours(o.playTotal), ''], ['Açık şikâyet', fmt(o.reportsOpen), o.reportsOpen ? 'r' : ''], ['Yasaklı', fmt(o.banned), '']]
    .forEach(([l, v, c]) => { const s = el('div', 'kpi ' + c); s.append(txt('small', '', l), txt('b', '', v)); stats.append(s); });
  b.append(stats);
  const row = el('div', 'adm-2col');
  const ch = cardEl('Son 7 gün aktif oyuncu');
  const max = Math.max(1, ...o.days.map(d => d.count));
  const bars = el('div', 'bars');
  o.days.forEach(d => { const c = el('div', 'bar'); const f = el('i'); f.style.height = Math.max(4, d.count / max * 100) + '%'; f.title = d.count + ' oyuncu'; c.append(txt('em', '', d.count), f, txt('small', '', new Date(d.day).toLocaleDateString('tr-TR', { weekday: 'short' }))); bars.append(c); });
  ch.append(bars);
  const flow = cardEl('Son 7 gün RC akışı');
  const fl = el('div', 'flow'); fl.append(txt('div', 'in', '+' + fmt(o.rcFlow.in) + ' RC kazanıldı'), txt('div', 'out', '−' + fmt(o.rcFlow.out) + ' RC harcandı'));
  flow.append(fl);
  const top = cardEl('En çok sahip olunan kozmetikler');
  if (!o.topItems.length) top.append(txt('div', 'soc-empty', 'Henüz kozmetik yok.'));
  o.topItems.forEach((it, i) => { const r = el('div', 'top-row'); r.append(txt('span', 'lb-rank', i + 1), txt('b', '', it.name), txt('span', 'muted', it.owners + ' kişi')); r.children[1].style.color = (RAR[it.rarity] || RAR.common)[1]; top.append(r); });
  const left = el('div', 'rw-col'); left.append(ch, flow); row.append(left, top); b.append(row);
};

// ---------- oyuncular ----------
let users = [], uq = '', usort = 'online';
VIEWS.users = async (b) => {
  users = await safe(() => call('adm_users')) || [];
  const bar = el('div', 'pc-bar');
  const sl = el('label', 'mr-search'); sl.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';
  const si = inp('Oyuncu ara...', uq); si.oninput = () => { uq = si.value.toLowerCase(); draw(); }; sl.append(si);
  const so = el('select', 'sel'); [['online', 'Çevrimiçi önce'], ['rc', 'RC'], ['level', 'Seviye'], ['play', 'Oynama'], ['new', 'En yeni'], ['seen', 'Son görülme']].forEach(([v, l]) => so.append(new Option(l, v))); so.value = usort; so.onchange = () => { usort = so.value; draw(); };
  bar.append(sl, so, btn('Yenile', 'ghost', () => render()));
  const table = el('div', 'pc-table');
  const hd = el('div', 'pc-row adm-urow pc-headrow'); ['Oyuncu', 'Seviye', 'RC', 'Oynama', 'Durum', ''].forEach(h => hd.append(txt('span', '', h))); table.append(hd);
  const list = el('div'); table.append(list); b.append(bar, table);
  function draw() {
    list.innerHTML = '';
    const sorted = users.filter(u => u.name.toLowerCase().includes(uq)).sort((x, y) => usort === 'rc' ? y.rc - x.rc : usort === 'level' ? y.level - x.level : usort === 'play' ? y.playMinutes - x.playMinutes : usort === 'new' ? y.created - x.created : usort === 'seen' ? y.lastSeen - x.lastSeen : (y.online - x.online) || x.name.localeCompare(y.name));
    sorted.slice(0, 300).forEach(u => {
      const r = el('div', 'pc-row adm-urow');
      const n = el('div', 'pc-name'); n.append(R.head(u.name, u.online));
      const t = el('div'); t.append(txt('b', '', u.name), txt('small', '', u.online ? 'Çevrimiçi' : 'Son: ' + (u.lastSeen ? R.ago(u.lastSeen) : '—'))); n.append(t);
      const tags = el('div', 'adm-tags');
      if (u.role) tags.append(txt('span', 'pill ok', { owner: 'Sahip', admin: 'Admin', mod: 'Moderatör', support: 'Destek' }[u.role]));
      if (u.verified) tags.append(txt('span', 'pill', 'Doğrulanmış'));
      if (u.banned) tags.append(txt('span', 'pill bad', 'Yasaklı'));
      if (u.muted) tags.append(txt('span', 'pill warn', 'Susturulmuş'));
      r.append(n, txt('span', 'pc-ver', String(u.level)), txt('span', 'pc-ver', fmt(u.rc)), txt('span', 'pc-ver', hours(u.playMinutes)), tags, btn('Yönet', 'ghost sm', () => userDialog(u.name)));
      list.append(r);
    });
    if (!list.children.length) list.append(el('div', 'soc-empty', 'Oyuncu bulunamadı.'));
  }
  draw();
};
async function userDialog(name) {
  const u = await safe(() => call('adm_user', { name })); if (!u) return;
  R.modal((box, close) => {
    box.classList.add('wide', 'adm-user');
    const top = el('div', 'au-top'); top.append(R.head(u.name, u.online));
    const t = el('div'); t.append(R.styledName(u.name, u.style, 'h2'), txt('small', 'muted', 'Seviye ' + u.level + ' · ' + fmt(u.rc) + ' RC · ' + hours(u.playMinutes) + ' oynadı · katılım ' + dt(u.created) + (u.invitedBy ? ' · davet eden: ' + u.invitedBy : '') + ' · ' + u.devices + ' cihaz'));
    top.append(t); box.append(top);
    const acts = el('div', 'au-acts');
    if (can('rc')) acts.append(btn('RC gönder / düş', '', () => { close(); tab = 'rc'; drawNav(); render().then(() => R.emit('adm-rc-target', u.name)); }));
    if (can('mute')) acts.append(btn(u.muted ? 'Susturmayı kaldır' : 'Sustur', 'ghost', () => u.muted ? safe(() => call('adm_mute', { name: u.name, muted: false }), 'Susturma kaldırıldı.').then(close) : timedDialog('Sustur', u.name, (until, reason) => call('adm_mute', { name: u.name, muted: true, until, reason }))));
    if (can('ban') && u.roleKey !== 'owner') acts.append(btn(u.banned ? 'Yasağı kaldır' : 'Yasakla', u.banned ? 'ghost' : 'red', () => u.banned ? safe(() => call('adm_ban', { name: u.name, banned: false }), 'Yasak kaldırıldı.').then(close) : timedDialog('Yasakla', u.name, (until, reason) => call('adm_ban', { name: u.name, banned: true, until, reason }), true)));
    if (can('gift')) acts.append(btn('Kozmetik ver / al', 'ghost', () => giftDialog(u)));
    if (role === 'Sahip' && u.roleKey !== 'owner') {
      const sel = el('select', 'sel'); [['', 'Yetki yok'], ['support', 'Destek'], ['mod', 'Moderatör'], ['admin', 'Admin']].forEach(([v, l]) => sel.append(new Option(l, v))); sel.value = u.roleKey || '';
      sel.onchange = () => confirmDialog('Yetki değişsin mi?', u.name + ' kişisinin yetkisi "' + sel.options[sel.selectedIndex].text + '" olacak.', 'Değiştir', () => safe(() => call('adm_role', { name: u.name, role: sel.value || null }), 'Yetki güncellendi.'));
      acts.append(sel);
    }
    box.append(acts);
    const cols = el('div', 'au-cols');
    const owned = el('div', 'au-box'); owned.append(txt('h3', '', 'Kozmetikleri (' + u.ownedItems.length + ')'));
    u.ownedItems.forEach(it => { const x = txt('span', 'chip', it.name); x.style.borderColor = (RAR[it.rarity] || RAR.common)[1]; owned.append(x); });
    if (u.banned) owned.append(txt('p', 'bad', 'Yasaklı' + (u.banUntil ? ' · bitiş ' + dt(u.banUntil) : ' (kalıcı)') + (u.banReason ? ' · ' + u.banReason : '')));
    if (u.muteUntil) owned.append(txt('p', 'warn', 'Susturma bitişi: ' + dt(u.muteUntil)));
    const notes = el('div', 'au-box'); notes.append(txt('h3', '', 'Yetkili notları'));
    const nl = el('div', 'au-notes');
    const drawNotes = (list) => { nl.innerHTML = ''; if (!list.length) nl.append(txt('small', 'muted', 'Not yok.')); list.slice().reverse().forEach(n => { const r = el('div', 'au-note'); r.append(txt('b', '', n.by), txt('small', 'muted', ' · ' + dt(n.time)), txt('p', '', n.text)); nl.append(r); }); };
    drawNotes(u.notes);
    const nf = el('form', 'inline-form'); const ni = inp('Not ekle (sadece yetkililer görür)'); nf.append(ni, btn('Ekle', '', () => {}));
    nf.onsubmit = async (e) => { e.preventDefault(); if (!ni.value.trim()) return; const r = await safe(() => call('adm_note', { name: u.name, text: ni.value })); if (r) { ni.value = ''; drawNotes(r); } };
    notes.append(nl, nf);
    cols.append(owned, notes); box.append(cols);
    const lg = el('div', 'au-box'); lg.append(txt('h3', '', 'Son hareketler'));
    const ll = el('div', 'au-log'); u.log.slice(0, 40).forEach(l => ll.append(logRow(l))); if (!u.log.length) ll.append(txt('small', 'muted', 'Kayıt yok.'));
    lg.append(ll); box.append(lg);
    const a = el('div', 'modal-actions'); a.append(el('span'), btn('Kapat', 'ghost', close)); box.append(a);
  });
}
function timedDialog(verb, name, fn, danger) {
  R.modal((box, close) => {
    box.append(txt('h2', '', name + ' · ' + verb));
    const seg = el('div', 'seg'); let dur = DUR[1][1];
    DUR.forEach(([l, v]) => { const b = txt('button', v === dur ? 'on' : '', l); b.type = 'button'; b.onclick = () => { dur = v; seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); }; seg.append(b); });
    const why = inp('Sebep'); why.maxLength = 120;
    box.append(L('Süre', seg), L('Sebep', why));
    const a = el('div', 'modal-actions'); a.append(btn('Vazgeç', 'ghost', close), btn(verb, danger ? 'red' : '', async () => {
      const go = async () => { const r = await safe(() => fn(dur ? Date.now() + dur : null, why.value), name + ': ' + verb.toLowerCase() + ' işlemi uygulandı.'); if (r) { close(); render(); } };
      if (danger && !dur) confirmDialog('Kalıcı yasak', name + ' kalıcı olarak yasaklanacak.', 'Yasakla', go, name); else go();
    }));
    box.append(a);
  });
}
function giftDialog(u) {
  const shop = S().shop || []; const own = new Set(u.ownedItems.map(x => x.id));
  R.modal((box, close) => {
    box.append(txt('h2', '', u.name + ' · kozmetik ver / al'));
    const list = el('div', 'pick-list');
    shop.forEach(it => { const has = own.has(it.id); const b = txt('button', 'pick' + (has ? ' on' : ''), (has ? '✓ ' : '+ ') + it.name); b.style.borderColor = (RAR[it.rarity] || RAR.common)[1];
      b.onclick = async () => { const r = await safe(() => call('adm_gift', { name: u.name, id: it.id, remove: has }), has ? 'Kozmetik geri alındı.' : 'Kozmetik verildi.'); if (r) close(); }; list.append(b); });
    if (!shop.length) list.append(txt('p', 'muted', 'Mağazada kozmetik yok.'));
    box.append(list); const a = el('div', 'modal-actions'); a.append(el('span'), btn('Kapat', 'ghost', close)); box.append(a);
  });
}
const OP_TR = { rc: 'RC', adm_rc: 'RC gönderimi', ban: 'Yasak', unban: 'Yasak kaldırma', mute: 'Susturma', unmute: 'Susturma kaldırma', role: 'Yetki', gift: 'Kozmetik verme', gift_remove: 'Kozmetik alma', promo_save: 'Kod oluşturma', promo_remove: 'Kod silme', promo_use: 'Kod kullanımı', notify: 'Bildirim', notify_schedule: 'Zamanlanmış bildirim', config: 'Ayar değişikliği', shop_add: 'Kozmetik ekleme', shop_edit: 'Kozmetik düzenleme', shop_meta: 'Mağaza ayarı', crate_save: 'Kasa', bundle_save: 'Paket', trade: 'Takas', report_close: 'Şikâyet kapatma' };
function logRow(l) {
  const r = el('div', 'log-row');
  r.append(txt('small', 'muted', dt(l.time)), txt('b', '', l.by));
  let d = OP_TR[l.op] || l.op;
  if (l.target) d += ' → ' + l.target;
  if (l.amount != null) d += ' · ' + (l.amount > 0 ? '+' : '') + fmt(l.amount) + ' RC';
  if (l.reason) d += ' · ' + l.reason;
  if (l.code) d += ' · ' + l.code; if (l.item) d += ' · ' + l.item; if (l.text) d += ' · "' + String(l.text).slice(0, 60) + '"';
  if (l.count) d += ' · ' + l.count + ' kişi';
  const s = txt('span', '', d); if (l.amount < 0) s.classList.add('neg'); else if (l.amount > 0) s.classList.add('pos');
  r.append(s); return r;
}

// ---------- RC gönder ----------
let rcTarget = '';
R.on('adm-rc-target', (n) => { rcTarget = n; const i = document.querySelector('#rcName'); if (i) { i.value = n; i.dispatchEvent(new Event('input')); } });
VIEWS.rc = async (b) => {
  const c = cardEl('RC gönder', 'Tek bir oyuncuya, çevrimiçi olanlara ya da herkese RC gönder. Eksi miktar yazarsan RC düşülür. Oyuncuya sebebiyle birlikte bildirim gider.');
  const seg = el('div', 'seg'); let target = 'one';
  [['one', 'Tek oyuncu'], ['many', 'Seçili oyuncular'], ['online', 'Çevrimiçi olanlar'], ['all', 'Herkes']].forEach(([k, l]) => { const x = txt('button', k === target ? 'on' : '', l); x.type = 'button'; x.onclick = () => { target = k; seg.querySelectorAll('button').forEach(y => y.classList.toggle('on', y === x)); who.classList.toggle('hidden', k === 'online' || k === 'all'); }; seg.append(x); });
  const who = inp('Oyuncu adı (birden fazlaysa virgülle)', rcTarget); who.id = 'rcName';
  const amt = inp('Miktar', 100, 'number');
  const quick = el('div', 'quick-amts'); [50, 100, 250, 500, 1000, -100].forEach(v => { const x = txt('button', '', (v > 0 ? '+' : '') + v); x.type = 'button'; x.onclick = () => amt.value = v; quick.append(x); });
  const why = inp('Sebep (oyuncu görür) · ör: Build yarışması birincisi'); why.maxLength = 120;
  const preview = txt('p', 'muted small', '');
  const upd = () => { const n = Number(amt.value) || 0; preview.textContent = target === 'all' ? 'Herkese ' + n + ' RC gidecek.' : target === 'online' ? 'Çevrimiçi herkese ' + n + ' RC gidecek.' : (who.value.split(',').filter(x => x.trim()).length || 0) + ' kişiye ' + n + ' RC gidecek.'; };
  [amt, who].forEach(x => x.oninput = upd); seg.onclick = upd; upd();
  const go = btn('Gönder', 'big', async () => {
    const n = Math.trunc(Number(amt.value)); if (!n) return R.toast('Miktar gir.');
    const names = who.value.split(',').map(x => x.trim()).filter(Boolean);
    const args = target === 'online' || target === 'all' ? { target, amount: n, reason: why.value } : { names, amount: n, reason: why.value };
    if (!(target === 'online' || target === 'all') && !names.length) return R.toast('Oyuncu adı yaz.');
    const doIt = async () => { const r = await safe(() => call('adm_rc', args), (x) => x.count + ' kişiye ' + n + ' RC gönderildi.'); if (r) { why.value = ''; render(); } };
    if (target === 'all' || target === 'online' || Math.abs(n) >= 1000 || names.length > 3) confirmDialog('Emin misin?', preview.textContent + (why.value ? ' Sebep: ' + why.value : ''), 'Gönder', doIt, Math.abs(n) >= 5000 || target === 'all' ? 'ONAYLA' : null);
    else doIt();
  });
  c.append(L('Kime', seg), who, L('Miktar', amt), quick, L('Sebep', why), preview, go);
  const h = cardEl('Son RC hareketleri');
  const log = await safe(() => call('adm_log', { kind: 'rc' })) || [];
  const ll = el('div', 'au-log'); log.slice(0, 60).forEach(l => ll.append(logRow(l))); if (!log.length) ll.append(txt('small', 'muted', 'Kayıt yok.'));
  h.append(ll);
  const row = el('div', 'adm-2col'); row.append(c, h); b.append(row);
};

// ---------- işlem kaydı ----------
let logKind = 'all', logQ = '';
VIEWS.log = async (b) => {
  const bar = el('div', 'pc-bar');
  const seg = el('div', 'mini-tabs'); [['all', 'Tümü'], ['admin', 'Yetkili işlemleri'], ['rc', 'RC hareketleri']].forEach(([k, l]) => { const x = txt('button', k === logKind ? 'on' : '', l); x.onclick = () => { logKind = k; render(); }; seg.append(x); });
  const q = inp('Oyuncu, yetkili ya da sebep ara', logQ); let t; q.oninput = () => { clearTimeout(t); t = setTimeout(() => { logQ = q.value; render(); }, 350); };
  bar.append(seg, q);
  const list = await safe(() => call('adm_log', { kind: logKind, q: logQ })) || [];
  const c = el('section', 'set-card'); const ll = el('div', 'au-log tall'); list.forEach(l => ll.append(logRow(l))); if (!list.length) ll.append(txt('div', 'soc-empty', 'Kayıt yok.'));
  c.append(ll); b.append(bar, c);
};

// ---------- haberler ----------
function renderNews(body) {
  const cur = (R.srv.state.news && R.srv.state.news.length) ? R.srv.state.news : null;
  const items = (cur || R.config.news).map(n => ({ ...n }));
  const card = el('div', 'set-card');
  card.append(txt('h2', '', 'Ana sayfa haberleri'), txt('p', 'muted small', cur ? 'Sunucudaki haberler herkesin launcher\'ında görünüyor.' : 'Şu an launcher\'daki varsayılan haberler görünüyor. Kaydedince sunucudaki haberler herkese gider.'));
  const list = el('div', 'news-edit');
  function draw() {
    list.innerHTML = '';
    items.forEach((n, i) => {
      const r = el('div', 'news-item');
      const t = el('input'); t.value = n.title; t.placeholder = 'Başlık'; t.oninput = () => { n.title = t.value; };
      const d = el('input'); d.value = n.date; d.placeholder = 'Tarih'; d.oninput = () => { n.date = d.value; };
      const x = el('textarea'); x.rows = 2; x.value = n.text; x.placeholder = 'Metin'; x.oninput = () => { n.text = x.value; };
      const im = el('input'); im.value = /^https:/.test(n.image || '') ? n.image : ''; im.placeholder = 'Resim adresi (https://…, boşsa varsayılan)'; im.oninput = () => { n.image = im.value; };
      const del = txt('button', 'mr-btn red sm', 'Sil'); del.onclick = () => { items.splice(i, 1); draw(); };
      const top = el('div', 'inline'); top.append(t, d, del);
      r.append(top, x, im); list.append(r);
    });
  }
  draw();
  const a = el('div', 'inline');
  const add = txt('button', 'mr-btn ghost', '+ Haber ekle'); add.onclick = () => { items.push({ title: '', text: '', date: new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' }), image: '' }); draw(); };
  const save = txt('button', 'mr-btn', 'Kaydet ve yayınla'); save.onclick = () => send({ type: 'admin_news', news: items.filter(n => n.title.trim()) });
  const reset = txt('button', 'mr-btn ghost', 'Varsayılana dön'); reset.onclick = () => send({ type: 'admin_news', news: null });
  a.append(add, save, reset);
  card.append(list, a);
  body.append(card);
}

// ---------- kozmetikler ----------
function renderShop(body) {
  const RAR = R.RARITY, TN = R.TYPE_NAME;
  const card = el('div', 'set-card');
  const top = el('div', 'inline'); top.style.justifyContent = 'space-between';
  top.append(txt('h2', '', 'Kozmetikler'));
  const add = el('button', 'mr-btn', '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Yeni kozmetik yükle'); add.onclick = () => itemDialog(null);
  top.append(add);
  card.append(top, txt('p', 'muted small', 'Pelerin ve kanatlar Minecraft pelerin formatında (64x32 ya da katları, ör. 512x256) yüklenir. Normal bir resim yüklersen pelerin formatına otomatik dönüştürülür. Şapkalar skin formatında (64x64; şapka katmanı kullanılır) ya da düz resim olarak yüklenebilir.'));
  const table = el('div', 'pc-table');
  const head = el('div', 'pc-row shop-row pc-headrow');
  ['Kozmetik', 'Kategori', 'Nadirlik', 'Fiyat', ''].forEach(h => head.append(txt('span', '', h)));
  table.append(head);
  const list = R.srv.state.shop;
  if (!list.length) table.append(el('div', 'soc-empty', 'Henüz kozmetik yok.'));
  list.forEach(it => {
    const r = el('div', 'pc-row shop-row');
    const nm = el('div', 'pc-name'); const th = el('div', 'pc-ic'); nm.append(th);
    R.cosImg(it).then(async src => { const im = src ? await R.loadImg(src).catch(() => null) : null; th.innerHTML = ''; th.append(R.cosThumb(it, im, 40)); });
    nm.append(txt('b', '', it.name));
    if (it.featured) nm.append(txt('span', 'pill ok', 'Öne çıkan'));
    if (it.onSale) nm.append(txt('span', 'pill warn', 'İndirimde'));
    if (it.limitedUntil && it.limitedUntil > Date.now()) nm.append(txt('span', 'pill', 'Sınırlı'));
    const rar = txt('span', 'pc-ver', (RAR[it.rarity] || RAR.common).name); rar.style.color = (RAR[it.rarity] || RAR.common).color;
    const e = txt('button', 'mr-btn ghost sm', 'Düzenle'); e.onclick = () => itemDialog(it);
    const d = txt('button', 'mr-btn red sm', 'Sil'); d.onclick = () => R.modal((box, close) => {
      box.append(txt('h2', '', it.name + ' silinsin mi?'), txt('p', '', 'Bu kozmetik mağazadan ve satın alan herkesin gardırobundan kaldırılır. Geri alınamaz.'));
      const a = el('div', 'modal-actions'); const c = txt('button', 'ghost', 'Vazgeç'); c.onclick = close;
      const ok = txt('button', 'primary red', 'Sil'); ok.onclick = () => { send({ type: 'admin_shop_remove', id: it.id }); close(); };
      a.append(c, ok); box.append(a);
    });
    const m = txt('button', 'mr-btn ghost sm', 'Satış'); m.onclick = () => metaDialog(it);
    const a = el('div', 'adm-acts'); a.append(m, e, d);
    r.append(nm, txt('span', 'muted', TN[it.type]), rar, txt('span', 'pc-ver', fmt(it.price) + ' RC' + (it.onSale ? ' (' + fmt(it.basePrice) + ')' : '')), a);
    table.append(r);
  });
  card.append(table);
  body.append(card);
}

// resmi oyunun formatına dönüştür
function avgColor(img) {
  const c = document.createElement('canvas'); c.width = 1; c.height = 1;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0, 1, 1);
  const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
}
function drawCover(g, img, x, y, w, h) {
  const r = Math.max(w / img.width, h / img.height);
  const sw = w / r, sh = h / r;
  g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, x, y, w, h);
}
function toCape(img) {
  if (img.width === img.height * 2 && img.width % 64 === 0 && img.width <= 1024) return { img, converted: false };
  const S = 8, c = document.createElement('canvas'); c.width = 64 * S; c.height = 32 * S;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = true;
  const [r, gg, b] = avgColor(img);
  g.fillStyle = `rgb(${r * 0.55 | 0},${gg * 0.55 | 0},${b * 0.55 | 0})`; g.fillRect(0, 0, c.width, c.height);
  drawCover(g, img, 1 * S, 1 * S, 10 * S, 16 * S);           // dış yüz (arkadan görünen)
  g.globalAlpha = 0.5; drawCover(g, img, 12 * S, 1 * S, 10 * S, 16 * S); g.globalAlpha = 1; // iç yüz
  drawCover(g, img, 22 * S, 0, 24 * S, 22 * S);              // kanat (elytra) bölgesi
  return { img: c, converted: true };
}
function toHat(img) {
  if (img.width === 64 && (img.height === 64 || img.height === 32)) return { img, converted: false };
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = true;
  [32, 40, 48, 56].forEach(x => drawCover(g, img, x, 8, 8, 8)); // şapka katmanının 4 yanı
  drawCover(g, img, 40, 0, 8, 8);                                // üstü
  return { img: c, converted: true };
}
function toSprite(img) {
  const s = Math.min(32, Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = s; c.height = s;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const r = Math.min(s / img.width, s / img.height);
  g.drawImage(img, (s - img.width * r) / 2, (s - img.height * r) / 2, img.width * r, img.height * r);
  return { img: c, converted: img.width > 32 || img.height > 32 };
}
const toData = (c) => c instanceof HTMLCanvasElement ? c.toDataURL('image/png') : (() => { const k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); return k.toDataURL('image/png'); })();

function itemDialog(it) {
  const RAR = R.RARITY, TN = R.TYPE_NAME;
  let pv = null;
  const close = R.modal((box, close) => {
    box.classList.add('wide');
    box.append(txt('h2', '', it ? 'Kozmetiği düzenle' : 'Yeni kozmetik yükle'));
    const cols = el('div', 'up-cols'); box.append(cols);
    const form = el('div', 'up-form'); const stage = el('div', 'wd-stage small'); cols.append(form, stage);

    const type = el('select'); Object.entries(TN).forEach(([k, l]) => { const o = txt('option', '', l); o.value = k; type.append(o); });
    const name = el('input'); name.placeholder = 'Ör: Anka Pelerini'; name.maxLength = 40;
    const rar = el('div', 'seg rar-seg'); let rarity = 'common';
    Object.entries(RAR).forEach(([k, v]) => { const b = txt('button', k === rarity ? 'on' : '', v.name); b.type = 'button'; b.style.setProperty('--rar', v.color); b.onclick = () => { rarity = k; rar.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); }; rar.append(b); });
    const price = el('input'); price.type = 'number'; price.min = 0; price.value = 300;
    const color = el('input'); color.type = 'color'; color.value = '#ff7a1a';
    const file = el('input'); file.type = 'file'; file.accept = 'image/png,image/jpeg,image/webp';
    const fileBtn = el('button', 'mr-btn ghost', '<svg viewBox="0 0 24 24"><path d="M12 19V7M7 12l5-5 5 5M4 3h16"/></svg>Resim seç'); fileBtn.type = 'button'; fileBtn.onclick = () => file.click();
    const fileInfo = txt('small', 'muted', it ? 'Resmi değiştirmek istemiyorsan boş bırak.' : 'PNG önerilir.');
    const L = (t, c) => { const l = txt('label', '', t); l.append(c); return l; };
    const colorRow = L('Aura rengi', color);
    const fileRow = el('div', 'up-file'); fileRow.append(fileBtn, fileInfo);
    form.append(L('Kategori', type), L('Ad', name), L('Nadirlik', rar), L('Fiyat (RC)', price), colorRow, txt('label', '', 'Resim'), fileRow);

    let imgData = null;
    if (it) { type.value = it.type; type.disabled = true; name.value = it.name; rarity = it.rarity; price.value = it.basePrice != null ? it.basePrice : it.price; color.value = it.color || '#ff7a1a';
      rar.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', Object.keys(RAR)[i] === rarity)); }

    pv = new R.Preview(stage, { width: 260, height: 340 });
    R.api.skinData().then(sk => pv && pv.setSkin(sk.src, sk.slim)).catch(() => pv && pv.setSkin('assets/default-skin.png', false));
    async function update() {
      if (!pv) return;
      colorRow.classList.toggle('hidden', type.value !== 'aura');
      const t = type.value;
      const src = imgData || (it ? await R.cosImg(it) : null);
      await pv.setBack(null); await pv.setHat(null); await pv.setAura(null);
      if (t === 'cape' || t === 'wings') { if (src) await pv.setBack(src, t); pv.view('back'); }
      else if (t === 'hat') { if (src) await pv.setHat(src); pv.view('front'); }
      else { await pv.setAura({ color: color.value, img: src }); pv.view('front'); }
    }
    type.onchange = () => { imgData = null; fileInfo.textContent = 'PNG önerilir.'; update(); };
    color.oninput = update;
    file.onchange = async () => {
      const f = file.files[0]; if (!f) return;
      if (f.size > 4 * 1024 * 1024) return R.toast('Dosya çok büyük (en fazla 4 MB).');
      const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
      const img = await R.loadImg(url).catch(() => null);
      if (!img) return R.toast('Resim okunamadı.');
      const t = type.value;
      const out = t === 'hat' ? toHat(img) : t === 'aura' ? toSprite(img) : toCape(img);
      imgData = toData(out.img);
      if (imgData.length > 700000) { imgData = null; return R.toast('Dönüştürülen resim 500 KB\'ı geçiyor. Daha küçük bir resim seç.'); }
      fileInfo.textContent = f.name + ' · ' + img.width + 'x' + img.height + (out.converted ? ' → oyun formatına dönüştürüldü' : ' · format uygun');
      update();
    };
    const a = el('div', 'modal-actions');
    const c = txt('button', 'ghost', 'Vazgeç'); c.onclick = close;
    const ok = txt('button', 'primary', it ? 'Kaydet' : 'Yayınla');
    ok.onclick = () => {
      if (!name.value.trim()) return R.toast('Kozmetiğe bir ad ver.');
      if (!it && !imgData && type.value !== 'aura') return R.toast('Resim seç.');
      send({ type: 'admin_shop_save', item: { id: it ? it.id : undefined, type: type.value, name: name.value.trim(), rarity, price: Number(price.value), color: color.value, img: imgData || undefined } });
      close();
    };
    a.append(c, ok); box.append(a);
    update();
  });
  const obs = new MutationObserver(() => { if (document.querySelector('#modal').classList.contains('hidden')) { if (pv) { pv.dispose(); pv = null; } document.querySelector('#modalBox').classList.remove('wide'); obs.disconnect(); } });
  obs.observe(document.querySelector('#modal'), { attributes: true });
}


// ---------- mağaza ----------
VIEWS.shop = (b) => renderShop(b);
function metaDialog(it) {
  R.modal((box, close) => {
    box.append(txt('h2', '', it.name + ' · satış ayarları'));
    const sale = inp('İndirimli fiyat (boş = indirim yok)', it.onSale ? it.price : '', 'number');
    const sd = el('select', 'sel'); [['', 'Süresiz'], [86400e3, '1 gün'], [3 * 86400e3, '3 gün'], [7 * 86400e3, '7 gün']].forEach(([v, l]) => sd.append(new Option(l, v)));
    const feat = el('input'); feat.type = 'checkbox'; feat.checked = !!it.featured;
    const lim = el('select', 'sel'); [['', 'Sınırsız'], [86400e3, '1 gün'], [3 * 86400e3, '3 gün'], [7 * 86400e3, '1 hafta (haftalık mağaza)']].forEach(([v, l]) => lim.append(new Option(l, v)));
    const hid = el('input'); hid.type = 'checkbox'; hid.checked = !!it.hidden;
    const set = inp('Set adı (aynı setteki kozmetikler birlikte gösterilir)', it.set || '');
    const ck = (c, l) => { const w = el('label', 'ck'); w.append(c, txt('span', '', l)); return w; };
    box.append(L('İndirim', sale), L('İndirim süresi', sd), ck(feat, 'Öne çıkan (mağazanın en üstünde)'), L('Sınırlı süre satış', lim), ck(hid, 'Satıştan kaldır (sahip olanlarda kalır)'), set);
    const a = el('div', 'modal-actions'); a.append(btn('Vazgeç', 'ghost', close), btn('Kaydet', '', async () => {
      const r = await safe(() => call('adm_shop_meta', { id: it.id, salePrice: sale.value === '' ? null : Number(sale.value), saleUntil: sale.value === '' ? null : (sd.value ? Date.now() + Number(sd.value) : Date.now() + 3650 * 86400e3), featured: feat.checked, limitedUntil: lim.value ? Date.now() + Number(lim.value) : null, hidden: hid.checked, set: set.value }), 'Kaydedildi.');
      if (r) { close(); setTimeout(render, 300); }
    }));
    box.append(a);
  });
}
R.adminMeta = metaDialog;

// ---------- kasa / paket ----------
VIEWS.crates = async (b) => {
  const ex = await safe(() => call('store_extra')) || { crates: [], bundles: [] };
  const shop = S().shop || [];
  const picker = (sel) => { const list = el('div', 'pick-list'); shop.forEach(it => { const x = txt('button', 'pick' + (sel.has(it.id) ? ' on' : ''), it.name); x.style.borderColor = (RAR[it.rarity] || RAR.common)[1]; x.type = 'button'; x.onclick = () => { sel.has(it.id) ? sel.delete(it.id) : sel.add(it.id); x.classList.toggle('on'); }; list.append(x); }); return list; };
  const row = el('div', 'adm-2col');
  const cc = cardEl('Kasalar', 'Oyuncu RC ile kasa açar; içinden nadirlik şansına göre bir kozmetik çıkar. Sahip olduğu çıkarsa fiyatın %40\'ı iade edilir.');
  ex.crates.forEach(c => { const r = el('div', 'top-row'); r.append(txt('b', '', c.name), txt('span', 'muted', c.price + ' RC · ' + c.items.length + ' kozmetik'), el('div', 'grow'), btn('Düzenle', 'ghost sm', () => edit(c)), btn('Sil', 'red sm', () => confirmDialog('Kasa silinsin mi?', c.name, 'Sil', () => safe(() => call('adm_crate', { remove: c.id })).then(render)))); cc.append(r); });
  cc.append(btn('+ Yeni kasa', 'ghost', () => edit(null)));
  function edit(c) {
    const sel = new Set(c ? c.items.map(i => i.id) : []);
    R.modal((box, close) => { box.classList.add('wide'); box.append(txt('h2', '', c ? 'Kasayı düzenle' : 'Yeni kasa'));
      const n = inp('Kasa adı', c ? c.name : ''); const p = inp('Fiyat (RC)', c ? c.price : 150, 'number');
      box.append(L('Ad', n), L('Fiyat', p), txt('label', '', 'İçindeki kozmetikler'), picker(sel));
      const a = el('div', 'modal-actions'); a.append(btn('Vazgeç', 'ghost', close), btn('Kaydet', '', async () => { const r = await safe(() => call('adm_crate', { save: { id: c && c.id, name: n.value, price: Number(p.value), items: [...sel] } }), 'Kasa kaydedildi.'); if (r) { close(); render(); } })); box.append(a); });
  }
  const bc = cardEl('Paketler', 'Birden fazla kozmetiği tek fiyata, indirimli satar.');
  ex.bundles.forEach(p => { const r = el('div', 'top-row'); r.append(txt('b', '', p.name), txt('span', 'muted', p.price + ' RC · ' + p.items.length + ' kozmetik'), el('div', 'grow'), btn('Düzenle', 'ghost sm', () => editB(p)), btn('Sil', 'red sm', () => confirmDialog('Paket silinsin mi?', p.name, 'Sil', () => safe(() => call('adm_bundle', { remove: p.id })).then(render)))); bc.append(r); });
  bc.append(btn('+ Yeni paket', 'ghost', () => editB(null)));
  function editB(p) {
    const sel = new Set(p ? p.items.map(i => i.id) : []);
    R.modal((box, close) => { box.classList.add('wide'); box.append(txt('h2', '', p ? 'Paketi düzenle' : 'Yeni paket'));
      const n = inp('Paket adı', p ? p.name : ''); const pr = inp('Fiyat (RC)', p ? p.price : 500, 'number');
      box.append(L('Ad', n), L('Fiyat', pr), txt('label', '', 'İçindeki kozmetikler'), picker(sel));
      const a = el('div', 'modal-actions'); a.append(btn('Vazgeç', 'ghost', close), btn('Kaydet', '', async () => { const r = await safe(() => call('adm_bundle', { save: { id: p && p.id, name: n.value, price: Number(pr.value), items: [...sel] } }), 'Paket kaydedildi.'); if (r) { close(); render(); } })); box.append(a); });
  }
  row.append(cc, bc); b.append(row);
};

// ---------- promosyon ----------
VIEWS.promo = async (b) => {
  const list = await safe(() => call('adm_promo', {})) || [];
  const c = cardEl('Yeni kod', 'Oyuncular kodu Ödüller sayfasından kullanır.');
  const code = inp('KOD (ör: RTF2026)'); code.style.textTransform = 'uppercase';
  const rc = inp('RC ödülü', 100, 'number');
  const item = el('select', 'sel'); item.append(new Option('Kozmetik yok', '')); (S().shop || []).forEach(it => item.append(new Option(it.name, it.id)));
  const max = inp('Kullanım sınırı (0 = sınırsız)', 0, 'number');
  const exp = el('input'); exp.type = 'datetime-local';
  c.append(L('Kod', code), L('RC', rc), L('Kozmetik', item), L('Kullanım sınırı', max), L('Son kullanma (isteğe bağlı)', exp), btn('Oluştur', '', async () => { const r = await safe(() => call('adm_promo', { save: { code: code.value, rc: Number(rc.value), item: item.value || null, max: Number(max.value), expires: exp.value ? new Date(exp.value).getTime() : null } }), 'Kod oluşturuldu.'); if (r) render(); }));
  const lc = cardEl('Kodlar');
  if (!list.length) lc.append(txt('div', 'soc-empty', 'Henüz kod yok.'));
  list.forEach(p => { const r = el('div', 'top-row'); r.append(txt('b', 'mono', p.code), txt('span', 'muted', [p.rc ? p.rc + ' RC' : '', p.item ? ((S().shop || []).find(x => x.id === p.item) || {}).name : ''].filter(Boolean).join(' + ') + ' · ' + p.uses + (p.max ? '/' + p.max : '') + ' kullanım' + (p.expires ? ' · bitiş ' + dt(p.expires) : '')), el('div', 'grow'), btn('Kopyala', 'ghost sm', () => { navigator.clipboard.writeText(p.code); R.toast('Kopyalandı.'); }), btn('Sil', 'red sm', () => confirmDialog('Kod silinsin mi?', p.code, 'Sil', () => safe(() => call('adm_promo', { remove: p.code })).then(render)))); lc.append(r); });
  const row = el('div', 'adm-2col'); row.append(c, lc); b.append(row);
};

// ---------- duyuru / bildirim ----------
VIEWS.notify = async (b) => {
  const ac = cardEl('Ana sayfa duyurusu', 'Herkesin ana sayfasının üstünde görünür ve çevrimiçi olanlara açılır bildirim olarak gider.');
  const ta = el('textarea'); ta.rows = 3; ta.maxLength = 300; ta.placeholder = 'Örn: Bu akşam 21:00\'de survival etkinliği var!';
  if (S().announcement) ta.value = S().announcement.text || '';
  const a1 = el('div', 'inline'); a1.append(btn('Yayınla', '', () => { if (ta.value.trim()) { send({ type: 'admin_announce', text: ta.value.trim() }); } }), btn('Kaldır', 'ghost', () => send({ type: 'admin_announce', text: '' })));
  ac.append(ta, a1);
  const nc = cardEl('Bildirim gönder', 'Bildirim merkezine düşer (zil simgesi). Çevrimdışı olanlar açınca görür. İstersen ileri bir tarihe zamanla.');
  const tg = el('select', 'sel'); [['all', 'Herkes'], ['online', 'Çevrimiçi olanlar']].forEach(([v, l]) => tg.append(new Option(l, v))); tg.append(new Option('Tek oyuncu…', 'one'));
  const who = inp('Oyuncu adı'); who.classList.add('hidden'); tg.onchange = () => who.classList.toggle('hidden', tg.value !== 'one');
  const msg = el('textarea'); msg.rows = 3; msg.maxLength = 300; msg.placeholder = 'Bildirim metni';
  const at = el('input'); at.type = 'datetime-local';
  const pop = el('input'); pop.type = 'checkbox'; const popl = el('label', 'ck'); popl.append(pop, txt('span', '', 'Açılır pencere olarak da göster'));
  nc.append(L('Kime', tg), who, msg, L('Zamanla (isteğe bağlı)', at), popl, btn('Gönder', '', async () => {
    const target = tg.value === 'one' ? who.value.trim() : tg.value; if (!msg.value.trim()) return R.toast('Metin yaz.');
    const doIt = async () => { const r = await safe(() => call('adm_notify', { target, text: msg.value, at: at.value ? new Date(at.value).getTime() : null, popup: pop.checked }), (x) => x.scheduled ? 'Bildirim zamanlandı.' : x.count + ' kişiye gönderildi.'); if (r) { msg.value = ''; render(); } };
    if (target === 'all') confirmDialog('Herkese gönderilsin mi?', msg.value, 'Gönder', doIt); else doIt();
  }));
  const sc = cardEl('Zamanlanmış bildirimler');
  const sl = await safe(() => call('adm_scheduled', {})) || [];
  if (!sl.length) sc.append(txt('small', 'muted', 'Yok.'));
  sl.forEach((x, i) => { const r = el('div', 'top-row'); r.append(txt('b', '', dt(x.at)), txt('span', 'muted', x.target + ' · ' + x.text), el('div', 'grow'), btn('İptal', 'red sm', () => safe(() => call('adm_scheduled', { remove: i })).then(render))); sc.append(r); });
  const row = el('div', 'adm-2col'); const l = el('div', 'rw-col'); l.append(ac, sc); row.append(l, nc); b.append(row);
};

// ---------- etkinlikler ----------
VIEWS.events = async (b) => {
  const list = await safe(() => call('adm_events', {})) || [];
  const c = cardEl('Yeni etkinlik', 'Eklenince herkese bildirim gider ve Ödüller sayfasında görünür.');
  const t = inp('Başlık (ör: Build yarışması)'); const d = el('textarea'); d.rows = 3; d.placeholder = 'Açıklama'; const w = el('input'); w.type = 'datetime-local'; const rw = inp('Ödül (RC, bilgi amaçlı)', 0, 'number');
  c.append(L('Başlık', t), L('Zaman', w), L('Ödül', rw), d, btn('Ekle', '', async () => { if (!t.value || !w.value) return R.toast('Başlık ve zaman gir.'); const r = await safe(() => call('adm_events', { save: { title: t.value, desc: d.value, time: new Date(w.value).getTime(), reward: Number(rw.value) } }), 'Etkinlik eklendi.'); if (r) render(); }));
  const lc = cardEl('Etkinlikler');
  if (!list.length) lc.append(txt('div', 'soc-empty', 'Etkinlik yok.'));
  list.forEach(e => { const r = el('div', 'top-row'); r.append(txt('b', '', e.title), txt('span', 'muted', dt(e.time)), el('div', 'grow'), btn('Sil', 'red sm', () => safe(() => call('adm_events', { remove: e.id })).then(render))); lc.append(r); });
  const row = el('div', 'adm-2col'); row.append(c, lc); b.append(row);
};

// ---------- haberler ----------
VIEWS.news = (b) => renderNews(b);

// ---------- sunucular ----------
VIEWS.servers = async (b) => {
  const list = (await safe(() => call('adm_servers', {})) || []).map(x => ({ ...x }));
  const c = cardEl('Öne çıkan sunucular', 'Herkesin Sunucular sayfasında en üstte görünür. "Doğrudan katıl" ile oyun bu adrese bağlanarak açılır.');
  const box = el('div');
  const draw = () => { box.innerHTML = ''; list.forEach((s, i) => { const r = el('div', 'inline srv-edit'); const n = inp('Ad', s.name); n.oninput = () => s.name = n.value; const a = inp('Adres (ör: play.rtfmc.net)', s.address); a.oninput = () => s.address = a.value; const d = inp('Açıklama', s.desc || ''); d.oninput = () => s.desc = d.value; r.append(n, a, d, btn('Sil', 'red sm', () => { list.splice(i, 1); draw(); })); box.append(r); }); };
  draw();
  c.append(box, el('div', 'inline'));
  c.lastChild.append(btn('+ Sunucu', 'ghost', () => { list.push({ name: '', address: '', featured: true }); draw(); }), btn('Kaydet', '', () => safe(() => call('adm_servers', { list }), 'Sunucular kaydedildi.')));
  b.append(c);
};

// ---------- sohbet ----------
VIEWS.chat = async (b) => {
  const cfg = await safe(() => call('adm_chat', {})); if (!cfg) return;
  const c = cardEl('Sohbet ayarları');
  const slow = inp('Saniye', cfg.slowMode, 'number');
  const links = el('input'); links.type = 'checkbox'; links.checked = cfg.blockLinks; const ll = el('label', 'ck'); ll.append(links, txt('span', '', 'Herkese açık kanallarda link paylaşımını engelle'));
  const words = el('textarea'); words.rows = 5; words.value = cfg.badWords.join(', ');
  c.append(L('Yavaş mod (bir oyuncu kaç saniyede bir yazabilir, 0 = kapalı)', slow), ll, L('Yasaklı kelimeler (virgülle; yıldızla gizlenir)', words),
    btn('Kaydet', '', () => safe(() => call('adm_chat', { slowMode: Number(slow.value), blockLinks: links.checked, badWords: words.value.split(',').map(x => x.trim()).filter(Boolean) }), 'Sohbet ayarları kaydedildi.')));
  const ch = await safe(() => call('adm_channels', {})) || { text: [], voice: [] };
  const text = ch.text.map(x => ({ ...x })), voice = ch.voice.map(x => ({ ...x }));
  const d = cardEl('Temizlik', 'Tek mesaj silmek için Sohbet sayfasında mesajın üstüne gel.');
  const which = el('select'); text.forEach(t => { const o = txt('option', '', '#' + t.name); o.value = t.id === 'global' ? 'global' : 'ch:' + t.id; which.append(o); });
  d.append(L('Kanal', which), btn('Kanalı temizle', 'red', () => confirmDialog(which.selectedOptions[0].textContent + ' temizlensin mi?', 'Bu kanaldaki tüm mesajlar herkes için silinir.', 'Temizle', () => send({ type: 'admin_clear_chat', channel: which.value }), 'TEMİZLE')));
  const tc = cardEl('Metin kanalları', 'Herkese açık sohbet kanalları. "Sadece yetkili" işaretli kanala yalnızca ekip yazabilir (duyurular gibi).');
  const tl = el('div');
  const drawT = () => { tl.innerHTML = ''; text.forEach((t, i) => { const r = el('div', 'inline srv-edit'); const n = inp('kanal-adı', t.name); n.oninput = () => t.name = n.value; const ds = inp('Açıklama', t.desc || ''); ds.oninput = () => t.desc = ds.value; const ro = el('input'); ro.type = 'checkbox'; ro.checked = !!t.readonly; ro.onchange = () => t.readonly = ro.checked; const rl = el('label', 'ck'); rl.append(ro, txt('span', '', 'Sadece yetkili')); r.append(txt('b', 'muted', '#'), n, ds, rl); if (t.id !== 'global') r.append(btn('Sil', 'red sm', () => { text.splice(i, 1); drawT(); })); tl.append(r); }); };
  drawT();
  tc.append(tl, btn('+ Metin kanalı', 'ghost', () => { text.push({ id: '', name: 'yeni-kanal', desc: '' }); drawT(); }));
  const vc = cardEl('Ses kanalları', 'Herkesin katılabileceği sesli sohbet odaları (en fazla 10 kişi).');
  const vl = el('div');
  const drawV = () => { vl.innerHTML = ''; voice.forEach((t, i) => { const r = el('div', 'inline srv-edit'); const n = inp('Kanal adı', t.name); n.oninput = () => t.name = n.value; r.append(txt('b', 'muted', '🔊'), n, btn('Sil', 'red sm', () => { voice.splice(i, 1); drawV(); })); vl.append(r); }); };
  drawV();
  vc.append(vl, btn('+ Ses kanalı', 'ghost', () => { voice.push({ id: '', name: 'Yeni oda' }); drawV(); }));
  const saveCh = btn('Kanalları kaydet', 'big', () => confirmDialog('Kanallar kaydedilsin mi?', 'Değişiklik herkes için hemen geçerli olur. Silinen kanalın mesajları görünmez olur.', 'Kaydet', () => safe(() => call('adm_channels', { text, voice }), 'Kanallar kaydedildi.')));
  const row = el('div', 'adm-2col'); row.append(c, d); b.append(row);
  const row2 = el('div', 'adm-2col'); row2.append(tc, vc); b.append(row2, saveCh);
};

// ---------- şikâyetler ----------
VIEWS.reports = async (b) => {
  const list = await safe(() => call('adm_reports', {})) || [];
  openReports = list.filter(r => r.state === 'open').length; drawNav();
  const c = el('section', 'set-card');
  if (!list.length) c.append(txt('div', 'soc-empty', 'Şikâyet yok.'));
  list.forEach(r => {
    const row = el('div', 'report' + (r.state === 'open' ? ' open' : ''));
    const t = el('div', 'grow'); t.append(txt('b', '', r.by + ' → ' + r.target), txt('small', 'muted', ' · ' + dt(r.time) + (r.state !== 'open' ? ' · kapatan: ' + (r.closedBy || '') : '')), txt('p', '', r.reason || '—'));
    if (r.message) t.append(txt('blockquote', '', '“' + r.message + '”'));
    row.append(t, btn('Oyuncu', 'ghost sm', () => userDialog(r.target)));
    if (r.state === 'open') row.append(btn('Kapat', 'sm', () => safe(() => call('adm_reports', { resolve: r.id }), 'Şikâyet kapatıldı.').then(render)));
    c.append(row);
  });
  b.append(c);
};

// ---------- ekonomi ----------
VIEWS.economy = async (b) => {
  const cfg = await safe(() => call('adm_config', {})); if (!cfg) return;
  const c = cardEl('Ekonomi', 'Değişiklikler hemen geçerli olur.');
  c.append(txt('p', 'muted', 'RC yalnızca görevlerden kazanılır. Giriş, oynama süresi, seviye ve davet RC vermez; bunlar XP, isim rengi ve görev yenileme hakkı verir.'));
  const F = [['questRcScale', 'Görev RC çarpanı (%)'], ['dailyBonus', 'Günün tüm görevleri bonusu (RC)'], ['xpPerMinute', 'Dakika başına XP'], ['startRc', 'Yeni hesaba başlangıç RC'],
    ['transferMinLevel', 'RC gönderme/takas için en düşük seviye'], ['transferMinDays', 'RC gönderme için hesap yaşı (gün)'], ['transferFee', 'Transfer kesintisi (%)'], ['transferDailyCap', 'Günlük gönderim sınırı (RC)'], ['suspiciousRc', 'Şüpheli hareket uyarısı (1 saatte RC)']];
  const inputs = {}; const grid = el('div', 'eco-grid');
  F.forEach(([k, l]) => { inputs[k] = inp('', cfg[k], 'number'); grid.append(L(l, inputs[k])); });
  c.append(grid);
  const est = await safe(() => call('adm_economy', {})); let ecoEst = null;
  if (est) {
    const e = cardEl('Kazanç tahmini', 'Ayarları kaydettikten sonra sayfayı yenile.');
    const k = el('div', 'adm-kpis'); k.style.gridTemplateColumns = 'repeat(5,1fr)'; [['Tüm günlükleri bitiren / gün', est.dayTypical + ' RC'], ['En çok / gün', est.dayMax + ' RC'], ['En çok / hafta', est.weekMax + ' RC'], ['Son 7 günde üretilen', fmt(est.made7) + ' RC'], ['Son 7 günde harcanan', fmt(est.spent7) + ' RC']].forEach(([a, v]) => { const d = el('div', 'kpi'); d.append(txt('small', '', a), txt('b', '', v)); k.append(d); });
    e.append(k, txt('div', 'rw-sub', 'Günlük görev havuzu'));
    est.quests.forEach(q => { const r = el('div', 'inline'); r.append(txt('span', 'grow', q.name), txt('span', 'muted', q.diff), txt('b', '', q.rc + ' RC')); e.append(r); });
    e.append(txt('div', 'rw-sub', 'Haftalık görev havuzu'));
    est.weekly.forEach(q => { const r = el('div', 'inline'); r.append(txt('span', 'grow', q.name), txt('span', 'muted', q.diff), txt('b', '', q.rc + ' RC')); e.append(r); });
    ecoEst = e;
  }
  const rw = cardEl('Kasa nadirlik şansları');
  const rr = {}; const rg = el('div', 'eco-grid'); Object.keys(RAR).forEach(k => { rr[k] = inp('', cfg.rarityWeights[k], 'number'); rg.append(L(RAR[k][0], rr[k])); }); rw.append(rg);
  const cm = cardEl('Hile modu listesi', 'Bu mod kimliklerinden biri yüklü olan profiller RTFMC sunucularına bağlanırken engellenir.');
  const ct = el('textarea'); ct.rows = 4; ct.value = cfg.cheatMods.join(', '); cm.append(ct);
  const save = btn('Tümünü kaydet', 'big', () => {
    const set = { rarityWeights: Object.fromEntries(Object.entries(rr).map(([k, i]) => [k, Number(i.value)])), cheatMods: ct.value.split(',').map(x => x.trim()).filter(Boolean) };
    Object.entries(inputs).forEach(([k, i]) => set[k] = Number(i.value));
    confirmDialog('Ekonomi ayarları kaydedilsin mi?', 'Yeni değerler herkes için hemen geçerli olur.', 'Kaydet', () => safe(() => call('adm_config', { set }), 'Ayarlar kaydedildi.'));
  });
  const row = el('div', 'adm-2col'); const l = el('div', 'rw-col'); l.append(c, rw); const r = el('div', 'rw-col'); r.append(cm); row.append(l, r); b.append(row, save); if (ecoEst) b.append(ecoEst);
};

// ---------- kurulum setleri ----------
VIEWS.presets = async (b) => {
  const list = (await safe(() => call('adm_presets', {})) || []).map(p => ({ ...p, mods: [...p.mods] }));
  const c = cardEl('Kurulum sihirbazındaki mod setleri', 'Yeni oyuncular ilk açılışta bu kategorilerden seçer. Modları Modrinth proje kimliği ya da adresindeki kısa adla (slug) yaz.');
  const box = el('div');
  const draw = () => { box.innerHTML = ''; list.forEach((p, i) => { const r = el('div', 'preset-edit'); const n = inp('Ad', p.name); n.oninput = () => p.name = n.value; const d = inp('Açıklama', p.desc); d.oninput = () => p.desc = d.value; const m = el('textarea'); m.rows = 2; m.value = p.mods.join(', '); m.oninput = () => p.mods = m.value.split(',').map(x => x.trim()).filter(Boolean); const on = el('input'); on.type = 'checkbox'; on.checked = p.on; on.onchange = () => p.on = on.checked; const ol = el('label', 'ck'); ol.append(on, txt('span', '', 'Varsayılan seçili')); const top = el('div', 'inline'); top.append(n, d, ol, btn('Sil', 'red sm', () => { list.splice(i, 1); draw(); })); r.append(top, m); box.append(r); }); };
  draw();
  const a = el('div', 'inline'); a.append(btn('+ Set', 'ghost', () => { list.push({ id: '', name: 'Yeni set', desc: '', on: false, mods: [] }); draw(); }), btn('Kaydet', '', () => safe(() => call('adm_presets', { list }), 'Kurulum setleri kaydedildi.')));
  c.append(box, a); b.append(c);
};

// ---------- yetkililer ----------
VIEWS.staff = async (b) => {
  const us = await safe(() => call('adm_users')) || [];
  const c = cardEl('Yetkililer', 'Sahip: her şey. Admin: RC, yasak, mağaza, ayarlar. Moderatör: susturma, sohbet, şikâyetler. Destek: oyuncuları ve şikâyetleri görme.');
  us.filter(u => u.role).forEach(u => { const r = el('div', 'top-row'); r.append(R.head(u.name, u.online), txt('b', '', u.name), txt('span', 'pill ok', { owner: 'Sahip', admin: 'Admin', mod: 'Moderatör', support: 'Destek' }[u.role]), el('div', 'grow'), btn('Yönet', 'ghost sm', () => userDialog(u.name))); c.append(r); });
  const f = el('form', 'inline-form'); const n = inp('Kullanıcı adı'); const s = el('select', 'sel'); [['support', 'Destek'], ['mod', 'Moderatör'], ['admin', 'Admin']].forEach(([v, l]) => s.append(new Option(l, v)));
  f.append(n, s, btn('Yetki ver', '', () => {})); f.onsubmit = (e) => { e.preventDefault(); confirmDialog('Yetki verilsin mi?', n.value + ' → ' + s.options[s.selectedIndex].text, 'Ver', () => safe(() => call('adm_role', { name: n.value.trim(), role: s.value }), 'Yetki verildi.').then(render)); };
  c.append(f); b.append(c);
};

R.on('admin-ok', (op) => {
  const msg = { admin_announce: 'Duyuru güncellendi.', admin_news: 'Haberler yayınlandı.', admin_shop_save: 'Kozmetik yayınlandı.', admin_shop_remove: 'Kozmetik silindi.', admin_clear_chat: '#genel temizlendi.', admin_delete_msg: 'Mesaj silindi.' }[op];
  if (msg) R.toast(msg);
  if (R.page === 'admin' && ['admin_shop_save', 'admin_shop_remove', 'admin_news'].includes(op)) setTimeout(render, 250);
});
R.on('srv-state', (s) => {
  document.querySelector('[data-nav=admin]').classList.toggle('hidden', !s.admin);
  if (!s.admin) { perms = []; role = null; }
});
R.on('notify', (n) => { if (n.kind === 'report') { openReports++; drawNav(); } });
R.on('page', (p) => { if (p === 'admin') { perms = []; render(); } });
})();
