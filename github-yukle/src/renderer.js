// Çekirdek: ana sayfa, profil seçimi, başlatma, sayfa geçişleri, ortak yardımcılar
(() => {
const $ = (s) => document.querySelector(s);
const api = window.api;

const bus = new EventTarget();
const emit = (n, d) => bus.dispatchEvent(new CustomEvent(n, { detail: d }));
let cfg = null, st = null, gv = { releases: [], snapshots: [], fabric: [], latest: null };
let busy = false, newsIdx = 0, worlds = [], page = 'home', serverNews = null;

// ---------- ortak yardımcılar ----------
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const txt = (tag, cls, t) => { const e = el(tag, cls); e.textContent = t; return e; };
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('hidden'), 4200);
}
function ago(ts) {
  if (!ts) return 'hiç oynanmadı';
  const m = Math.floor((Date.now() - ts) / 60000);
  if (m < 1) return 'az önce';
  if (m < 60) return m + ' dakika önce';
  const h = Math.floor(m / 60); if (h < 24) return h + ' saat önce';
  const d = Math.floor(h / 24); if (d < 30) return d + ' gün önce';
  return Math.floor(d / 30) + ' ay önce';
}
function playTime(min) {
  if (!min) return '0 dk';
  const h = Math.floor(min / 60);
  return h ? h + ' sa ' + (min % 60) + ' dk' : min + ' dk';
}
function closeMenus(except) { document.querySelectorAll('.menu').forEach(m => { if (m !== except) m.classList.add('hidden'); }); }
function toggle(menu) { const was = menu.classList.contains('hidden'); closeMenus(); if (was) menu.classList.remove('hidden'); }
document.addEventListener('click', (e) => { if (!e.target.closest('.menu, #userBtn, #verBtn, #playMore, #search')) closeMenus(); });

// genel pencere (modal)
function modal(build) {
  const box = $('#modalBox'); box.innerHTML = '';
  const close = () => $('#modal').classList.add('hidden');
  build(box, close);
  $('#modal').classList.remove('hidden');
  const f = box.querySelector('input, select'); if (f) f.focus();
  return close;
}
$('#modal').onclick = (e) => { if (e.target.id === 'modal') $('#modal').classList.add('hidden'); };
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#modal').classList.add('hidden'); });

// profil ikonu
const LOADER_NAME = { fabric: 'Fabric', vanilla: 'Vanilla' };
function profIcon(p, size) {
  const d = el('div', 'p-icon');
  d.style.width = d.style.height = size + 'px';
  if (p.icon) { const i = el('img'); i.src = p.icon; i.alt = ''; d.append(i); }
  else {
    d.style.background = p.color || '#5dbb3c';
    d.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 2.5l8.5 4.75v9.5L12 21.5l-8.5-4.75v-9.5zM3.5 7.25L12 12l8.5-4.75M12 12v9.5"/></svg>';
  }
  return d;
}

const R = window.RTF = {
  api, $, el, txt, toast, ago, playTime, modal, profIcon, bus, LOADER_NAME,
  on: (n, fn) => bus.addEventListener(n, (e) => fn(e.detail)),
  emit,
  get config() { return cfg; }, get store() { return st; }, set store(v) { st = v; },
  get account() { return st && st.account; },
  get profiles() { return st ? st.profiles : []; },
  get selected() { return st && st.selected; },
  get selectedProfile() { return st && st.profiles.find(p => p.id === st.selected); },
  get gameVersions() { return gv; },
  get page() { return page; },
  get worlds() { return worlds; },
  playing: '', busy: false,
  setStore(v) { const acc = st && st.account && st.account.name; st = v; renderProfileBtn(); emit('store', st); if ((v.account && v.account.name) !== acc) { try { renderUser(); } catch {} } },
  selectProfile, showPage, launch, newProfileDialog, openProfile: (id) => emit('open-profile', id)
};

