// Kozmetik: Essential gardırobu tarzı (pelerin, kanat, şapka, aura) + skin + resmî pelerin
(() => {
const R = window.RTF;
const { $, el, txt, api } = R;

const TYPE_NAME = { cape: 'Pelerin', wings: 'Kanat', hat: 'Şapka', aura: 'Aura' };
const RARITY = {
  common: { name: 'Yaygın', color: '#9aa3ad' },
  rare: { name: 'Nadir', color: '#3e9bff' },
  epic: { name: 'Epik', color: '#b05cff' },
  legendary: { name: 'Efsanevi', color: '#ffaa2b' }
};
const RANK = { legendary: 0, epic: 1, rare: 2, common: 3 };
R.RARITY = RARITY; R.TYPE_NAME = TYPE_NAME;
const NEW_MS = 7 * 24 * 3600 * 1000;
const SORTS = [['rarity', 'Nadirlik'], ['new', 'En yeni'], ['priceAsc', 'Fiyat (artan)'], ['priceDesc', 'Fiyat (azalan)'], ['name', 'Ada göre']];

let view = 'all', sort = 'rarity', query = '', selected = null, walking = false, facing = 'front';
let preview = null, skin = null, mcProf = null;
const srv = () => R.srv ? R.srv.state : { shop: [], owned: [], equipped: {}, rc: 0, friends: [] };
const fmt = (n) => new Intl.NumberFormat('tr-TR').format(n);
const itemById = (id) => srv().shop.find(x => x.id === id);

// ---------- menü ----------
const NAV = [
  { k: 'owned', label: 'Sahip olduklarım', cls: 'green', icon: '<svg viewBox="0 0 24 24"><path d="M8 3l4 2 4-2 5 4-3 3-2-1v12H8V9L6 10 3 7z"/></svg>' },
  { k: 'skin', label: 'Skin', cls: 'pink', icon: '★' },
  { k: 'official', label: 'Resmî pelerin', cls: 'orange', icon: '♥' },
  { k: 'crates', label: 'Kasalar', cls: 'purple', icon: '<svg viewBox="0 0 24 24"><path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/></svg>' },
  { k: 'bundles', label: 'Paketler', cls: 'blue', icon: '<svg viewBox="0 0 24 24"><path d="M4 7h16v13H4zM9 7V4h6v3"/></svg>' },
  { k: 'all', label: 'Kozmetikler', cls: 'yellow head', icon: '<svg viewBox="0 0 24 24" class="fill"><path d="M3 8l4 3 5-6 5 6 4-3-2 11H5z"/></svg>' },
  { k: 'cape', label: 'Pelerin', cls: 'sub' },
  { k: 'wings', label: 'Kanat', cls: 'sub' },
  { k: 'hat', label: 'Şapka', cls: 'sub' },
  { k: 'aura', label: 'Aura', cls: 'sub' }
];
function renderNav() {
  const nav = $('#ewNav'); nav.innerHTML = '';
  NAV.forEach((n, i) => {
    if (i === 5) nav.append(el('div', 'ew-sep'));
    const b = el('button', 'ew-ni ' + n.cls + (view === n.k ? ' on' : ''));
    b.append(txt('span', '', n.label));
    if (n.icon) { const ic = el('i', '', n.icon); b.append(ic); }
    b.onclick = () => { view = n.k; selected = null; closeCtx(); renderNav(); renderBody(); applyPreview(); renderInfo(); };
    nav.append(b);
  });
}
$('#ewBack').onclick = () => R.showPage('home');
$('#ewExit').onclick = () => R.showPage('home');
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || R.page !== 'cosmetics') return;
  if (!$('#modal').classList.contains('hidden')) return; // önce açık pencere kapansın
  if (!$('#ewCtx').classList.contains('hidden')) return closeCtx();
  R.showPage('home');
});

// ---------- araçlar ----------
$('#ewSearchBtn').onclick = () => { const b = $('#ewSearchBox'); b.classList.toggle('hidden'); if (!b.classList.contains('hidden')) $('#ewSearch').focus(); else { query = ''; $('#ewSearch').value = ''; renderBody(); } };
$('#ewSearch').oninput = (e) => { query = e.target.value.toLowerCase(); renderBody(); };
$('#ewSortBtn').onclick = (e) => {
  e.stopPropagation();
  const m = $('#ewSortMenu'); m.innerHTML = '';
  SORTS.forEach(([k, l]) => { const b = txt('button', k === sort ? 'on' : '', l); b.onclick = () => { sort = k; m.classList.add('hidden'); renderBody(); }; m.append(b); });
  m.classList.toggle('hidden');
};
document.addEventListener('click', (e) => {
  if (!e.target.closest('#ewSortMenu, #ewSortBtn')) $('#ewSortMenu').classList.add('hidden');
  if (!e.target.closest('#ewCtx, .ew-card')) closeCtx();
});

