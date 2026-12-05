// Modrinth tarzı mod tarayıcısı
(() => {
const R = window.RTF;
const $ = (s) => document.querySelector(s);
const API = 'https://api.modrinth.com/v2';

const TYPES = {
  mod: { label: 'Mod', plural: 'modlar', search: 'Mod ara...', url: 'mod', fabric: true },
  resourcepack: { label: 'Kaynak paketi', plural: 'kaynak paketleri', search: 'Kaynak paketi ara...', url: 'resourcepack', fabric: false },
  shader: { label: 'Shader', plural: 'shaderlar', search: 'Shader ara...', url: 'shader', fabric: true },
  modpack: { label: 'Mod paketi', plural: 'mod paketleri', search: 'Mod paketi ara...', url: 'modpack', fabric: false }
};
const S = { type: 'mod', query: '', sort: 'relevance', limit: 20, page: 0, cats: new Set(), env: new Set(), open: false, tab: 'browse', total: 0, loaded: false, installed: {}, busy: new Set() };
let catIcons = {}, allCats = null;
let reqId = 0;

const ICON = {
  dl: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M4 21h16"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  box: '<svg viewBox="0 0 24 24"><path d="M12 2.5l8.5 4.75v9.5L12 21.5l-8.5-4.75v-9.5zM3.5 7.25L12 12l8.5-4.75M12 12v9.5"/></svg>',
  client: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg>',
  server: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="7" rx="1.5"/><rect x="3" y="13" width="18" height="7" rx="1.5"/></svg>'
};
const CAT_TR = { adventure: 'macera', cursed: 'tuhaf', decoration: 'dekorasyon', economy: 'ekonomi', equipment: 'ekipman', food: 'yemek', 'game-mechanics': 'oyun mekaniği', library: 'kütüphane', magic: 'büyü', management: 'yönetim', minigame: 'mini oyun', mobs: 'yaratıklar', optimization: 'optimizasyon', social: 'sosyal', storage: 'depolama', technology: 'teknoloji', transportation: 'ulaşım', utility: 'araçlar', worldgen: 'dünya üretimi' };
const trCat = (c) => CAT_TR[c] || c.replace(/-/g, ' ');

const nf = new Intl.NumberFormat('tr-TR', { notation: 'compact', maximumFractionDigits: 1 });
function ago(iso) {
  const m = Math.floor((Date.now() - new Date(iso)) / 60000);
  if (m < 60) return Math.max(1, m) + ' dk önce';
  const h = Math.floor(m / 60); if (h < 24) return h + ' saat önce';
  const d = Math.floor(h / 24); if (d < 30) return d + ' gün önce';
  const mo = Math.floor(d / 30); if (mo < 12) return mo + ' ay önce';
  return Math.floor(mo / 12) + ' yıl önce';
}
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const txt = (tag, cls, t) => { const e = el(tag, cls); e.textContent = t; return e; };

const curProf = () => R.selectedProfile;
const curMc = () => (curProf() || {}).mc || '';
const isFabric = () => !!curProf() && curProf().loader === 'fabric';

// ---------- kurulum bilgisi ----------
function renderInstance() {
  const p = curProf();
  $('#mrInstance').textContent = p ? p.name + ' · ' + R.LOADER_NAME[p.loader] + ' ' + p.mc : 'Profil yok';
  const fab = isFabric() || !TYPES[S.type].fabric;
  $('#mrWarn').textContent = TYPES[S.type].label + ' yüklemek için Fabric sürümü seçmelisin.';
  $('#mrWarn').classList.toggle('hidden', fab);
  $('.mr-inst').classList.toggle('hidden', S.type === 'modpack');
  const alt = R.profiles.find(x => x.loader === 'fabric');
  $('#mrSwitch').textContent = alt ? alt.name + ' profiline geç' : 'Fabric profili oluştur';
  $('#mrSwitch').classList.toggle('hidden', fab);
  $('#mrQuery').placeholder = TYPES[S.type].search;
  $('#mrInstLabel').textContent = S.type === 'modpack' ? 'Kurulu paketler' : 'Yüklü ' + TYPES[S.type].plural;
}
$('#mrSwitch').onclick = () => {
  const alt = R.profiles.find(x => x.loader === 'fabric');
  if (alt) R.selectProfile(alt.id); else R.newProfileDialog();
};

async function refreshInstalled() {
  if (!R.selected) return;
  try { S.installed = await R.api.modsInstalled(R.selected); } catch { S.installed = {}; }
  $('#mrInstCount').textContent = instIds().length;
}
const instIds = () => S.type === 'modpack'
  ? R.profiles.filter(p => p.pack).map(p => p.pack.project)
  : Object.keys(S.installed).filter(k => (S.installed[k].type || 'mod') === S.type);

// ---------- kategoriler (Modrinth'in kendi ikonlarıyla) ----------
async function loadCategories() {
  let cats = [];
  try {
    if (!allCats) { const r = await fetch(API + '/tag/category'); allCats = await r.json(); }
    cats = allCats.filter(c => c.project_type === S.type && (c.header === 'categories' || (S.type === 'shader' && c.header === 'features')));
  } catch {
    cats = S.type === 'mod' ? Object.keys(CAT_TR).map(name => ({ name, icon: '' })) : [];
  }
  const box = $('#mrCats'); box.innerHTML = '';
  cats.sort((a, b) => trCat(a.name).localeCompare(trCat(b.name), 'tr')).forEach(c => {
    if (c.icon) { let svg = c.icon.replace(/currentColor/g, '#8e96a1'); if (!/xmlns=/.test(svg)) svg = svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"'); catIcons[c.name] = 'data:image/svg+xml;utf8,' + encodeURIComponent(svg); }
    const l = el('label', 'mr-check');
    const i = el('input'); i.type = 'checkbox'; i.checked = S.cats.has(c.name);
    i.onchange = () => { i.checked ? S.cats.add(c.name) : S.cats.delete(c.name); S.page = 0; search(); };
    l.append(i, el('span', 'box'));
    if (catIcons[c.name]) { const im = el('img'); im.src = catIcons[c.name]; im.style.cssText = 'width:16px;height:16px'; l.append(im); }
    l.append(document.createTextNode(trCat(c.name)));
    box.append(l);
  });
}
document.querySelectorAll('[data-env]').forEach(i => i.onchange = () => { i.checked ? S.env.add(i.dataset.env) : S.env.delete(i.dataset.env); S.page = 0; search(); });
$('#mrOpen').onchange = (e) => { S.open = e.target.checked; S.page = 0; search(); };
$('#mrClear').onclick = () => {
  S.cats.clear(); S.env.clear(); S.open = false;
  document.querySelectorAll('.mr-filters input[type=checkbox]').forEach(i => i.checked = false);
  S.page = 0; search();
};

// ---------- arama ----------
function facets() {
  const f = [['project_type:' + S.type]];
  if (S.type === 'mod' || S.type === 'modpack') f.push(['categories:fabric']);
  if (S.type === 'shader') f.push(['categories:iris']);
  const mc = curMc(); if (mc && S.type !== 'modpack') f.push(['versions:' + mc]);
  S.cats.forEach(c => f.push(['categories:' + c]));
  if (S.env.has('client')) f.push(['client_side:required', 'client_side:optional']);
  if (S.env.has('server')) f.push(['server_side:required', 'server_side:optional']);
  if (S.open) f.push(['open_source:true']);
  return f;
}
async function search() {
  if (S.tab !== 'browse') return;
  const my = ++reqId;
  const box = $('#mrResults');
  box.innerHTML = '';
  for (let i = 0; i < 4; i++) box.append(el('div', 'mr-skel'));
  const q = new URLSearchParams({ query: S.query, index: S.sort, offset: S.page * S.limit, limit: S.limit, facets: JSON.stringify(facets()) });
  try {
    const r = await fetch(API + '/search?' + q);
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    if (my !== reqId) return;
    S.total = d.total_hits;
    box.innerHTML = '';
    if (!d.hits.length) box.append(txt('div', 'mr-empty', 'Sonuç bulunamadı. Filtreleri değiştirmeyi dene.'));
    d.hits.forEach(h => box.append(card(h)));
    pager();
    $('.mr-main').scrollTop = 0;
  } catch (e) {
    if (my !== reqId) return;
    box.innerHTML = '';
    box.append(txt('div', 'mr-empty', 'Modrinth\'e bağlanılamadı. İnternet bağlantını kontrol et.'));
    $('#mrPager').innerHTML = ''; $('#mrPagerTop').innerHTML = '';
  }
}

function installButton(id) {
  const wrap = el('div'); wrap.style.cssText = 'display:flex;gap:8px';
  if (S.busy.has(id)) {
    const b = el('button', 'mr-btn', ICON.dl + 'Yükleniyor…'); b.disabled = true; wrap.append(b);
  } else if (S.type === 'modpack') {
    const has = R.profiles.some(p => p.pack && p.pack.project === id);
    const b = el('button', has ? 'mr-btn ghost' : 'mr-btn', has ? ICON.check + 'Kurulu' : ICON.dl + 'Profil olarak kur');
    b.onclick = () => install(id); wrap.append(b);
  } else if (S.installed[id]) {
    const b = el('button', 'mr-btn ghost', ICON.check + 'Yüklü'); b.disabled = true;
    const rm = el('button', 'icon-btn no', ICON.trash); rm.setAttribute('aria-label', 'Kaldır'); rm.title = 'Kaldır';
    rm.onclick = () => remove(id);
    wrap.append(b, rm);
  } else {
    const b = el('button', 'mr-btn', ICON.dl + 'Yükle');
    b.onclick = () => install(id);
    wrap.append(b);
  }
  return wrap;
}

function card(h) {
  const c = el('article', 'mr-item'); c.dataset.id = h.project_id;
  let icon;
  if (h.icon_url) { icon = el('img', 'mr-icon'); icon.src = h.icon_url; icon.alt = ''; icon.loading = 'lazy'; }
  else icon = el('div', 'mr-icon', ICON.box);

  const tr = el('div', 'mr-titlerow');
  const t = txt('span', 'mr-title', h.title); t.onclick = () => R.api.open('https://modrinth.com/' + TYPES[S.type].url + '/' + h.slug);
  const a = el('span', 'mr-author'); a.append('yapan: ', txt('b', '', h.author));
  tr.append(t, a);

  const desc = txt('p', 'mr-desc', h.description);

  const tags = el('div', 'mr-tags');
  const env = [];
  if (h.client_side !== 'unsupported') env.push(['client', h.server_side !== 'unsupported' ? 'İstemci ve sunucu' : 'İstemci']);
  else if (h.server_side !== 'unsupported') env.push(['server', 'Sunucu']);
  env.forEach(([k, l]) => { const s = el('span', 'mr-tag env', ICON[k]); s.append(l); tags.append(s); });
  (h.display_categories || h.categories || []).filter(x => !['fabric', 'forge', 'quilt', 'neoforge', 'iris', 'optifine', 'canvas', 'vanilla', 'minecraft'].includes(x) && !/^\d+x/.test(x)).slice(0, 4).forEach(cat => {
    const s = el('span', 'mr-tag');
    if (catIcons[cat]) { const im = el('img'); im.src = catIcons[cat]; im.style.cssText = 'width:15px;height:15px'; s.append(im); }
    s.append(trCat(cat)); tags.append(s);
  });

  const side = el('div', 'mr-side');
  const stats = el('div'); stats.style.cssText = 'display:flex;flex-direction:column;align-items:flex-end;gap:4px';
  const d1 = el('div', 'mr-stat', ICON.dl); d1.append(txt('b', '', nf.format(h.downloads)), ' indirme');
  const d2 = el('div', 'mr-stat', ICON.heart); d2.append(txt('b', '', nf.format(h.follows)), ' takipçi');
  stats.append(d1, d2);
  const btn = installButton(h.project_id); btn.className = 'mr-install';
  const upd = el('div', 'mr-upd', ICON.clock); upd.append(ago(h.date_modified) + ' güncellendi');
  side.append(stats, btn, upd);

  c.append(icon, tr, side, desc, tags);
  return c;
}

function pager() {
  const pages = Math.ceil(S.total / S.limit);
  [$('#mrPager'), $('#mrPagerTop')].forEach(p => {
    p.innerHTML = '';
    if (pages <= 1) return;
    const go = (n) => { S.page = n; search(); };
    const btn = (label, n, on, dis) => { const b = el('button', on ? 'on' : '', label); b.disabled = !!dis; b.onclick = () => go(n); p.append(b); };
    btn('‹', S.page - 1, false, S.page === 0);
    const set = new Set([0, pages - 1, S.page - 1, S.page, S.page + 1].filter(n => n >= 0 && n < pages));
    let last = -1;
    [...set].sort((a, b) => a - b).forEach(n => { if (n - last > 1) p.append(txt('span', '', '…')); btn(String(n + 1), n, n === S.page); last = n; });
    btn('›', S.page + 1, false, S.page >= pages - 1);
  });
}

function refreshButtons() {
  document.querySelectorAll('.mr-item[data-id]').forEach(c => {
    const old = c.querySelector('.mr-install'); if (!old) return;
    const nb = installButton(c.dataset.id); nb.className = 'mr-install'; old.replaceWith(nb);
  });
}

// ---------- kur / kaldır ----------
async function install(id) {
  if (S.type === 'modpack') {
    if (R.profiles.some(p => p.pack && p.pack.project === id) && !confirm('Bu paket zaten kurulu. Yeni bir profil olarak tekrar kurulsun mu?')) return;
    S.busy.add(id); refreshButtons();
    try {
      const st = await R.api.modpackInstall(id);
      R.setStore(st); R.emit('version', st.selected);
      R.toast('Mod paketi yeni profil olarak kuruldu ve seçildi.');
    } catch (e) { R.toast(e.message); }
    S.busy.delete(id); refreshButtons(); $('#mrInstCount').textContent = instIds().length;
    return;
  }
  if (TYPES[S.type].fabric && !isFabric()) { R.toast(TYPES[S.type].label + ' yüklemek için önce bir Fabric profili seç.'); return; }
  S.busy.add(id); refreshButtons();
  try {
    S.installed = await R.api.modInstall(id, R.selected, S.type);
    R.emit('mods-changed');
    R.toast(S.type === 'mod' ? 'Mod yüklendi. Gerekli diğer modlar da kuruldu.' : S.type === 'shader' ? 'Shader yüklendi. Oyunda Seçenekler → Video → Shader Paketleri\'nden aç.' : 'Kaynak paketi yüklendi. Oyunda Seçenekler → Kaynak Paketleri\'nden aç.');
  } catch (e) { R.toast(e.message); }
  S.busy.delete(id);
  $('#mrInstCount').textContent = instIds().length;
  refreshButtons();
  if (S.tab === 'installed') renderInstalled();
}
async function remove(id) {
  try { S.installed = await R.api.modRemove(id, R.selected); } catch (e) { R.toast(e.message); }
  $('#mrInstCount').textContent = instIds().length;
  refreshButtons();
  if (S.tab === 'installed') renderInstalled();
}

function renderInstalled() {
  const box = $('#mrResults'); box.innerHTML = '';
  $('#mrPager').innerHTML = ''; $('#mrPagerTop').innerHTML = '';
  if (S.type === 'modpack') {
    const packs = R.profiles.filter(p => p.pack);
    if (!packs.length) { box.append(txt('div', 'mr-empty', 'Henüz kurulu mod paketi yok. Keşfet sekmesinden bir paket kurduğunda yeni bir profil olarak eklenir.')); return; }
    packs.forEach(p => {
      const c = el('article', 'mr-item'); c.style.gridTemplateColumns = '64px minmax(0,1fr) auto';
      const icon = R.profIcon(p, 64);
      icon.classList.add('mr-icon'); icon.style.cssText = 'width:64px;height:64px;border-radius:12px;grid-row:span 2';
      const tr = el('div', 'mr-titlerow'); tr.append(txt('span', 'mr-title', p.name));
      const sub = txt('p', 'mr-desc', 'Fabric ' + p.mc + ' · paket sürümü ' + p.pack.version);
      const side = el('div', 'mr-side'); side.style.cssText = 'grid-row:1 / span 2;justify-content:center;min-width:0';
      const go = el('button', 'mr-btn', 'Profili aç'); go.onclick = () => { R.selectProfile(p.id); R.showPage('profile'); R.openProfile(p.id); };
      side.append(go); c.append(icon, tr, side, sub); box.append(c);
    });
    return;
  }
  const ids = instIds();
  if (!ids.length) { box.append(txt('div', 'mr-empty', 'Bu sürümde yüklü ' + TYPES[S.type].plural.toLocaleLowerCase('tr') + ' yok. Keşfet sekmesinden yükleyebilirsin.')); return; }
  ids.sort((a, b) => S.installed[a].title.localeCompare(S.installed[b].title, 'tr')).forEach(id => {
    const m = S.installed[id];
    const c = el('article', 'mr-item'); c.style.gridTemplateColumns = '64px minmax(0,1fr) auto';
    let icon;
    if (m.icon) { icon = el('img', 'mr-icon'); icon.src = m.icon; } else icon = el('div', 'mr-icon', ICON.box);
    icon.style.cssText = 'width:64px;height:64px;border-radius:12px;grid-row:span 2';
    const tr = el('div', 'mr-titlerow'); tr.append(txt('span', 'mr-title', m.title));
    if (m.dep) tr.append(txt('span', 'mr-tag env', 'bağımlılık'));
    const sub = txt('p', 'mr-desc', m.version + ' · ' + m.file);
    const side = el('div', 'mr-side'); side.style.cssText = 'grid-row:1 / span 2;justify-content:center;min-width:0';
    const rm = el('button', 'mr-btn red', ICON.trash + 'Kaldır'); rm.onclick = () => remove(id);
    side.append(rm);
    c.append(icon, tr, side, sub);
    box.append(c);
  });
}

// ---------- içerik türü ----------
document.querySelectorAll('[data-mrtype]').forEach(b => b.onclick = async () => {
  if (S.type === b.dataset.mrtype) return;
  S.type = b.dataset.mrtype; S.cats.clear(); S.page = 0;
  document.querySelectorAll('[data-mrtype]').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('.mr-filters input[type=checkbox]').forEach(i => i.checked = false);
  S.env.clear(); S.open = false;
  renderInstance(); await loadCategories(); await refreshInstalled();
  if (S.tab === 'installed') renderInstalled(); else search();
});

// ---------- sekmeler / olaylar ----------
document.querySelectorAll('[data-mrtab]').forEach(b => b.onclick = async () => {
  S.tab = b.dataset.mrtab;
  document.querySelectorAll('[data-mrtab]').forEach(x => x.classList.toggle('on', x === b));
  $('#mrBar').classList.toggle('hidden', S.tab !== 'browse');
  if (S.tab === 'installed') { await refreshInstalled(); renderInstalled(); } else search();
});
let deb;
$('#mrQuery').oninput = (e) => { clearTimeout(deb); deb = setTimeout(() => { S.query = e.target.value.trim(); S.page = 0; search(); }, 300); };
$('#mrSort').onchange = (e) => { S.sort = e.target.value; S.page = 0; search(); };
$('#mrLimit').onchange = (e) => { S.limit = Number(e.target.value); S.page = 0; search(); };

R.on('page', async (p) => {
  if (p !== 'mods') return;
  renderInstance();
  await refreshInstalled();
  if (!S.loaded) { S.loaded = true; await loadCategories(); search(); }
  else if (S.tab === 'installed') renderInstalled(); else refreshButtons();
});
R.on('version', async () => {
  renderInstance();
  if ($('#page-mods').classList.contains('hidden')) return;
  await refreshInstalled();
  S.page = 0;
  if (S.tab === 'installed') renderInstalled(); else search();
});
R.on('versions', renderInstance);
R.on('store', renderInstance);
R.on('mod-search', (q) => { $('#mrQuery').value = q; S.query = q; S.page = 0; S.tab = 'browse';
  document.querySelectorAll('[data-mrtab]').forEach(x => x.classList.toggle('on', x.dataset.mrtab === 'browse'));
  $('#mrBar').classList.remove('hidden'); if (S.loaded) search(); });
R.on('mods-changed', async () => { await refreshInstalled(); refreshButtons(); });
})();