// ---------- hesap ----------
function renderUser() {
  const a = st.account;
  $('#userName').textContent = a ? a.name : 'Giriş yap';
  const s = $('#userState');
  s.lastChild.textContent = a ? (a.type === 'ms' ? 'Microsoft' : 'Çevrimdışı') : 'Giriş yapılmadı';
  s.classList.toggle('on', !!a);
  $('#logout').classList.toggle('hidden', !a);
  const av = document.querySelector('.avatar');
  av.innerHTML = '';
  if (a && a.type !== 'ms' && R.faceCanvas) av.append(R.faceCanvas(a.name, 38));
  else if (a) { const i = el('img'); i.src = 'https://mc-heads.net/avatar/' + encodeURIComponent(a.uuid || a.name) + '/38'; i.alt = ''; i.onerror = () => { av.innerHTML = '<svg viewBox="0 0 38 38"><circle cx="19" cy="15" r="7"/><path d="M5 36c2-8 8-11 14-11s12 3 14 11z"/></svg>'; }; av.append(i); }
  else av.innerHTML = '<svg viewBox="0 0 38 38"><circle cx="19" cy="15" r="7"/><path d="M5 36c2-8 8-11 14-11s12 3 14 11z"/></svg>';
  emit('account', a);
}
$('#userBtn').onclick = () => toggle($('#userMenu'));
$('#msLogin').onclick = async () => {
  closeMenus();
  try { st = await api.loginMs(); renderUser(); toast('Giriş yapıldı: ' + st.account.name); }
  catch (e) { toast('Microsoft girişi başarısız: ' + e.message); }
};
$('#offLogin').onclick = async () => {
  try { st = await api.loginOffline($('#offName').value); renderUser(); closeMenus(); }
  catch (e) { toast(e.message); }
};
$('#offName').onkeydown = (e) => { if (e.key === 'Enter') $('#offLogin').click(); };
$('#logout').onclick = async () => { st = await api.logout(); renderUser(); closeMenus(); };

// ---------- profil seçici (ana sayfa) ----------
function renderProfileBtn() {
  const p = R.selectedProfile;
  const tag = p ? LOADER_NAME[p.loader] + ' ' + p.mc : '';
  $('#verLabel').textContent = p ? (p.name === tag ? tag : p.name + ' · ' + tag) : 'Profil oluştur';
}
function renderProfileMenu(filter = '') {
  const menu = $('#verMenu'); menu.innerHTML = '';
  const f = filter.toLowerCase();
  st.profiles.filter(p => (p.name + ' ' + p.mc + ' ' + p.loader).toLowerCase().includes(f))
    .sort((a, b) => (b.lastPlayed || 0) - (a.lastPlayed || 0)).forEach(p => {
      const b = el('button', 'pm-item' + (p.id === st.selected ? ' sel' : ''));
      b.append(profIcon(p, 26));
      const t = el('span', 'pm-text'); t.append(txt('b', '', p.name), txt('small', '', LOADER_NAME[p.loader] + ' ' + p.mc));
      b.append(t);
      b.onclick = () => { selectProfile(p.id); closeMenus(); };
      menu.append(b);
    });
  const nb = el('button', 'pm-new', '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Yeni profil oluştur');
  nb.onclick = () => { closeMenus(); newProfileDialog(); };
  menu.append(nb);
}
function selectProfile(id) {
  st.selected = id; api.select(id);
  renderProfileBtn();
  emit('version', id);
}
$('#verBtn').onclick = () => { renderProfileMenu(); toggle($('#verMenu')); };
$('#search').oninput = (e) => {
  renderProfileMenu(e.target.value);
  closeMenus($('#verMenu'));
  $('#verMenu').classList.toggle('hidden', !e.target.value);
};
$('#search').onkeydown = (e) => {
  if (e.key === 'Enter' && e.target.value.trim()) { const q = e.target.value.trim(); e.target.value = ''; closeMenus(); showPage('mods'); emit('mod-search', q); }
};