function renderWallet() {
  const s = srv();
  $('#cosBalance').textContent = fmt(s.rc || 0);
  $('#rcBalance').textContent = fmt(s.rc || 0);
  $('#rcChip').classList.toggle('hidden', !(R.srv && R.srv.online));
}

// ---------- 3D önizleme (sağ panel) ----------
let skinP = null;
function getSkin(force) {
  if (skinP && !force) return skinP;
  skinP = api.skinData().catch(() => ({ src: 'assets/default-skin.png', slim: false })).then(sk => { skin = sk; R.cosThumbSkin(sk.src, sk.slim); return sk; });
  return skinP;
}
function ensurePreview() {
  if (preview) return;
  const st = $('#ewStage');
  st.innerHTML = '';
  const w = Math.max(260, st.clientWidth), h = Math.max(320, st.clientHeight);
  preview = new R.Preview(st, { width: w, height: h, zoom: 0.7 });
  preview.walk(walking);
  preview.face(facing);
  getSkin().then(sk => preview && preview.setSkin(sk.src, sk.slim));
  applyPreview();
}
function dropPreview() { if (preview) { preview.dispose(); preview = null; } }
async function applyPreview() {
  if (!preview) return;
  const s = srv();
  const show = { cape: itemById(s.equipped.cape), wings: itemById(s.equipped.wings), hat: itemById(s.equipped.hat), aura: itemById(s.equipped.aura) };
  if (selected) {
    show[selected.type] = selected;
    if (selected.type === 'cape') show.wings = null;
    if (selected.type === 'wings') show.cape = null;
  }
  const back = show.wings || show.cape;
  const [backImg, hatImg, auraImg] = await Promise.all([R.cosImg(back), R.cosImg(show.hat), R.cosImg(show.aura)]);
  if (!preview) return;
  await preview.setBack(back ? backImg : null, show.wings ? 'wings' : 'cape');
  await preview.setHat(show.hat ? hatImg : null);
  await preview.setAura(show.aura ? { color: show.aura.color, img: auraImg } : null);
}
$('#ewWalk').onclick = () => { walking = !walking; $('#ewWalk').classList.toggle('on', walking); preview && preview.walk(walking); };
$('#ewPrev').onclick = () => preview && preview.turn(-Math.PI / 2);
$('#ewNext').onclick = () => preview && preview.turn(Math.PI / 2);
$('#ewRotL').onclick = () => preview && preview.turn(-Math.PI / 4);
$('#ewRotR').onclick = () => preview && preview.turn(Math.PI / 4);
$('#ewFace').onclick = () => { facing = facing === 'back' ? 'front' : 'back'; preview && preview.view(facing); };

// ---------- seçili kozmetik bilgisi ----------
function renderInfo() {
  const box = $('#ewInfo'); box.innerHTML = '';
  const s = srv();
  $('#ewName').textContent = R.account ? R.account.name : 'Gardırop';
  if (!selected) {
    const eq = ['cape', 'wings', 'hat', 'aura'].map(k => itemById(s.equipped[k])).filter(Boolean);
    box.append(txt('small', 'ew-muted', eq.length ? 'Takılı: ' + eq.map(i => i.name).join(', ') : 'Bir kozmetiğe tıklayıp üstünde dene.'));
    return;
  }
  const it = selected, r = RARITY[it.rarity] || RARITY.common;
  const owned = s.owned.includes(it.id), on = s.equipped[it.type] === it.id;
  const t = el('div', 'ew-it');
  const rr = txt('span', 'ew-rar', r.name + ' ' + TYPE_NAME[it.type]); rr.style.color = r.color;
  t.append(txt('b', '', it.name), rr);
  box.append(t);
  const b = el('button', 'ew-btn ' + (on ? '' : owned ? 'green' : 'blue'));
  if (on) { b.textContent = 'Çıkar'; b.onclick = () => R.srv.send({ type: 'equip', slot: it.type, id: null }); }
  else if (owned) { b.textContent = 'Kuşan'; b.onclick = () => R.srv.send({ type: 'equip', slot: it.type, id: it.id }); }
  else { b.innerHTML = 'Satın al · ' + fmt(it.price) + ' <span class="rc-coin sm">RC</span>'; b.disabled = (s.rc || 0) < it.price; b.onclick = () => buyDialog(it); }
  box.append(b);
}

