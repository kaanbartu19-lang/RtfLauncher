// Ödüller (seviye, görevler, başarımlar, liderlik, promosyon, davet, etkinlik), oyuncu profilleri,
// takas, gruplar, aktivite akışı, şikâyet/engelleme
(() => {
const R = window.RTF;
const $ = (s) => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const txt = (tag, cls, t) => { const e = el(tag, cls); e.textContent = t == null ? '' : t; return e; };
const fmt = (n) => new Intl.NumberFormat('tr-TR').format(n || 0);
const hours = (m) => m >= 60 ? Math.floor(m / 60) + ' sa' + (m % 60 ? ' ' + (m % 60) + ' dk' : '') : (m || 0) + ' dk';
const S = () => (R.srv && R.srv.state) || {};
const online = () => R.srv && R.srv.online;
const RAR = { common: ['Sıradan', '#9aa3ad'], rare: ['Nadir', '#3e9bff'], epic: ['Destansı', '#b05cff'], legendary: ['Efsanevi', '#ffaa2b'] };
const TYPE_TR = { cape: 'Pelerin', wings: 'Kanat', hat: 'Şapka', aura: 'Aura' };
const btn = (label, cls, fn) => { const b = txt('button', 'mr-btn ' + (cls || ''), label); b.onclick = fn; return b; };
const card = (title, extra) => { const c = el('section', 'soc-card rw-card'); if (title) { const h = el('h2'); h.append(title); if (extra) { const g = el('div', 'grow'); h.append(g, extra); } c.append(h); } return c; };
async function safe(fn, okMsg) { try { const r = await fn(); if (okMsg) R.toast(typeof okMsg === 'function' ? okMsg(r) : okMsg); return r; } catch (e) { R.toast(e.message); return null; } }

// =============== ÖDÜLLER ===============
let ov = null, lbKind = 'play';
const claimable = (o) => [...o.quests, ...o.weekly, ...(o.achievements || [])].some(q => q.progress >= q.goal && !q.claimed);
const DIFF_C = { 1: 'd1', 2: 'd2', 3: 'd3' };
const qUnit = (q) => q.unit === 'min' || /oyna/.test(q.name) && q.goal >= 30 ? 'min' : '';
const qVal = (q, v) => qUnit(q) === 'min' ? hours(v) : fmt(v);
let boostTimer = null;
async function loadRewards() {
  const body = $('#rwBody');
  $('#rwConn').className = 'conn ' + (online() ? 'on' : ''); $('#rwConn').textContent = online() ? 'Çevrimiçi' : 'Sunucuya bağlı değil';
  if (!online()) { body.innerHTML = ''; body.append(el('div', 'soc-empty', 'Ödüller için giriş yapmalı ve sunucuya bağlı olmalısın.')); return; }
  ov = await safe(() => R.call('overview'));
  if (!ov) return;
  $('#rewardBadge').classList.toggle('hidden', !claimable(ov));
  body.innerHTML = '';
  const grid = el('div', 'rw-grid'); body.append(grid);
  const colA = el('div', 'rw-col'), colB = el('div', 'rw-col'), colC = el('div', 'rw-col');
  grid.append(colA, colB, colC);

  // seviye kartı
  const lv = card(null); lv.classList.add('rw-level');
  const ring = el('div', 'lv-ring'); ring.style.setProperty('--p', Math.round(ov.into / ov.need * 100));
  ring.append(txt('b', '', ov.level), txt('small', '', 'seviye'));
  const info = el('div', 'lv-info');
  info.append(txt('h3', '', R.account.name), txt('span', '', fmt(ov.into) + ' / ' + fmt(ov.need) + ' XP' + (ov.nextReward ? ' · ' + ov.nextReward.level + '. seviyede: ' + ov.nextReward.text : '')));
  if (ov.boostUntil) { const bz = txt('span', 'boost', ''); const tick = () => { const left = Math.max(0, ov.boostUntil - Date.now()); bz.textContent = '⚡ 2× XP · ' + Math.floor(left / 3600000) + ' sa ' + Math.floor(left % 3600000 / 60000) + ' dk kaldı'; if (!left) bz.remove(); }; tick(); clearInterval(boostTimer); boostTimer = setInterval(tick, 30000); info.append(bz); }
  const st = el('div', 'lv-stats');
  [['RC', fmt(ov.rc)], ['Oynama', hours(ov.playMinutes)], ['Seri', (ov.streak ? '🔥 ' : '') + ov.streak + ' gün']].forEach(([k, v]) => { const d = el('div'); d.append(txt('b', '', v), txt('small', '', k)); st.append(d); });
  info.append(st); lv.append(ring, info); colA.append(lv);

  // görevler
  const qc = card('Görevler'); colB.append(qc);
  const intro = el('div', 'rw-note');
  intro.append(txt('b', '', 'RC yalnızca görevlerden kazanılır.'), txt('span', '', ' Görevler her gün ve hafta yenilenir; kolay değildir. Günün tüm görevlerini bitirirsen +' + ov.dailyBonus + ' RC bonus ve seri kazanırsın.'));
  qc.append(intro);
  const qRow = (q, opts) => {
    const r = el('div', 'quest' + (q.claimed ? ' done' : '') + (q.progress >= q.goal && !q.claimed ? ' ready' : ''));
    const t = el('div', 'q-text');
    const top = el('div', 'q-top'); top.append(txt('b', '', q.name), txt('span', 'q-diff ' + DIFF_C[q.level], q.diff));
    t.append(top, txt('small', '', '+' + q.rc + ' RC' + (q.xp ? ' · +' + fmt(q.xp) + ' XP' : '')));
    const bar = el('div', 'q-bar'); const fill = el('i'); fill.style.width = Math.round(q.progress / q.goal * 100) + '%'; bar.append(fill);
    t.append(bar);
    const right = el('div', 'q-right');
    if (q.claimed) right.append(txt('span', 'q-ok', '✓ Alındı'));
    else if (q.progress >= q.goal) right.append(btn('Ödülü al', '', async () => { const x = await safe(() => R.call('quest_claim', { id: q.id }), '+' + q.rc + ' RC'); if (x) { ov = x; loadRewards(); } }));
    else {
      right.append(txt('span', 'q-prog', qVal(q, q.progress) + ' / ' + qVal(q, q.goal)));
      if (opts && opts.reroll && ov.rerolls > 0) { const rr = txt('button', 'q-reroll', '↻'); rr.title = 'Görevi değiştir (' + ov.rerolls + ' hak)'; rr.onclick = async () => { const x = await safe(() => R.call('quest_reroll', { id: q.id }), 'Görev değiştirildi.'); if (x) loadRewards(); }; right.append(rr); }
    }
    r.append(t, right); return r;
  };
  const daily = el('div', 'rw-sub'); daily.append('Bugün'); const sp = el('span', 'grow'); daily.append(sp, txt('span', 'rw-sub-r', ov.rerolls + ' yenileme hakkı'));
  qc.append(daily); ov.quests.forEach(q => qc.append(qRow(q, { reroll: true })));
  const bonus = el('div', 'quest bonus' + (ov.bonusDone ? ' done' : ''));
  const bt = el('div', 'q-text'); bt.append(txt('b', '', '🔥 Günün tüm görevleri'), txt('small', '', ov.bonusDone ? 'Bugünkü bonus alındı · seri ' + ov.streak + ' gün' : '+' + ov.dailyBonus + ' RC · her 5 günlük seri bonusu +1 artırır (en fazla +3), her 7 günde +1 görev yenileme'));
  bonus.append(bt, txt('span', ov.bonusDone ? 'q-ok' : 'q-prog', ov.bonusDone ? '✓' : ov.quests.filter(q => q.claimed).length + ' / ' + ov.quests.length)); qc.append(bonus);
  const wk = el('div', 'rw-sub'); wk.append('Bu hafta'); qc.append(wk); ov.weekly.forEach(q => qc.append(qRow(q)));

  // başarımlar
  const ac = card('Başarımlar'); colC.append(ac);
  ac.append(txt('small', 'muted', 'Bir kez kazanılır. Uzun vadeli hedefler.'));
  (ov.achievements || []).forEach(q => ac.append(qRow(q)));

  // etkinlikler
  const ev = card('Etkinlikler'); colA.append(ev);
  const events = await safe(() => R.call('events')) || [];
  if (!events.length) ev.append(txt('div', 'soc-empty', 'Yaklaşan etkinlik yok.'));
  events.forEach(e => {
    const r = el('div', 'event'); const d = new Date(e.time);
    const cal = el('div', 'ev-cal'); cal.append(txt('b', '', d.getDate()), txt('small', '', d.toLocaleDateString('tr-TR', { month: 'short' })));
    const t = el('div'); t.append(txt('b', '', e.title), txt('small', '', d.toLocaleString('tr-TR', { weekday: 'long', hour: '2-digit', minute: '2-digit' }) + (e.reward ? ' · ' + e.reward + ' RC ödül' : '')));
    if (e.desc) t.append(txt('p', '', e.desc));
    r.append(cal, t); ev.append(r);
  });

  // liderlik
  const tabs = el('div', 'mini-tabs');
  [['play', 'Oynama'], ['level', 'Seviye'], ['rc', 'RC']].forEach(([k, l]) => { const b = txt('button', lbKind === k ? 'on' : '', l); b.onclick = () => { lbKind = k; loadRewards(); }; tabs.append(b); });
  const lb = card('Liderlik tablosu', tabs); colC.append(lb);
  const rows = await safe(() => R.call('leaderboard', { kind: lbKind })) || [];
  rows.slice(0, 10).forEach(x => {
    const r = el('div', 'lb-row' + (x.name === (R.account || {}).name ? ' me' : ''));
    r.append(txt('span', 'lb-rank r' + x.rank, x.rank), R.head(x.name, x.online, x.style), R.styledName(x.name, x.style));
    r.append(txt('span', 'lb-val', lbKind === 'play' ? hours(x.value) : lbKind === 'level' ? 'Sv. ' + x.value : fmt(x.value) + ' RC'));
    lb.append(r);
  });

  // promosyon + davet
  const pc = card('Kod kullan'); colC.append(pc);
  const f = el('form', 'inline-form'); const inp = el('input'); inp.placeholder = 'Promosyon kodu'; inp.maxLength = 32;
  f.append(inp, btn('Kullan', '', () => {})); f.onsubmit = async (e) => { e.preventDefault(); if (!inp.value.trim()) return; const r = await safe(() => R.call('promo_redeem', { code: inp.value }), (x) => '🎁 Kazandın: ' + x.got); if (r) { inp.value = ''; loadRewards(); } };
  pc.append(f);
  pc.append(txt('div', 'rw-sub', 'Davet kodun'));
  const code = el('div', 'invite'); code.append(txt('b', '', ov.inviteCode), btn('Kopyala', 'ghost', () => { navigator.clipboard.writeText(ov.inviteCode); R.toast('Davet kodun kopyalandı.'); }));
  pc.append(code, txt('small', 'muted', 'Arkadaşın ilk 7 gün içinde kodunu yazarsa sen +250 XP, o +150 XP kazanır.'));
  if (ov.canInvite) {
    const f2 = el('form', 'inline-form'); const i2 = el('input'); i2.placeholder = 'Seni davet edenin kodu'; i2.maxLength = 16;
    f2.append(i2, btn('Gönder', '', () => {})); f2.onsubmit = async (e) => { e.preventDefault(); const r = await safe(() => R.call('invite_redeem', { code: i2.value.trim() }), 'Davet kodu kullanıldı!'); if (r) loadRewards(); };
    pc.append(f2);
  }

  // isim rengi
  const bc = card('İsim rengi'); colA.append(bc);
  const colors = await safe(() => R.call('colors')) || { owned: [], prices: {} };
  const cl = el('div', 'color-row');
  const none = el('button', 'clr none' + (!colors.current ? ' on' : '')); none.title = 'Varsayılan'; none.onclick = async () => { await safe(() => R.call('color_set', { color: null })); loadRewards(); }; cl.append(none);
  Object.entries(colors.prices).forEach(([c, p]) => {
    const lock = (colors.locked || {})[c]; const own = colors.owned.includes(c);
    const b = el('button', 'clr' + (colors.current === c ? ' on' : '')); b.style.background = c; b.title = own ? 'Kullan' : lock ? lock + ' ödülü' : p + ' RC';
    if (!own) b.append(txt('small', '', lock ? '🔒' : p));
    b.onclick = async () => { if (!own && lock) return R.toast('Bu renk ' + lock + ' ödülü.'); if (!own && !confirm('Bu isim rengi ' + p + ' RC. Alınsın mı?')) return; await safe(() => R.call('color_set', { color: c })); loadRewards(); };
    cl.append(b);
  });
  bc.append(txt('small', 'muted', 'Sohbette ve listelerde adın bu renkte görünür. Kilitli renkler seviye ödülüdür.'), cl);
}
R.on('page', (p) => { if (p === 'rewards') loadRewards(); });
R.on('srv-state', () => { if (R.page === 'rewards' && !ov) loadRewards(); });
let checkedOnce = false;
R.on('srv-state', async () => {
  if (checkedOnce || !online()) return; checkedOnce = true;
  try { const o = await R.call('overview'); $('#rewardBadge').classList.toggle('hidden', !claimable(o)); } catch {}
});

// =============== OYUNCU PROFİLİ ===============
R.showProfile = async (name) => {
  if (!online()) return R.toast('Profil için sunucuya bağlı olmalısın.');
  const p = await safe(() => R.call('profile_get', { name }));
  if (!p) return;
  const me = (R.account || {}).name;
  R.modal((box, close) => {
    box.classList.add('profile-modal');
    const top = el('div', 'pm-top');
    const stage = el('div', 'pm-stage');
    top.append(stage);
    const info = el('div', 'pm-info');
    info.append(R.styledName(p.name, p.style, 'h2'));
    const sub = []; sub.push(p.online ? '🟢 Çevrimiçi' : 'Son görülme: ' + (p.lastSeen ? R.ago(p.lastSeen) : 'bilinmiyor'));
    if (p.group) sub.push('👥 ' + p.group.name);
    if (p.role) sub.push('⭐ ' + p.role);
    info.append(txt('div', 'muted', sub.join(' · ')));
    const st = el('div', 'lv-stats');
    [['Seviye', p.level], ['Oynama', hours(p.playMinutes)], ['Kozmetik', p.owned], ['Arkadaş', p.friends]].forEach(([k, v]) => { const d = el('div'); d.append(txt('b', '', v), txt('small', '', k)); st.append(d); });
    info.append(st);
    const eq = el('div', 'pm-eq');
    Object.entries(p.equipped).forEach(([t, it]) => { const c = el('div', 'pm-eq-i'); c.append(txt('small', '', TYPE_TR[t]), txt('b', '', it ? it.name : '—')); if (it) c.querySelector('b').style.color = RAR[it.rarity][1]; eq.append(c); });
    info.append(eq);
    info.append(txt('small', 'muted', 'Katılım: ' + (p.created ? new Date(p.created).toLocaleDateString('tr-TR') : '—')));
    top.append(info); box.append(top);
    const acts = el('div', 'modal-actions');
    if (name.toLowerCase() !== (me || '').toLowerCase()) {
      const fr = (S().friends || []).find(f => f.name.toLowerCase() === name.toLowerCase());
      const left = el('div', 'pm-acts');
      if (fr) { left.append(btn('Mesaj', '', () => { close(); R.showPage('chat'); R.emit('open-dm', p.name); }), btn('Takas', 'ghost', () => { close(); tradeDialog(p.name); })); }
      else left.append(btn('Arkadaş ekle', '', () => { R.srv.send({ type: 'friend_add', name: p.name }); R.toast('İstek gönderildi.'); }));
      const blocked = (S().blocked || []).includes(name.toLowerCase());
      left.append(btn(blocked ? 'Engeli kaldır' : 'Engelle', 'ghost', async () => { await safe(() => R.call('block', { name: p.name, on: !blocked }), blocked ? 'Engel kaldırıldı.' : 'Engellendi.'); close(); }));
      left.append(btn('Şikâyet et', 'ghost red', () => { close(); R.reportUser(p.name); }));
      acts.append(left);
    } else acts.append(el('span'));
    acts.append(btn('Kapat', 'ghost', close));
    box.append(acts);
    // 3D karakter + takılı pelerin/kanat
    try {
      const pv = new R.Preview(stage, { width: 200, height: 270 });
      const own = (R.account || {}).name && R.account.name.toLowerCase() === p.name.toLowerCase();
      // kendi profilinde gerçek skin (Mojang'dan), başkasında mc-heads; olmazsa Minecraft'ın Steve'i
      (own ? R.api.skinData().then(d => d && d.src ? pv.setSkin(d.src, d.slim) : Promise.reject())
        : p.style && p.style.skin && R.rtfSkin ? R.rtfSkin(p.name, p.style.skin).then(src => pv.setSkin(src, !!p.style.slim)).then(() => { if (!pv.baseSkin) throw 0; })
        : pv.setSkin('https://mc-heads.net/skin/' + encodeURIComponent(p.name)).then(() => { if (!pv.baseSkin) throw 0; }))
        .catch(() => pv.setSkin('https://mc-heads.net/skin/MHF_Steve').then(() => { if (!pv.baseSkin) throw 0; }))
        .catch(() => pv.setSkin('assets/default-skin.png'));
      const back = p.equipped.cape || p.equipped.wings;
      if (back && R.cosImg) R.cosImg(back).then(img => img && pv.setBack(img, back.type)).catch(() => {});
      if (p.equipped.aura) pv.setAura({ color: p.equipped.aura.color });
      pv.face('back'); setTimeout(() => pv.view && pv.view('front'), 600);
      const obs = new MutationObserver(() => { if ($('#modal').classList.contains('hidden') || !document.body.contains(stage)) { obs.disconnect(); try { pv.dispose(); } catch {} } });
      obs.observe($('#modal'), { attributes: true, childList: true, subtree: true });
    } catch { const im = el('img'); im.src = 'https://mc-heads.net/body/' + encodeURIComponent(p.name) + '/180'; im.alt = ''; stage.append(im); }
  });
};

// =============== ŞİKÂYET ===============
R.reportUser = (name, ctx) => {
  R.modal((box, close) => {
    box.append(txt('h2', '', name + ' kişisini şikâyet et'));
    const sel = el('select', 'sel'); ['Küfür / hakaret', 'Spam / reklam', 'Hile', 'Dolandırıcılık', 'Uygunsuz isim veya kozmetik', 'Diğer'].forEach(o => sel.append(new Option(o, o)));
    const ta = el('textarea', 'ta'); ta.placeholder = 'Ne oldu? (isteğe bağlı)'; ta.maxLength = 250;
    box.append(sel, ta);
    const a = el('div', 'modal-actions');
    a.append(btn('Vazgeç', 'ghost', close), btn('Gönder', 'red', async () => { const r = await safe(() => R.call('report', { name, reason: sel.value + (ta.value ? ': ' + ta.value : ''), ...(ctx || {}) }), 'Şikâyetin yetkililere iletildi.'); if (r) close(); }));
    box.append(a);
  });
};

// =============== TAKAS ===============
async function tradeDialog(to) {
  const prof = await safe(() => R.call('profile_get', { name: to })); if (!prof) return;
  const s = S(); const mine = (s.shop || []).filter(x => (s.owned || []).includes(x.id));
  const give = new Set(), want = new Set();
  // karşı tarafın sahip olduğu kozmetikleri bilmiyoruz; sadece takılı olanları isteyebilirsin
  const theirs = Object.values(prof.equipped).filter(Boolean);
  R.modal((box, close) => {
    box.classList.add('wide');
    box.append(txt('h2', '', to + ' ile takas'));
    const cols = el('div', 'trade-cols');
    const col = (title, items, set) => {
      const c = el('div', 'trade-col'); c.append(txt('h3', '', title));
      if (!items.length) c.append(txt('small', 'muted', 'Kozmetik yok'));
      items.forEach(it => { const b = el('button', 'trade-it'); b.append(txt('b', '', it.name), txt('small', '', TYPE_TR[it.type] + ' · ' + RAR[it.rarity][0])); b.querySelector('b').style.color = RAR[it.rarity][1]; b.onclick = () => { set.has(it.id) ? set.delete(it.id) : set.add(it.id); b.classList.toggle('on', set.has(it.id)); }; c.append(b); });
      return c;
    };
    cols.append(col('Senin verdiklerin', mine, give), col(to + '\'dan istediklerin (takılı olanlar)', theirs, want));
    box.append(cols);
    const rc = el('input'); rc.type = 'number'; rc.min = 0; rc.placeholder = 'Ek olarak vereceğin RC (isteğe bağlı)';
    box.append(rc);
    const a = el('div', 'modal-actions');
    a.append(btn('Vazgeç', 'ghost', close), btn('Teklif gönder', '', async () => {
      const r = await safe(() => R.call('trade_offer', { to, give: [...give], want: [...want], rc: Number(rc.value) || 0 }), 'Teklif gönderildi.'); if (r) close();
    }));
    box.append(a);
  });
}
R.tradeDialog = tradeDialog;
R.openTrades = async () => { R.showPage('friends'); R.emit('friends-tab', 'trades'); };

// =============== ARKADAŞLAR SAYFASI SEKMELERİ ===============
const fp = $('#page-friends');
const tabs = el('div', 'mr-tabs fr-tabs');
[['friends', 'Arkadaşlar'], ['groups', 'Grup'], ['activity', 'Aktivite'], ['trades', 'Takaslar']].forEach(([k, l], i) => { const b = txt('button', i === 0 ? 'on' : '', l); b.dataset.ftab = k; b.onclick = () => setTab(k); tabs.append(b); });
fp.querySelector('.soc-head').after(tabs);
const extra = el('div', 'fr-extra hidden'); fp.append(extra);
let ftab = 'friends';
function setTab(k) {
  ftab = k;
  tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.ftab === k));
  fp.querySelector('#addFriendForm').classList.toggle('hidden', k !== 'friends');
  fp.querySelector('.soc-grid').classList.toggle('hidden', k !== 'friends');
  extra.classList.toggle('hidden', k === 'friends');
  if (k === 'groups') renderGroups(); if (k === 'activity') renderActivity(); if (k === 'trades') renderTrades();
}
R.on('friends-tab', setTab);
R.on('page', (p) => { if (p === 'friends' && ftab !== 'friends') setTab(ftab); });