// ---------- yeni profil ----------
function newProfileDialog() {
  modal((box, close) => {
    box.append(txt('h2', '', 'Yeni profil'));
    const COLORS = ['#5dbb3c', '#dbb37a', '#3e8ed0', '#b18cff', '#ff7a59', '#ff5c8a', '#3fd6d6', '#8a8f98'];
    let color = COLORS[0], loader = 'fabric';
    const name = el('input'); name.placeholder = 'Profil adı'; name.maxLength = 40;
    const l1 = txt('label', '', 'Ad'); l1.append(name);
    const lt = el('div', 'seg');
    ['fabric', 'vanilla'].forEach(k => {
      const b = txt('button', k === loader ? 'on' : '', LOADER_NAME[k]);
      b.type = 'button';
      b.onclick = () => { loader = k; lt.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); fill(); };
      lt.append(b);
    });
    const l2 = txt('label', '', 'Mod yükleyici'); l2.append(lt);
    const ver = el('select');
    const snap = el('input'); snap.type = 'checkbox';
    const sl = el('label', 'mr-check inline'); sl.append(snap, el('span', 'box'), 'Snapshot sürümleri göster');
    const l3 = txt('label', '', 'Oyun sürümü'); l3.append(ver);
    function fill() {
      const cur = ver.value;
      let list = loader === 'fabric' ? gv.releases.filter(v => gv.fabric.includes(v)) : gv.releases;
      if (snap.checked) list = (loader === 'fabric' ? gv.snapshots.filter(v => gv.fabric.includes(v)) : gv.snapshots).concat(list);
      ver.innerHTML = '';
      if (!list.length) list = gv.latest ? [gv.latest] : ['1.21.4'];
      list.forEach(v => { const o = txt('option', '', v); o.value = v; ver.append(o); });
      if (list.includes(cur)) ver.value = cur;
      if (!name.dataset.touched) name.value = LOADER_NAME[loader] + ' ' + ver.value;
    }
    snap.onchange = fill;
    ver.onchange = () => { if (!name.dataset.touched) name.value = LOADER_NAME[loader] + ' ' + ver.value; };
    name.oninput = () => { name.dataset.touched = '1'; };
    const cl = el('div', 'swatches');
    COLORS.forEach(c => {
      const b = el('button', 'sw' + (c === color ? ' on' : '')); b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', 'Renk ' + c);
      b.onclick = () => { color = c; cl.querySelectorAll('.sw').forEach(x => x.classList.toggle('on', x === b)); };
      cl.append(b);
    });
    const l4 = txt('label', '', 'Renk'); l4.append(cl);
    const acts = el('div', 'modal-actions');
    const cancel = txt('button', 'ghost', 'Vazgeç'); cancel.onclick = close;
    const ok = txt('button', 'primary', 'Oluştur');
    ok.onclick = async () => {
      if (!name.value.trim()) return toast('Profil adı yaz.');
      try { R.setStore(await api.profileCreate({ name: name.value.trim(), loader, mc: ver.value, color })); close(); toast('Profil oluşturuldu.'); emit('version', st.selected); }
      catch (e) { toast(e.message); }
    };
    acts.append(cancel, ok);
    box.append(l1, l2, l3, sl, l4, acts);
    fill();
  });
}

// ---------- başlat ----------
async function launch(id, quick) {
  if (busy) return;
  if (!st.account) { toast('Önce giriş yap.'); $('#userMenu').classList.remove('hidden'); return; }
  const pid = id || st.selected;
  if (!pid) { newProfileDialog(); return; }
  if (pid !== st.selected) selectProfile(pid);
  setBusy(true, 'Hazırlanıyor');
  try { await api.launch(pid, quick); }
  catch (e) { setBusy(false); toast(e.message); }
}
$('#play').onclick = () => launch();
$('#playMore').onclick = () => toggle($('#moreMenu'));
document.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => {
  closeMenus();
  const p = R.selectedProfile;
  if (b.dataset.act === 'new') return newProfileDialog();
  if (b.dataset.act === 'settings') return showPage('settings');
  if (!p) return toast('Önce bir profil oluştur.');
  if (b.dataset.act === 'profile') { showPage('profile'); emit('open-profile', p.id); }
  if (b.dataset.act === 'folder') api.openPath(await api.profileDir(p.id));
});