// ---------- satın al / hediye ----------
function buyDialog(it) {
  const s = srv(), r = RARITY[it.rarity] || RARITY.common;
  R.modal((box, close) => {
    box.append(txt('h2', '', it.name), txt('p', '', r.name + ' ' + TYPE_NAME[it.type].toLowerCase() + ' · ' + fmt(it.price) + ' RC bakiyenden düşülecek. Kalan: ' + fmt((s.rc || 0) - it.price) + ' RC'));
    const a = el('div', 'modal-actions'); const c = txt('button', 'ghost', 'Vazgeç'); c.onclick = close;
    const ok = txt('button', 'primary', 'Satın al ve kuşan'); ok.disabled = (s.rc || 0) < it.price;
    ok.onclick = () => { R.srv.send({ type: 'buy', id: it.id }); close(); };
    a.append(c, ok); box.append(a);
  });
}
function giftDialog(it) {
  const s = srv();
  R.modal((box, close) => {
    box.append(txt('h2', '', '🎁 ' + it.name + ' hediye et'));
    if (!s.friends.length) { box.append(txt('p', '', 'Hediye için önce arkadaş eklemelisin.')); const a = el('div', 'modal-actions'); const c = txt('button', 'primary', 'Tamam'); c.onclick = close; a.append(c); box.append(a); return; }
    const who = el('select'); s.friends.forEach(f => { const o = txt('option', '', f.name); o.value = f.name; who.append(o); });
    const l = txt('label', '', 'Kime'); l.append(who);
    box.append(l, txt('p', '', fmt(it.price) + ' RC bakiyenden düşülecek.'));
    const a = el('div', 'modal-actions'); const c = txt('button', 'ghost', 'Vazgeç'); c.onclick = close;
    const ok = txt('button', 'primary', 'Hediye et'); ok.disabled = (s.rc || 0) < it.price;
    ok.onclick = () => { R.srv.send({ type: 'gift', id: it.id, name: who.value }); close(); };
    a.append(c, ok); box.append(a);
  });
}
function closeCtx() { $('#ewCtx').classList.add('hidden'); }
function openCtx(it, x, y) {
  const s = srv(), m = $('#ewCtx'); m.innerHTML = '';
  const owned = s.owned.includes(it.id), on = s.equipped[it.type] === it.id;
  const add = (icon, label, fn, dis) => { const b = el('button', '', icon); b.append(label); b.disabled = !!dis; b.onclick = () => { closeCtx(); fn(); }; m.append(b); };
  const CART = '<svg viewBox="0 0 24 24"><path d="M3 4h2l2 11h11l2-8H6M9 20h.01M17 20h.01"/></svg>';
  const GIFT = '<svg viewBox="0 0 24 24"><path d="M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-1-3-5-4-5-1 0 1 1 1 5 1zm0 0c1-3 5-4 5-1 0 1-1 1-5 1z"/></svg>';
  const SHIRT = '<svg viewBox="0 0 24 24"><path d="M8 3l4 2 4-2 5 4-3 3-2-1v12H8V9L6 10 3 7z"/></svg>';
  if (on) add(SHIRT, 'Çıkar', () => R.srv.send({ type: 'equip', slot: it.type, id: null }));
  else if (owned) add(SHIRT, 'Kuşan', () => R.srv.send({ type: 'equip', slot: it.type, id: it.id }));
  else add(CART, 'Satın al', () => buyDialog(it), (s.rc || 0) < it.price);
  add(GIFT, 'Arkadaşa hediye et', () => giftDialog(it));
  const host = $('#page-cosmetics').getBoundingClientRect();
  m.style.left = Math.min(x - host.left, host.width - 220) + 'px';
  m.style.top = Math.min(y - host.top, host.height - 100) + 'px';
  m.classList.remove('hidden');
}