async function renderGroups() {
  extra.innerHTML = '';
  if (!online()) return extra.append(el('div', 'soc-empty', 'Sunucuya bağlı değilsin.'));
  const d = await safe(() => R.call('group_get')); if (!d) return;
  R.groupInfo = d.group;
  if (d.group) {
    const g = d.group; const c = card(null); const h = el('div', 'grp-head');
    const tag = txt('span', 'grp-tag', g.tag); tag.style.background = g.color;
    h.append(tag, txt('h2', '', g.name), el('div', 'grow'), btn('Grup sohbeti', '', () => { R.showPage('chat'); R.emit('open-channel', 'grp:' + g.id); }), btn('Ayrıl', 'ghost red', async () => { if (confirm('Gruptan ayrılmak istediğine emin misin?')) { await safe(() => R.call('group_leave')); renderGroups(); } }));
    c.append(h);
    const isOwner = g.owner.toLowerCase() === (R.account.name || '').toLowerCase();
    g.members.forEach(m => {
      const r = el('div', 'person'); r.append(R.head(m.name, m.online)); const t = el('div', 'person-text'); t.append(R.styledName(m.name, {}), txt('span', '', m.owner ? 'Kurucu' : (m.online ? 'Çevrimiçi' : 'Çevrimdışı'))); r.append(t);
      if (isOwner && !m.owner) r.append(btn('Çıkar', 'ghost', async () => { await safe(() => R.call('group_kick', { name: m.name })); renderGroups(); }));
      c.append(r);
    });
    if (isOwner) {
      const f = el('form', 'inline-form'); const i = el('input'); i.placeholder = 'Kullanıcı adı ile davet et'; i.maxLength = 16;
      f.append(i, btn('Davet et', '', () => {})); f.onsubmit = async (e) => { e.preventDefault(); const r = await safe(() => R.call('group_invite', { name: i.value.trim() }), 'Davet gönderildi.'); if (r) i.value = ''; };
      c.append(f);
    }
    extra.append(c);
  } else {
    const c = card('Grup kur'); const f = el('form', 'grp-form');
    const n = el('input'); n.placeholder = 'Grup adı'; n.maxLength = 24; const t = el('input'); t.placeholder = 'Etiket (2-5 harf)'; t.maxLength = 5;
    const col = el('input'); col.type = 'color'; col.value = '#3e9bff';
    f.append(n, t, col, btn('Kur', '', () => {}));
    f.onsubmit = async (e) => { e.preventDefault(); const r = await safe(() => R.call('group_create', { name: n.value, tag: t.value, color: col.value }), 'Grup kuruldu!'); if (r) renderGroups(); };
    c.append(txt('p', 'muted', 'Grup kurunca isminin yanında etiketin görünür ve grubuna özel bir sohbet kanalı açılır.'), f);
    extra.append(c);
    if (d.invites.length) {
      const ic = card('Grup davetleri');
      d.invites.forEach(g => { const r = el('div', 'person'); const tg = txt('span', 'grp-tag', g.tag); tg.style.background = g.color; r.append(tg, txt('b', 'grow', g.name), btn('Katıl', '', async () => { await safe(() => R.call('group_join', { id: g.id }), 'Gruba katıldın!'); renderGroups(); })); ic.append(r); });
      extra.append(ic);
    }
  }
}
async function renderActivity() {
  extra.innerHTML = '';
  if (!online()) return extra.append(el('div', 'soc-empty', 'Sunucuya bağlı değilsin.'));
  const list = await safe(() => R.call('activity')) || [];
  const c = card('Arkadaş aktivitesi');
  if (!list.length) c.append(el('div', 'soc-empty', 'Henüz bir hareket yok.'));
  list.forEach(a => { const r = el('div', 'act-row'); r.append(R.head(a.name), el('div', 'grow')); const t = r.children[1]; t.append(R.styledName(a.name, {}), document.createTextNode(' ' + a.text)); r.append(txt('small', 'muted', R.ago(a.time))); c.append(r); });
  extra.append(c);
}
async function renderTrades() {
  extra.innerHTML = '';
  if (!online()) return extra.append(el('div', 'soc-empty', 'Sunucuya bağlı değilsin.'));
  const list = await safe(() => R.call('trade_list')) || [];
  const c = card('Açık takas teklifleri');
  if (!list.length) c.append(el('div', 'soc-empty', 'Açık teklif yok. Bir arkadaşının profilinden "Takas" ile teklif gönderebilirsin.'));
  const me = (R.account.name || '').toLowerCase();
  list.forEach(t => {
    const r = el('div', 'trade-row');
    const incoming = t.to.toLowerCase() === me;
    const d = el('div', 'grow');
    d.append(txt('b', '', incoming ? t.from + ' sana teklif gönderdi' : t.to + ' kişisine gönderdiğin teklif'));
    const gives = t.giveItems.filter(Boolean).map(x => x.name).join(', ') || '—', wants = t.wantItems.filter(Boolean).map(x => x.name).join(', ') || '—';
    d.append(txt('small', 'muted', (incoming ? 'Sana verecek: ' : 'Vereceğin: ') + gives + (t.rc ? ' + ' + t.rc + ' RC' : '') + ' · ' + (incoming ? 'Senden istediği: ' : 'İstediğin: ') + wants));
    r.append(d);
    if (incoming) r.append(btn('Kabul et', '', async () => { await safe(() => R.call('trade_respond', { id: t.id, accept: true }), 'Takas tamamlandı!'); renderTrades(); }), btn('Reddet', 'ghost', async () => { await safe(() => R.call('trade_respond', { id: t.id, accept: false })); renderTrades(); }));
    else r.append(btn('İptal et', 'ghost', async () => { await safe(() => R.call('trade_respond', { id: t.id, cancel: true })); renderTrades(); }));
    c.append(r);
  });
  extra.append(c);
}
// grup bilgisini sohbet kanalı için önceden yükle
R.on('srv-state', async (s) => { if (s.group && (!R.groupInfo || R.groupInfo.id !== s.group)) { try { const d = await R.call('group_get'); R.groupInfo = d.group; R.emit('channels-changed'); } catch {} } if (!s.group) R.groupInfo = null; });
})();