function setBusy(on, text) {
  busy = R.busy = on;
  $('#play').disabled = on;
  $('#playLabel').textContent = on ? 'Başlatılıyor...' : 'Oyunu Başlat';
  if (!on) { $('#fillbar').style.width = '0'; $('#progWrap').classList.add('hidden'); }
  $('#stDot').classList.toggle('busy', on);
  if (text) $('#stText').textContent = text;
  emit('busy', on);
}
api.on('status', (s) => {
  const p = R.selectedProfile;
  R.playing = s.playing ? (p ? p.name + ' (' + LOADER_NAME[p.loader] + ' ' + p.mc + ')' : 'Minecraft') : '';
  if (s.playing !== undefined) emit('playing', R.playing);
  if (s.playing) {
    busy = R.busy = true; $('#play').disabled = true; $('#playLabel').textContent = 'Oyun açık'; $('#fillbar').style.width = '0';
    $('#progWrap').classList.add('hidden'); $('#stDot').classList.remove('busy'); $('#stText').textContent = s.text; emit('busy', true); return;
  }
  setBusy(!!s.busy, s.text);
});
api.on('progress', (p) => {
  if (!p.total) return;
  const pct = Math.min(100, Math.round((p.done / p.total) * 100));
  $('#progWrap').classList.remove('hidden');
  $('#prog').style.width = pct + '%';
  $('#fillbar').style.width = pct + '%';
  $('#stText').textContent = 'İndiriliyor: ' + p.task + ' %' + pct;
});
api.on('played', (d) => { emit('played', d); });
api.on('store', (s) => R.setStore(s));

// ---------- son oynananlar (gerçek dünyalar) ----------
function renderRecent() {
  const box = $('#recent');
  box.innerHTML = '';
  if (!worlds.length) { box.innerHTML = '<div class="empty">Henüz bir dünya yok. Oyunu başlatıp bir dünya oluşturduğunda burada görünecek.</div>'; return; }
  worlds.forEach((w, i) => {
    const row = el('div', 'row');
    row.innerHTML = `<img alt=""><div class="row-text"><b></b><span></span></div>
      <button aria-label="Dünya klasörünü aç"><svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg></button>`;
    row.querySelector('img').src = w.icon || `assets/w${(i % 2) + 1}.jpg`;
    row.querySelector('b').textContent = w.name;
    const prof = st.profiles.find(p => p.id === w.profile);
    row.querySelector('.row-text span').textContent = ago(w.time) + (prof ? ' · ' + prof.name : '');
    row.querySelector('button').onclick = () => api.openPath(w.path);
    box.appendChild(row);
  });
}
api.on('worlds', (w) => { worlds = w; renderRecent(); });
setInterval(() => { if (st) renderRecent(); }, 60000);

// ---------- haberler ----------
function newsList() { return (serverNews && serverNews.length) ? serverNews : cfg.news; }
function renderNews() {
  const list = newsList();
  if (newsIdx >= list.length) newsIdx = 0;
  const n = list[newsIdx];
  if (!n) return;
  $('#newsImg').src = n.image || 'assets/news.jpg';
  $('#newsTitle').textContent = n.title;
  $('#newsText').textContent = n.text;
  $('#newsDate').textContent = n.date;
  const dots = $('#dots'); dots.innerHTML = '';
  list.forEach((_, i) => {
    const b = el('button'); b.setAttribute('aria-label', 'Haber ' + (i + 1));
    if (i === newsIdx) b.classList.add('on');
    b.onclick = () => { newsIdx = i; renderNews(); };
    dots.appendChild(b);
  });
}
setInterval(() => { if (cfg) { newsIdx = (newsIdx + 1) % newsList().length; renderNews(); } }, 8000);
$('#allNews').onclick = (e) => { e.preventDefault(); api.open(cfg.links.website); };
R.on('server-news', (n) => { serverNews = n; newsIdx = 0; if (cfg) renderNews(); });
R.on('announcement', (a) => {
  const box = $('#announce');
  if (!a || !a.text || sessionStorage.getItem('ann-closed') === String(a.time)) { box.classList.add('hidden'); return; }
  $('#announceText').textContent = a.text; box.dataset.time = a.time; box.classList.remove('hidden');
});
$('#announceClose').onclick = () => { try { sessionStorage.setItem('ann-closed', $('#announce').dataset.time); } catch {} $('#announce').classList.add('hidden'); };