// ---------- orta panel ----------
function renderBody() {
  renderWallet();
  const body = $('#cosBody'); body.innerHTML = '';
  const title = { all: 'Kozmetikler', owned: 'Sahip olduklarım', skin: 'Skin', official: 'Resmî pelerin', crates: 'Kasalar', bundles: 'Paketler', cape: 'Pelerinler', wings: 'Kanatlar', hat: 'Şapkalar', aura: 'Auralar' }[view];
  $('#ewTitle').textContent = title;
  const isGrid = !['skin', 'official', 'crates', 'bundles'].includes(view);
  $('#ewSortBtn').classList.toggle('hidden', !isGrid); $('#ewSearchBtn').classList.toggle('hidden', !isGrid);
  if (view === 'skin') return renderSkin(body);
  if (view === 'official') return renderCape(body);
  if (view === 'crates' || view === 'bundles') return renderExtra(body);
  if (!R.account) { body.append(el('div', 'ew-empty', 'Gardırop için sol alttan giriş yap.')); return; }
  if (!(R.srv && R.srv.online)) { body.append(el('div', 'ew-empty', 'Gardırop için sunucuya bağlı olmalısın.')); return; }
  const s = srv();
  let list = s.shop.filter(i => (view === 'all' || view === 'owned' || i.type === view) && (view !== 'owned' || s.owned.includes(i.id)) && (!query || i.name.toLowerCase().includes(query)));
  const cmp = {
    rarity: (a, b) => (RANK[a.rarity] - RANK[b.rarity]) || a.name.localeCompare(b.name, 'tr'),
    new: (a, b) => (b.created || 0) - (a.created || 0),
    priceAsc: (a, b) => a.price - b.price, priceDesc: (a, b) => b.price - a.price,
    name: (a, b) => a.name.localeCompare(b.name, 'tr')
  }[sort];
  list = list.sort((a, b) => ((b.featured ? 1 : 0) - (a.featured ? 1 : 0)) || cmp(a, b));
  if (!list.length) { body.append(el('div', 'ew-empty', view === 'owned' ? 'Henüz kozmetiğin yok.' : 'Burada henüz kozmetik yok.' + (s.admin ? '<br><br>Admin Paneli → Kozmetikler → "Yeni kozmetik yükle" ile ilk kozmetiği ekleyebilirsin.' : ''))); return; }
  const grid = el('div', 'ew-grid');
  list.forEach(it => {
    const r = RARITY[it.rarity] || RARITY.common;
    const owned = s.owned.includes(it.id), on = s.equipped[it.type] === it.id;
    const c = el('button', 'ew-card' + (selected && selected.id === it.id ? ' sel' : ''));
    c.style.setProperty('--rar', r.color);
    const th = el('div', 'ew-thumb');
    const img = el('img'); img.alt = ''; th.append(img);
    if (Date.now() - (it.created || 0) < NEW_MS) th.append(txt('span', 'ew-new', 'YENİ'));
    if (!owned) { const p = el('span', 'ew-price'); if (it.onSale) { p.append(txt('s', 'ew-old', fmt(it.basePrice))); } p.append(fmt(it.price)); p.append(el('span', 'rc-coin sm', 'RC')); th.append(p); }
    if (it.featured) th.append(txt('span', 'ew-feat', '★'));
    if (it.onSale) th.append(txt('span', 'ew-sale', '-%' + Math.round((1 - it.price / Math.max(1, it.basePrice)) * 100)));
    if (it.limitedUntil && it.limitedUntil > Date.now()) th.append(txt('span', 'ew-limit', '⏱ ' + left(it.limitedUntil)));
    if (owned) th.append(el('span', 'ew-check' + (on ? ' on' : ''), '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>'));
    th.append(el('i', 'ew-bar'));
    c.append(th, txt('span', 'ew-cname', it.name));
    c.onclick = (e) => {
      selected = it;
      grid.querySelectorAll('.ew-card').forEach(x => x.classList.toggle('sel', x === c));
      renderInfo(); applyPreview();
      if (preview) { facing = (it.type === 'cape' || it.type === 'wings') ? 'back' : 'front'; preview.view(facing); }
      openCtx(it, e.clientX, e.clientY);
    };
    grid.append(c);
    getSkin().then(() => R.cosImg(it)).then(src => R.cosRender(it, src)).then(url => { img.src = url; }).catch(() => {});
  });
  body.append(grid);
}

function left(t) { const m = Math.max(0, Math.round((t - Date.now()) / 60000)); const d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60); return d ? d + 'g ' + h + 's' : h ? h + 's ' + (m % 60) + 'dk' : (m % 60) + 'dk'; }

