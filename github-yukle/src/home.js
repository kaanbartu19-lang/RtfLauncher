// Ana sayfa: video arka plan, açılış ekranı, oyuncu kartı, hızlı başlat, temalar, kısayollar, bildirim merkezi
(() => {
const R = window.RTF;
const $ = (s) => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const txt = (tag, cls, t) => { const e = el(tag, cls); e.textContent = t; return e; };
const fmt = (n) => new Intl.NumberFormat('tr-TR').format(n || 0);
const hours = (m) => m >= 60 ? Math.floor(m / 60) + ' sa ' + (m % 60 ? (m % 60) + ' dk' : '') : (m || 0) + ' dk';
const S = () => (R.srv && R.srv.state) || {};
const settings = () => (R.store && R.store.settings) || {};

// ---------- açılış ekranı ----------
const splash = $('#splash');
const hideSplash = () => { if (!splash || splash.classList.contains('out')) return; splash.classList.add('out'); setTimeout(() => splash.remove(), 600); };
R.on('ready', () => setTimeout(hideSplash, settings().splash === false ? 0 : 900));
setTimeout(hideSplash, 4000);

// ---------- ana sayfa videosu ----------
const vid = $('#homeVideo');
function syncVideo() {
  const on = R.page === 'home' && settings().homeVideo !== false && !document.hidden && !R.playing;
  document.querySelector('.main').classList.toggle('with-video', R.page === 'home' && settings().homeVideo !== false);
  if (!vid) return;
  if (on) { const p = vid.play(); if (p && p.catch) p.catch(() => {}); } else vid.pause();
}
R.on('page', syncVideo); R.on('store', syncVideo); R.on('ready', syncVideo); R.on('playing', syncVideo);
document.addEventListener('visibilitychange', syncVideo);

// ---------- tema ----------
function applyTheme() {
  const t = settings().theme || 'dark';
  document.body.classList.remove('theme-dark', 'theme-darker', 'theme-orange');
  document.body.classList.add('theme-' + t);
  const acc = settings().accent || '#1bd96a';
  document.documentElement.style.setProperty('--accent', acc);
  document.body.classList.toggle('no-anim', settings().animations === false);
}
R.on('store', applyTheme); R.on('ready', applyTheme);
R.applyTheme = applyTheme;

// ---------- oyuncu kartı ----------
function faceCanvas(name, size) {
  const c = document.createElement('canvas'); const dpr = window.devicePixelRatio || 1;
  const S = Math.round(size * dpr); c.width = c.height = S; c.className = 'face';
  const ctx = c.getContext('2d');
  // mc-heads tarzı: yüz biraz içeride, şapka katmanı bir tık büyük ve gölgeli, hafif ışık/gölge
  const draw = (src) => { const img = new Image(); img.onload = () => {
    const pad = S / 18, inner = S - pad * 2;
    ctx.clearRect(0, 0, S, S); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, 8, 8, 8, 8, pad, pad, inner, inner);
    // ışık: üst sol aydınlık, alt ve kenarlar koyu
    ctx.save(); ctx.globalCompositeOperation = 'source-atop';
    const g = ctx.createLinearGradient(0, pad, 0, S - pad); g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(.55, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.28)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    const r = ctx.createRadialGradient(S * .42, S * .38, S * .2, S / 2, S / 2, S * .72); r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(0,0,0,.35)');
    ctx.fillStyle = r; ctx.fillRect(0, 0, S, S); ctx.restore();
    // şapka katmanı: kendi tuvalinde çiz, gölgeyle üstüne bas
    const o = document.createElement('canvas'); o.width = o.height = S; const oc = o.getContext('2d'); oc.imageSmoothingEnabled = false;
    oc.drawImage(img, 40, 8, 8, 8, 0, 0, S, S);
    oc.globalCompositeOperation = 'source-atop'; oc.fillStyle = g; oc.fillRect(0, 0, S, S);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = S / 14; ctx.shadowOffsetY = S / 40; ctx.drawImage(o, 0, 0); ctx.restore();
  }; img.onerror = () => { if (src !== 'assets/default-skin.png') draw('assets/default-skin.png'); }; img.src = src; };
  R.api.skinData().then(d => draw(d && d.src ? d.src : 'assets/default-skin.png')).catch(() => draw('assets/default-skin.png'));
  return c;
}
R.faceCanvas = faceCanvas;
let faceFor = null;
function renderCard() {
  const card = $('#pcard'); const acc = R.account;
  if (!acc) { card.classList.add('hidden'); return; }
  card.classList.remove('hidden');
  if (faceFor !== acc.name) { faceFor = acc.name; const h = $('#pcHead'); h.innerHTML = ''; if (acc.type !== 'ms') h.append(faceCanvas(acc.name, 56)); else { const im = new Image(); im.className = 'face'; im.alt = ''; im.src = 'https://mc-heads.net/avatar/' + encodeURIComponent(acc.uuid || acc.name) + '/112'; im.onerror = () => im.replaceWith(faceCanvas(acc.name, 56)); h.append(im); } }
  const s = S();
  $('#pcName').textContent = acc.name;
  $('#pcName').style.color = s.nameColor || '';
  const online = s.conn === 'on';
  $('#pcLvl').textContent = online && s.level ? 'Seviye ' + s.level : '';
  $('#pcXp').style.width = online && s.need ? Math.round((s.into / s.need) * 100) + '%' : '0%';
  $('#pcRc').innerHTML = ''; $('#pcPlay').innerHTML = ''; $('#pcCos').innerHTML = '';
  const total = (R.store.profiles || []).reduce((a, p) => a + (p.playTime || 0), 0);
  if (online) $('#pcRc').append(txt('b', '', fmt(s.rc)), ' RC');
  $('#pcPlay').append(txt('b', '', hours(Math.round(Math.max(total / 60000, s.playMinutes || 0)))), ' oynandı');
  const eq = s.equipped ? Object.values(s.equipped).filter(Boolean).length : 0;
  if (online) $('#pcCos').append(txt('b', '', String(eq)), ' kozmetik');
}
$('#pcard').onclick = () => R.showProfile && R.account && R.showProfile(R.account.name);
R.on('srv-state', renderCard); R.on('store', renderCard); R.on('ready', renderCard); R.on('account', () => { faceFor = null; renderCard(); });
const refreshAvatar = () => { const av = document.querySelector('.avatar'); if (av && R.account && R.account.type !== 'ms') { av.innerHTML = ''; av.append(faceCanvas(R.account.name, 38)); } };
R.on('skin-changed', () => { faceFor = null; renderCard(); refreshAvatar(); }); R.on('ready', refreshAvatar); R.on('account', () => setTimeout(refreshAvatar, 0));
R.on('srv-state', () => { const s = (R.srv && R.srv.state) || {}; const v = s.skin ? s.skin.v : null; if (R._skinV !== undefined && R._skinV !== v) R.emit('skin-changed'); R._skinV = v; });

// ---------- hızlı başlat (son dünyaya doğrudan gir) ----------
const recentBox = $('#recent');
new MutationObserver(() => {
  recentBox.querySelectorAll('.row').forEach((row, i) => {
    if (row.querySelector('.quick')) return;
    const w = (R.worlds || [])[i]; if (!w || !w.profile) return;
    const b = el('button', 'quick', '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>');
    b.title = 'Bu dünyaya doğrudan gir'; b.setAttribute('aria-label', w.name + ' dünyasına gir');
    b.onclick = (e) => { e.stopPropagation(); R.launch(w.profile, { type: 'singleplayer', identifier: w.name.split(/[\\/]/).pop() }); };
    row.insertBefore(b, row.lastElementChild);
  });
}).observe(recentBox, { childList: true });

// ---------- bildirim merkezi ----------
const ICONS = { rc: '💰', gift: '🎁', friend: '👋', trade: '🔁', level: '🎉', badge: '🏅', group: '👥', admin: '📢', mod: '🛡', security: '🔐', invite: '✉', report: '🚩', alert: '⚠', role: '⭐', message: '✉' };
let notifs = [];
function setDot() {
  const n = notifs.filter(x => !x.read).length || S().notifUnread || 0;
  $('#bellDot').textContent = n > 9 ? '9+' : n; $('#bellDot').classList.toggle('hidden', !n);
}
function renderNotifs() {
  const box = $('#npList'); box.innerHTML = '';
  if (!R.srv || !R.srv.online) { box.append(txt('div', 'np-empty', 'Bildirimler için sunucuya bağlı olmalısın.')); return; }
  if (!notifs.length) { box.append(txt('div', 'np-empty', 'Hiç bildirimin yok.')); return; }
  notifs.forEach(n => {
    const r = el('div', 'np-item' + (n.read ? '' : ' new'));
    r.append(txt('span', 'np-ic', ICONS[n.kind] || '•'));
    const t = el('div', 'np-text'); t.append(txt('div', '', String(n.text).replace(/^[\u{1F300}-\u{1FAFF}☀-➿]\s*/u, '')), txt('small', '', R.ago(n.time)));
    r.append(t);
    r.onclick = () => {
      if (n.kind === 'trade' && R.openTrades) R.openTrades();
      else if (n.kind === 'friend') R.showPage('friends');
      else if (n.kind === 'group') { R.showPage('friends'); R.emit('friends-tab', 'groups'); }
      else if (n.kind === 'rc' || n.kind === 'gift') R.showPage('cosmetics');
      else if (n.kind === 'level') R.showPage('rewards');
      else if (n.kind === 'report' || n.kind === 'alert') R.showPage('admin');
      $('#notifPanel').classList.add('hidden');
    };
    box.append(r);
  });
}
async function loadNotifs() { try { notifs = await R.call('notif_list'); } catch { notifs = []; } setDot(); renderNotifs(); }
$('#bellBtn').onclick = async (e) => {
  e.stopPropagation();
  const p = $('#notifPanel'); const open = p.classList.toggle('hidden') === false;
  if (open) { await loadNotifs(); if (notifs.some(x => !x.read)) { try { notifs = await R.call('notif_read', { all: true }); } catch {} setTimeout(() => { setDot(); }, 1500); } }
};
$('#npReadAll').onclick = async () => { try { notifs = await R.call('notif_read', { all: true }); } catch {} setDot(); renderNotifs(); };
$('#npClear').onclick = async () => { try { notifs = await R.call('notif_clear'); } catch {} setDot(); renderNotifs(); };
document.addEventListener('click', (e) => { const p = $('#notifPanel'); if (!p.classList.contains('hidden') && !p.contains(e.target)) p.classList.add('hidden'); });
R.on('notify', (n) => { notifs.unshift(n); setDot(); if (!$('#notifPanel').classList.contains('hidden')) renderNotifs(); if (settings().desktopNotify !== false && document.hidden) { try { new Notification('RTFLauncher', { body: n.text, icon: 'assets/icon.png', silent: true }); } catch {} } });
R.on('srv-state', () => { if (!notifs.length && S().notifUnread) setDot(); else setDot(); });

// ---------- klavye kısayolları ----------
document.addEventListener('keydown', (e) => {
  const typing = /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '');
  if (e.ctrlKey && !e.shiftKey && !e.altKey) {
    const k = e.key.toLowerCase();
    if (k === 'p') { e.preventDefault(); R.launch(); }
    else if (k === 'k') { e.preventDefault(); R.showPage('home'); const s = $('#search'); if (s) s.focus(); }
    else if (k === ',') { e.preventDefault(); R.showPage('settings'); }
    else if (/^[1-9]$/.test(k)) {
      const items = [...document.querySelectorAll('.nav-item:not(.hidden)')];
      const it = items[Number(k) - 1]; if (it) { e.preventDefault(); it.click(); }
    }
  }
  if (e.key === 'Escape' && !typing) { const p = $('#notifPanel'); if (p && !p.classList.contains('hidden')) p.classList.add('hidden'); }
});
})();