// ---------- sayfalar ----------
const PAGES = ['home', 'library', 'profile', 'mods', 'servers', 'cosmetics', 'rewards', 'friends', 'chat', 'settings', 'admin'];
function showPage(n) {
  page = n;
  PAGES.forEach(p => { const e = $('#page-' + p); if (e) e.classList.toggle('hidden', p !== n); });
  $('.main').classList.toggle('solid', n !== 'home');
  const navKey = n === 'profile' ? 'library' : n;
  document.querySelectorAll('.nav-item').forEach(x => x.classList.toggle('active', x.dataset.nav === navKey));
  emit('page', n);
}
document.querySelectorAll('.nav-item').forEach(b => b.onclick = () => showPage(b.dataset.nav));
$('#rcChip').onclick = () => { showPage('cosmetics'); emit('cos-tab', 'shop'); };

// ---------- pencere / linkler ----------
document.querySelectorAll('[data-win]').forEach(b => b.onclick = () => api.win(b.dataset.win));
document.querySelectorAll('[data-link]').forEach(b => b.onclick = () => api.open(cfg.links[b.dataset.link]));
// ---------- otomatik güncelleme ----------
let upd = null;
function showUpdate(u) {
  upd = u;
  $('#updateVer').textContent = 'v' + u.current + ' → v' + u.version;
  $('#update').classList.remove('hidden');
  emit('update', u);
}
api.on('update-available', showUpdate);
api.on('update-progress', (p) => {
  const pct = Math.round(p.done / p.total * 100);
  $('#stText').textContent = 'Güncelleme indiriliyor %' + pct;
  $('#progWrap').classList.remove('hidden'); $('#prog').style.width = pct + '%';
  const b = document.querySelector('#updBtn'); if (b) b.textContent = 'İndiriliyor %' + pct;
});
function updateDialog() {
  if (!upd) return;
  modal((box, close) => {
    box.append(txt('h2', '', 'Yeni sürüm: v' + upd.version));
    box.append(txt('p', 'muted small', 'Şu anki sürüm: v' + upd.current + (upd.size ? ' · ' + Math.round(upd.size / 1048576) + ' MB' : '')));
    if (upd.notes) { const n = txt('div', 'upd-notes', upd.notes); box.append(n); }
    box.append(txt('p', 'muted small', 'Güncelleme indirilip kurulduktan sonra launcher kendiliğinden yeniden açılır. Oyun dosyaların, profillerin ve hesabın korunur.'));
    const a = el('div', 'modal-actions');
    const c = txt('button', 'ghost', 'Sonra'); c.onclick = close;
    const ok = txt('button', 'primary', 'Şimdi güncelle'); ok.id = 'updBtn';
    ok.onclick = async () => {
      ok.disabled = true; c.disabled = true;
      try { const r = await api.updateInstall(); if (r === 'manual') { toast('Kurulum dosyası indirildi, klasörde açıldı.'); close(); } else ok.textContent = 'Kuruluyor…'; }
      catch (e) { toast(e.message); ok.disabled = false; c.disabled = false; ok.textContent = 'Tekrar dene'; }
    };
    a.append(c, ok); box.append(a);
  });
}
$('#update').onclick = updateDialog;
R.updateDialog = updateDialog;
R.checkUpdate = async () => { const u = await api.updateCheck(); if (u) showUpdate(u); return u; };

// ---------- açılış ----------
window.addEventListener('DOMContentLoaded', async () => {
  const d = await api.init();
  cfg = d.config; st = d.store; worlds = d.worlds || [];
  $('#title').textContent = cfg.name;
  $('#slogan').textContent = cfg.slogan;
  $('#update').classList.add('hidden');
  renderUser(); renderNews(); renderRecent(); renderProfileBtn();
  emit('ready', { cfg, st });
  try {
    gv = await api.versions();
  } catch (e) {
    toast('Sürüm listesi alınamadı. İnternet bağlantını kontrol et.');
  }
  if (!st.profiles.length && gv.fabric.length) {
    const mc = gv.releases.find(v => gv.fabric.includes(v));
    try { R.setStore(await api.profileCreate({ name: 'Fabric ' + mc, loader: 'fabric', mc, color: '#dbb37a' })); } catch {}
  }
  if (!st.selected && st.profiles[0]) selectProfile(st.profiles[0].id);
  renderProfileBtn();
  emit('versions', gv);
  emit('version', st.selected);
});
})();