// ---------- kasalar / paketler ----------
async function renderExtra(body) {
  if (!(R.srv && R.srv.online)) { body.append(el('div', 'ew-empty', 'Sunucuya bağlı olmalısın.')); return; }
  let ex; try { ex = await R.call('store_extra'); } catch (e) { body.append(el('div', 'ew-empty', e.message)); return; }
  const s = srv(); const grid = el('div', 'ex-grid');
  if (view === 'crates') {
    if (!ex.crates.length) { body.append(el('div', 'ew-empty', 'Henüz kasa yok.' + (s.admin ? '<br><br>Admin Paneli → Kasa · Paket · Rozet bölümünden ekleyebilirsin.' : ''))); return; }
    ex.crates.forEach(c => {
      const card = el('div', 'ex-card crate'); card.style.setProperty('--c', c.color || '#b05cff');
      const art = el('div', 'crate-art', '<svg viewBox="0 0 24 24"><path d="M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8"/></svg>');
      const items = el('div', 'ex-items'); c.items.forEach(it => { const x = txt('span', 'chip', it.name); x.style.borderColor = (RARITY[it.rarity] || RARITY.common).color; if (s.owned.includes(it.id)) x.classList.add('own'); items.append(x); });
      const b = el('button', 'ew-btn blue'); b.innerHTML = 'Aç · ' + fmt(c.price) + ' <span class="rc-coin sm">RC</span>'; b.disabled = (s.rc || 0) < c.price;
      b.onclick = () => openCrate(c);
      card.append(art, txt('b', '', c.name), txt('small', 'ew-muted', c.items.length + ' kozmetikten biri çıkar · sende olan çıkarsa %40 iade'), items, b);
      grid.append(card);
    });
  } else {
    if (!ex.bundles.length) { body.append(el('div', 'ew-empty', 'Henüz paket yok.')); return; }
    ex.bundles.forEach(p => {
      const total = p.items.reduce((a, it) => a + ((s.shop.find(x => x.id === it.id) || {}).price || 0), 0);
      const missing = p.items.filter(it => !s.owned.includes(it.id)).length;
      const card = el('div', 'ex-card');
      const items = el('div', 'ex-items'); p.items.forEach(it => { const x = txt('span', 'chip', it.name); x.style.borderColor = (RARITY[it.rarity] || RARITY.common).color; if (s.owned.includes(it.id)) x.classList.add('own'); items.append(x); });
      const price = el('div', 'ex-price'); if (total > p.price) price.append(txt('s', 'ew-old', fmt(total) + ' RC')); price.append(txt('b', '', fmt(p.price) + ' RC'));
      if (total > p.price) price.append(txt('span', 'ew-sale static', '-%' + Math.round((1 - p.price / total) * 100)));
      const b = el('button', 'ew-btn ' + (missing ? 'blue' : '')); b.textContent = missing ? 'Paketi al' : 'Hepsi sende'; b.disabled = !missing || (s.rc || 0) < p.price;
      b.onclick = () => R.modal((box, close) => { box.append(txt('h2', '', p.name), txt('p', '', fmt(p.price) + ' RC karşılığında ' + missing + ' yeni kozmetik alacaksın.')); const a = el('div', 'modal-actions'); const c2 = txt('button', 'ghost', 'Vazgeç'); c2.onclick = close; const ok = txt('button', 'primary', 'Satın al'); ok.onclick = async () => { close(); try { const r = await R.call('bundle_buy', { id: p.id }); R.toast(r.added + ' kozmetik gardırobuna eklendi!'); } catch (e) { R.toast(e.message); } }; a.append(c2, ok); box.append(a); });
      card.append(txt('b', '', p.name), items, price, b);
      grid.append(card);
    });
  }
  body.append(grid);
}
async function openCrate(c) {
  let res;
  try { res = await R.call('crate_open', { id: c.id }); } catch (e) { return R.toast(e.message); }
  R.modal((box, close) => {
    box.classList.add('crate-modal');
    box.append(txt('h2', '', c.name));
    const reel = el('div', 'reel'); const strip = el('div', 'reel-strip');
    const pool = res.pool.filter(Boolean); const seq = [];
    for (let i = 0; i < 40; i++) seq.push(pool[Math.floor(Math.random() * pool.length)]);
    seq[34] = res.item;
    seq.forEach(it => { const x = el('div', 'reel-it'); x.style.setProperty('--rar', (RARITY[it.rarity] || RARITY.common).color); x.append(txt('b', '', it.name), txt('small', '', TYPE_NAME[it.type])); strip.append(x); });
    reel.append(strip, el('i', 'reel-pin'));
    const out = el('div', 'reel-out');
    box.append(reel, out);
    requestAnimationFrame(() => { strip.style.transition = 'transform 5s cubic-bezier(.08,.6,.12,1)'; strip.style.transform = 'translateX(' + (-(34 * 140) + reel.clientWidth / 2 - 65) + 'px)'; });
    setTimeout(() => {
      const r = RARITY[res.item.rarity] || RARITY.common;
      out.innerHTML = ''; const t = txt('h3', '', res.item.name); t.style.color = r.color;
      out.append(t, txt('p', '', res.dup ? 'Bu kozmetik zaten sendeydi; ' + res.refund + ' RC iade edildi.' : r.name + ' ' + TYPE_NAME[res.item.type].toLowerCase() + ' gardırobuna eklendi!'));
      const a = el('div', 'modal-actions'); const again = txt('button', 'ghost', 'Bir daha aç'); again.onclick = () => { close(); openCrate(c); }; const ok = txt('button', 'primary', 'Harika'); ok.onclick = close; a.append(again, ok); out.append(a);
    }, 5200);
  });
}
R.on('cos-focus', (id) => { view = 'all'; renderAll(); setTimeout(() => { const it = itemById(id); if (it) { selected = it; renderInfo(); applyPreview(); } }, 300); });

