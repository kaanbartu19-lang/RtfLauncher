// Modrinth App tarzı profil sistemi: Kütüphane + profil sayfası
(() => {
const R = window.RTF;
const { $, el, txt, api } = R;
let current = null, ptab = 'content', mods = {}, modFilter = '', ctype = 'all';
const CT_NAME = { mod: 'Mod', resourcepack: 'Kaynak paketi', shader: 'Shader' };
const CT_DIR = { all: 'mods', mod: 'mods', resourcepack: 'resourcepacks', shader: 'shaderpacks' };

const ICON = {
  play: '<svg viewBox="0 0 24 24" class="fill"><path d="M7 4l13 8-13 8z"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
  folder: '<svg viewBox="0 0 24 24"><path d="M3 6h6l2 2h10v11H3z"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  clock: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  game: '<svg viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="11" rx="4"/><path d="M7 11v3M5.5 12.5h3M15 12h.01M18 13h.01"/></svg>',
  box: '<svg viewBox="0 0 24 24"><path d="M12 2.5l8.5 4.75v9.5L12 21.5l-8.5-4.75v-9.5zM3.5 7.25L12 12l8.5-4.75M12 12v9.5"/></svg>'
};

// ---------- kütüphane ----------
function renderLibrary() {
  const grid = $('#libGrid'); grid.innerHTML = '';
  const q = $('#libQuery').value.toLowerCase();
  const sort = $('#libSort').value;
  const list = R.profiles.filter(p => (p.name + ' ' + p.mc).toLowerCase().includes(q)).sort((a, b) =>
    sort === 'name' ? a.name.localeCompare(b.name, 'tr') : sort === 'created' ? b.created - a.created : (b.lastPlayed || 0) - (a.lastPlayed || 0));
  list.forEach(p => {
    const c = el('div', 'lib-card' + (p.id === R.selected ? ' sel' : ''));
    const ic = R.profIcon(p, 80);
    const play = el('button', 'lib-play', ICON.play); play.title = 'Oyna'; play.setAttribute('aria-label', p.name + ' oyna');
    play.onclick = (e) => { e.stopPropagation(); R.launch(p.id); };
    const iw = el('div', 'lib-iw'); iw.append(ic, play);
    const t = el('div', 'lib-text');
    t.append(txt('b', '', p.name));
    const meta = el('span', '', ICON.game); meta.append(R.LOADER_NAME[p.loader] + ' ' + p.mc); t.append(meta);
    const last = el('span', 'muted', ICON.clock); last.append(R.ago(p.lastPlayed)); t.append(last);
    c.append(iw, t);
    c.onclick = () => openProfile(p.id);
    grid.append(c);
  });
  const add = el('button', 'lib-card lib-add', ICON.plus + '<span>Yeni profil oluştur</span>');
  add.onclick = () => R.newProfileDialog();
  grid.append(add);
}
$('#libQuery').oninput = renderLibrary;
$('#libSort').onchange = renderLibrary;
$('#libNew').onclick = () => R.newProfileDialog();

// ---------- profil sayfası ----------
function openProfile(id) {
  current = id; ptab = 'content'; modFilter = '';
  R.showPage('profile');
  document.querySelectorAll('[data-ptab]').forEach(x => x.classList.toggle('on', x.dataset.ptab === ptab));
  renderProfile();
}
R.on('open-profile', openProfile);
R.on('profile-tab', (t) => { ptab = t; document.querySelectorAll('[data-ptab]').forEach(x => x.classList.toggle('on', x.dataset.ptab === ptab)); renderBody(); });
$('#profBack').onclick = () => R.showPage('library');

function prof() { return R.profiles.find(p => p.id === current); }
function renderHeader() {
  const p = prof(); if (!p) return;
  const ib = $('#profIcon'); ib.innerHTML = ''; ib.append(R.profIcon(p, 96));
  $('#profName').textContent = p.name;
  const m = $('#profMeta'); m.innerHTML = '';
  const a = el('span', '', ICON.game); a.append(R.LOADER_NAME[p.loader] + ' ' + p.mc);
  const b = el('span', '', ICON.clock); b.append('Son oynama: ' + R.ago(p.lastPlayed));
  const c = el('span', '', ICON.play.replace('class="fill"', '')); c.append('Oynama süresi: ' + R.playTime(p.playTime));
  m.append(a, b, c);
  $('#profPlay').disabled = R.busy;
}
$('#profPlay').onclick = () => R.launch(current);
$('#profFolder').onclick = async () => api.openPath(await api.profileDir(current));
$('#profIcon').onclick = async () => { R.setStore(await api.profileIcon(current)); renderHeader(); };
document.querySelectorAll('[data-ptab]').forEach(b => b.onclick = () => {
  ptab = b.dataset.ptab;
  document.querySelectorAll('[data-ptab]').forEach(x => x.classList.toggle('on', x === b));
  renderBody();
});

async function renderProfile() { renderHeader(); await renderBody(); }

async function renderBody() {
  const body = $('#profBody'); body.innerHTML = '';
  const p = prof(); if (!p) return;
  if (ptab === 'content') return renderContent(body, p);
  if (ptab === 'tools') return R.profileTools ? R.profileTools(body, p) : null;
  if (ptab === 'worlds') return renderWorlds(body, p);
  return renderOptions(body, p);
}

async function renderContent(body, p) {
  const bar = el('div', 'pc-bar');
  const sl = el('label', 'mr-search'); sl.innerHTML = '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>';
  const si = el('input'); si.placeholder = 'İçerikte ara...'; si.value = modFilter; si.setAttribute('aria-label', 'İçerikte ara');
  si.oninput = () => { modFilter = si.value.toLowerCase(); drawList(); };
  sl.append(si);
  const add = el('button', 'mr-btn', ICON.plus + 'İçerik ekle');
  add.onclick = () => { R.selectProfile(p.id); R.showPage('mods'); };
  const fold = el('button', 'mr-btn ghost', ICON.folder + 'Klasörü aç');
  fold.onclick = async () => api.openPath(await api.profileDir(p.id, CT_DIR[ctype]));
  bar.append(sl, add, fold);
  body.append(bar);
  const chips = el('div', 'pc-chips');
  [['all', 'Tümü'], ['mod', 'Modlar'], ['resourcepack', 'Kaynak paketleri'], ['shader', 'Shaderlar']].forEach(([k, l]) => {
    const c = txt('button', 'pc-chip' + (ctype === k ? ' on' : ''), l);
    c.onclick = () => { ctype = k; chips.querySelectorAll('.pc-chip').forEach(x => x.classList.toggle('on', x === c)); drawList(); };
    chips.append(c);
  });
  body.append(chips);
  const table = el('div', 'pc-table');
  const head = el('div', 'pc-row pc-headrow');
  head.append(txt('span', '', 'Ad'), txt('span', '', 'Sürüm'), txt('span', '', 'Etkin'), txt('span', '', ''));
  table.append(head);
  const listBox = el('div'); table.append(listBox);
  body.append(table);
  mods = await api.modsInstalled(p.id);
  function drawList() {
    listBox.innerHTML = '';
    const ids = Object.keys(mods).filter(k => (ctype === 'all' || (mods[k].type || 'mod') === ctype) && (mods[k].title + ' ' + mods[k].file).toLowerCase().includes(modFilter))
      .sort((a, b) => mods[a].title.localeCompare(mods[b].title, 'tr'));
    if (!ids.length) { listBox.append(el('div', 'soc-empty', Object.keys(mods).length ? 'Aramayla eşleşen içerik yok.' : (p.loader !== 'fabric' ? 'Bu Vanilla profiline kaynak paketi ekleyebilirsin. Mod ve shader için Fabric profili gerekir.' : 'Burada henüz içerik yok. "İçerik ekle" ile Modrinth\'ten mod, kaynak paketi veya shader ekleyebilirsin.'))); return; }
    ids.forEach(k => {
      const m = mods[k];
      const r = el('div', 'pc-row' + (m.enabled === false ? ' off' : ''));
      const nm = el('div', 'pc-name');
      if (m.icon) { const i = el('img', 'pc-ic'); i.src = m.icon; i.alt = ''; nm.append(i); } else nm.append(el('div', 'pc-ic', ICON.box));
      const tt = el('div'); tt.append(txt('b', '', m.title), txt('small', '', m.file));
      if (m.dep) tt.querySelector('b').append(txt('span', 'mr-tag env tiny', 'bağımlılık'));
      if ((m.type || 'mod') !== 'mod') tt.querySelector('b').append(txt('span', 'mr-tag tiny', CT_NAME[m.type]));
      nm.append(tt);
      const ver = txt('span', 'pc-ver', m.version);
      const sw = el('button', 'switch' + (m.enabled === false ? '' : ' on')); sw.setAttribute('role', 'switch'); sw.setAttribute('aria-checked', String(m.enabled !== false)); sw.setAttribute('aria-label', m.title + ' etkin');
      sw.onclick = async () => { mods = await api.modToggle(k, p.id); drawList(); R.emit('mods-changed'); };
      const del = el('button', 'icon-btn no', ICON.trash); del.title = 'Kaldır'; del.setAttribute('aria-label', m.title + ' kaldır');
      del.onclick = async () => { mods = await api.modRemove(k, p.id); drawList(); R.emit('mods-changed'); };
      r.append(nm, ver, sw, del);
      listBox.append(r);
    });
  }
  drawList();
}

async function renderWorlds(body, p) {
  const list = await api.worlds(p.id);
  const bar = el('div', 'pc-bar');
  const fold = el('button', 'mr-btn ghost', ICON.folder + 'Saves klasörü');
  fold.onclick = async () => api.openPath(await api.profileDir(p.id, 'saves'));
  bar.append(fold); body.append(bar);
  if (!list.length) { body.append(el('div', 'mr-empty', 'Bu profilde henüz dünya yok. Oyunu başlatıp bir dünya oluştur.')); return; }
  const g = el('div', 'world-grid');
  list.forEach((w, i) => {
    const c = el('div', 'world');
    const im = el('img'); im.src = w.icon || `assets/w${(i % 2) + 1}.jpg`; im.alt = '';
    const t = el('div'); t.append(txt('b', '', w.name), txt('small', '', R.ago(w.time)));
    const o = el('button', 'icon-btn', ICON.folder); o.title = 'Klasörü aç'; o.setAttribute('aria-label', w.name + ' klasörünü aç');
    o.onclick = () => api.openPath(w.path);
    c.append(im, t, o); g.append(c);
  });
  body.append(g);
}

function renderOptions(body, p) {
  const card = el('div', 'set-card');
  const name = el('input'); name.value = p.name; name.maxLength = 40;
  const l1 = txt('label', '', 'Profil adı'); l1.append(name);
  const ram = el('input'); ram.type = 'range'; ram.min = 1; ram.max = 16; ram.value = p.ram || R.store.settings.ram;
  const rv = txt('b', '', (p.ram || R.store.settings.ram) + ' GB' + (p.ram ? '' : ' (genel ayar)'));
  ram.oninput = () => { rv.textContent = ram.value + ' GB'; };
  const l2 = txt('label', '', 'Bu profile özel RAM: '); l2.append(rv, ram);
  const reset = txt('button', 'linkish', 'Genel RAM ayarını kullan');
  reset.onclick = async () => { R.setStore(await api.profileUpdate(p.id, { ram: null })); renderBody(); };
  const ver = el('select');
  const list = p.loader === 'fabric' ? R.gameVersions.releases.filter(v => R.gameVersions.fabric.includes(v)) : R.gameVersions.releases;
  (list.length ? list : [p.mc]).forEach(v => { const o = txt('option', '', v); o.value = v; ver.append(o); });
  ver.value = p.mc;
  const l3 = txt('label', '', 'Oyun sürümü'); l3.append(ver);
  const warn = txt('p', 'muted small', 'Sürüm değiştirirsen modların yeni sürümle uyumlu olmayabilir.');
  const save = el('button', 'mr-btn', 'Kaydet');
  save.onclick = async () => {
    try { R.setStore(await api.profileUpdate(p.id, { name: name.value.trim() || p.name, mc: ver.value, ram: Number(ram.value) })); renderHeader(); R.toast('Profil kaydedildi.'); }
    catch (e) { R.toast(e.message); }
  };
  card.append(txt('h2', '', 'Genel'), l1, l3, warn, l2, reset, save);

  const danger = el('div', 'set-card danger-card');
  const del = el('button', 'mr-btn red', ICON.trash + 'Profili sil');
  del.onclick = () => R.modal((box, close) => {
    box.append(txt('h2', '', 'Profili sil'), txt('p', '', '"' + p.name + '" profili; modları, dünyaları ve ayarlarıyla birlikte kalıcı olarak silinecek. Bu işlem geri alınamaz.'));
    const acts = el('div', 'modal-actions');
    const c = txt('button', 'ghost', 'Vazgeç'); c.onclick = close;
    const ok = txt('button', 'primary red', 'Kalıcı olarak sil');
    ok.onclick = async () => { try { R.setStore(await api.profileDelete(p.id)); close(); R.showPage('library'); R.toast('Profil silindi.'); } catch (e) { R.toast(e.message); } };
    acts.append(c, ok); box.append(acts);
  });
  danger.append(txt('h2', '', 'Tehlikeli bölge'), txt('p', 'muted small', 'Profili silmek klasöründeki her şeyi (dünyalar dahil) siler.'), del);
  body.append(card, danger);
}

// ---------- olaylar ----------
R.on('page', (p) => { if (p === 'library') renderLibrary(); });
R.on('store', () => { if (R.page === 'library') renderLibrary(); if (R.page === 'profile') renderHeader(); });
R.on('busy', () => { if (R.page === 'profile') renderHeader(); });
R.on('mods-changed', () => { if (R.page === 'profile' && ptab === 'content') renderBody(); });
R.on('played', () => { if (R.page === 'library') renderLibrary(); });
})();