// ---------- RC gönder ----------
function rcSendDialog(to) {
  const s = srv();
  if (!(R.srv && R.srv.online)) return R.toast('Sunucuya bağlı değilsin.');
  R.modal((box, close) => {
    box.append(txt('h2', '', 'Arkadaşına RC gönder'));
    if (!s.friends.length) { box.append(txt('p', '', 'RC gönderebilmek için önce arkadaş eklemelisin.')); const a = el('div', 'modal-actions'); const c = txt('button', 'primary', 'Tamam'); c.onclick = close; a.append(c); box.append(a); return; }
    const tf = s.transfer || { ok: true, fee: 0, left: Infinity };
    if (!tf.ok) { box.append(txt('p', 'muted', tf.reason)); box.append(txt('p', 'muted', 'Bu kural, ikinci hesaplarla RC kasılmasını önlemek için var.')); const a = el('div', 'modal-actions'); const c = txt('button', 'primary', 'Tamam'); c.onclick = close; a.append(c); box.append(a); return; }
    const who = el('select');
    s.friends.forEach(f => { const o = txt('option', '', f.name); o.value = f.name; who.append(o); });
    if (to) who.value = to;
    const max = Math.min(s.rc || 0, tf.left);
    const amt = el('input'); amt.type = 'number'; amt.min = 1; amt.max = max; amt.value = Math.min(10, max);
    const l1 = txt('label', '', 'Kime'); l1.append(who);
    const l2 = txt('label', '', 'Miktar (bakiyen: ' + fmt(s.rc || 0) + ' RC · bugün kalan gönderim: ' + fmt(tf.left) + ' RC)'); l2.append(amt);
    const note = txt('p', 'muted', '');
    const upd = () => { const n = Math.max(0, Math.trunc(Number(amt.value) || 0)); const fee = Math.ceil(n * (tf.fee || 0) / 100); note.textContent = tf.fee ? 'Karşı tarafa ' + fmt(n - fee) + ' RC ulaşır (%' + tf.fee + ' transfer kesintisi yakılır).' : ''; };
    amt.oninput = upd; upd();
    const a = el('div', 'modal-actions'); const c = txt('button', 'ghost', 'Vazgeç'); c.onclick = close;
    const ok = txt('button', 'primary', 'Gönder');
    ok.onclick = () => {
      const n = Math.trunc(Number(amt.value));
      if (!(n > 0) || n > max) return R.toast('Geçersiz miktar.');
      R.srv.send({ type: 'rc_send', name: who.value, amount: n }); close();
    };
    a.append(c, ok); box.append(l1, l2, note, a);
  });
}
$('#cosSend').onclick = () => rcSendDialog();
$('#ewBal').onclick = () => rcSendDialog();
R.on('rc-send', rcSendDialog);

// ---------- skin ----------
function needMs(body) {
  if (!R.account || R.account.type !== 'ms') {
    body.append(el('div', 'ew-empty', 'Skin ve resmî pelerin için <b>Microsoft hesabıyla</b> giriş yapmalısın. (Çevrimdışı hesaplarda Mojang skin sistemi çalışmaz.)'));
    return true;
  }
  return false;
}
async function renderSkin(body) {
  const ms = R.account && R.account.type === 'ms';
  if (!R.account) { body.append(el('div', 'ew-empty', 'Skin değiştirmek için giriş yapmalısın.')); return; }
  if (!ms && !(R.srv && R.srv.online)) { body.append(el('div', 'ew-empty', 'Skin kaydetmek için RTF sunucusuna bağlı olmalısın.')); return; }
  const card = el('div', 'ew-form sk-form');
  card.append(txt('p', '', ms ? 'Skinin Mojang\'a yüklenir; her sunucuda ve launcher\'da görünür.'
    : 'Skinin RTF\'ye kaydedilir. Launcher\'da her yerde, oyunda ise RTF kozmetik modu olan herkese görünür.'));
  const cur = await getSkin();
  let pending = null, variant = cur && cur.slim ? 'slim' : 'classic';
  const show = () => { const src = pending || (skin && skin.src); if (preview && src) preview.setSkin(src, variant === 'slim'); };
  const seg = el('div', 'ew-seg');
  [['classic', 'Klasik kol'], ['slim', 'İnce kol']].forEach(([k, l]) => {
    const b = txt('button', k === variant ? 'on' : '', l);
    b.onclick = () => { variant = k; seg.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); show(); upd(); };
    seg.append(b);
  });
  // dosyadan / oyuncu adından
  const file = el('input'); file.type = 'file'; file.accept = 'image/png'; file.hidden = true;
  const load = (src) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('Resim okunamadı.')); im.src = src; });
  const take = async (src) => {
    try {
      const im = await load(src);
      if (!(im.width === 64 && (im.height === 64 || im.height === 32))) return R.toast('Skin 64x64 (ya da eski 64x32) PNG olmalı.');
      pending = R.toModernSkin(im).toDataURL('image/png');
      // ince kol tahmini: sağ kolun 4. sütunu boşsa slim
      try { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const a = g.getImageData(54, 20, 2, 12).data; let empty = true; for (let k = 3; k < a.length; k += 4) if (a[k] > 0) empty = false; const auto = im.height === 64 && empty ? 'slim' : 'classic'; if (auto !== variant) seg.querySelectorAll('button')[auto === 'slim' ? 1 : 0].click(); } catch {}
      show(); upd();
    } catch (e) { R.toast(e.message); }
  };
  file.onchange = () => { const f = file.files[0]; file.value = ''; if (!f) return; const fr = new FileReader(); fr.onload = () => take(fr.result); fr.readAsDataURL(f); };
  const pick = txt('button', 'ew-btn blue', 'Skin dosyası seç'); pick.onclick = () => file.click();
  const nameRow = el('form', 'sk-name'); const ni = el('input'); ni.placeholder = 'Bir oyuncunun adı'; ni.maxLength = 16;
  const nb = txt('button', 'ew-btn', 'Skinini getir'); nameRow.append(ni, nb);
  nameRow.onsubmit = async (e) => { e.preventDefault(); nb.disabled = true; try { await take(await api.skinFetchName(ni.value.trim())); } catch (er) { R.toast(er.message); } nb.disabled = false; };
  // son kullanılanlar
  const recentKey = 'rtfRecentSkins';
  const recent = () => { try { return JSON.parse(localStorage.getItem(recentKey) || '[]'); } catch { return []; } };
  const remember = (data, slim) => { try { const l = recent().filter(x => x.data !== data); l.unshift({ data, slim }); localStorage.setItem(recentKey, JSON.stringify(l.slice(0, 8))); } catch {} };
  const rec = el('div', 'sk-recent');
  const drawRecent = () => {
    rec.innerHTML = ''; const l = recent(); if (!l.length) return;
    rec.append(txt('small', '', 'Son kullandıkların'));
    const row = el('div', 'sk-row');
    l.forEach(x => { const b = el('button', 'sk-th'); const c = document.createElement('canvas'); c.width = c.height = 8; load(x.data).then(im => { const g = c.getContext('2d'); g.drawImage(im, 8, 8, 8, 8, 0, 0, 8, 8); g.drawImage(im, 40, 8, 8, 8, 0, 0, 8, 8); }); b.append(c); b.title = 'Bu skini seç'; b.onclick = () => { pending = x.data; if ((x.slim ? 'slim' : 'classic') !== variant) seg.querySelectorAll('button')[x.slim ? 1 : 0].click(); show(); upd(); }; row.append(b); });
    rec.append(row);
  };
  // uygula / vazgeç / sıfırla
  const acts = el('div', 'sk-acts');
  const apply = txt('button', 'ew-btn green', 'Uygula');
  const cancel = txt('button', 'ew-btn', 'Vazgeç');
  const reset = txt('button', 'ew-btn', 'Varsayılana dön');
  const upd = () => { const changed = !!pending || variant !== (skin && skin.slim ? 'slim' : 'classic'); apply.disabled = !changed; cancel.classList.toggle('hidden', !changed); };
  cancel.onclick = () => { pending = null; variant = skin && skin.slim ? 'slim' : 'classic'; seg.querySelectorAll('button').forEach((x, i) => x.classList.toggle('on', (i === 1) === (variant === 'slim'))); show(); upd(); };
  apply.onclick = async () => {
    const data = pending || (skin && skin.src);
    if (!data || !/^data:image\/png/.test(data)) return R.toast('Önce bir skin seç.');
    apply.disabled = true;
    try {
      if (ms) { const p = await api.skinUpload(variant, data); if (p) mcProf = p; }
      else await R.call('skin_set', { data, slim: variant === 'slim' });
      remember(data, variant === 'slim');
      pending = null; await getSkin(true); show(); drawRecent();
      R.toast(ms ? 'Skin Mojang\'a yüklendi.' : 'Skin kaydedildi. Oyunda bir sonraki açılışta görünür.');
      R.emit('skin-changed');
    } catch (e) { R.toast(e.message); }
    upd();
  };
  reset.onclick = async () => {
    if (ms) return R.toast('Microsoft hesabında skin Mojang\'dan yönetilir; yeni bir skin seçip uygulayabilirsin.');
    try { await R.call('skin_clear'); pending = null; await getSkin(true); show(); R.toast('Varsayılan skine dönüldü.'); R.emit('skin-changed'); } catch (e) { R.toast(e.message); }
    upd();
  };
  acts.append(apply, cancel); if (!ms) acts.append(reset);
  card.append(txt('small', 'sk-l', 'Kol tipi'), seg, pick, file, txt('small', 'sk-l', 'ya da'), nameRow, rec, acts);
  body.append(card);
  drawRecent(); upd();
}

// ---------- resmî pelerin ----------
async function renderCape(body) {
  if (needMs(body)) return;
  body.append(el('div', 'ew-empty', 'Yükleniyor…'));
  try {
    const p = mcProf = await api.mcProfile();
    body.innerHTML = '';
    const grid = el('div', 'ew-grid');
    const mk = (label, url, active, fn) => {
      const c = el('button', 'ew-card' + (active ? ' sel' : ''));
      c.style.setProperty('--rar', '#ffaa2b');
      const th = el('div', 'ew-thumb');
      if (url) { const ci = el('div', 'cape-img'); ci.style.backgroundImage = 'url("' + url + '")'; th.append(ci); }
      else th.append(txt('span', 'ew-muted', 'Yok'));
      if (active) th.append(el('span', 'ew-check on', '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>'));
      c.append(th, txt('span', 'ew-cname', label));
      c.onclick = fn; grid.append(c);
    };
    mk('Pelerin gizli', null, !(p.capes || []).some(c => c.state === 'ACTIVE'), async () => { try { mcProf = await api.capeSet(null); R.toast('Pelerin gizlendi.'); renderBody(); } catch (e) { R.toast(e.message); } });
    (p.capes || []).forEach(c => mk(c.alias || 'Pelerin', c.url.replace(/^http:/, 'https:'), c.state === 'ACTIVE', async () => { try { mcProf = await api.capeSet(c.id); R.toast('Pelerin takıldı.'); renderBody(); } catch (e) { R.toast(e.message); } }));
    body.append(grid);
    if (!(p.capes || []).length) body.append(el('div', 'ew-empty', 'Hesabında resmî pelerin yok.'));
  } catch (e) { body.innerHTML = ''; body.append(el('div', 'ew-empty', e.message)); }
}

// ---------- olaylar ----------
function renderAll() { facing = 'front'; selected = null; renderNav(); renderBody(); renderInfo(); requestAnimationFrame(ensurePreview); }
R.on('page', (p) => { if (p === 'cosmetics') renderAll(); else { dropPreview(); closeCtx(); } });
R.on('cos-tab', () => { view = 'all'; if (R.page === 'cosmetics') renderAll(); });
let lastShop = '', lastMine = '';
R.on('srv-state', (s) => {
  renderWallet();
  const shopSig = JSON.stringify(s.shop.map(i => i.id + i.v + i.price + i.rarity + i.name + i.color));
  const mineSig = JSON.stringify([s.owned, s.equipped, s.rc]);
  if (R.page === 'cosmetics' && (shopSig !== lastShop || mineSig !== lastMine)) {
    if (selected) selected = itemById(selected.id) || null;
    renderBody(); renderInfo(); applyPreview();
  }
  lastShop = shopSig; lastMine = mineSig;
});
R.on('account', () => { mcProf = null; skin = null; skinP = null; renderWallet(); if (preview) getSkin().then(sk => preview && preview.setSkin(sk.src, sk.slim)); });
window.addEventListener('resize', () => { if (R.page === 'cosmetics' && preview) { dropPreview(); ensurePreview(); } });
})();
