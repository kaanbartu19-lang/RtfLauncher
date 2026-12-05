// Launcher araçları (arayüz): profil araçları, oyun kaydı, çökme yardımcısı, içe aktarma, paylaşım kodu,
// ekran görüntüleri, ek ayarlar (görünüm, güvenlik, bakım), PIN kilidi, arkadaşın sunucusuna katılma
(() => {
const R = window.RTF;
const { $, el, txt, api } = R;
const btn = (label, cls, fn) => { const b = el('button', 'mr-btn ' + (cls || ''), label); b.onclick = fn; return b; };
const card = (title, sub) => { const c = el('section', 'set-card'); if (title) c.append(txt('h2', '', title)); if (sub) c.append(txt('p', 'muted small', sub)); return c; };
const kb = (n) => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB';
async function safe(fn, ok) { try { const r = await fn(); if (ok) R.toast(typeof ok === 'function' ? ok(r) : ok); return r; } catch (e) { R.toast(e.message); return null; } }
const tool = (n, ...a) => api.tool(n, ...a);

// =============== PROFİL ARAÇLARI ===============
R.profileTools = async (body, p) => {
  const grid = el('div', 'tools-grid'); body.append(grid);
  // güncellemeler
  const up = card('Güncellemeler', 'Yüklü mod, kaynak paketi ve shader\'ların yeni sürümlerini denetle.');
  const upList = el('div', 'up-list');
  const chk = btn('Güncellemeleri denetle', '', async () => {
    chk.disabled = true; chk.textContent = 'Denetleniyor…'; upList.innerHTML = '';
    const list = await safe(() => tool('updates', p.id)) || [];
    chk.disabled = false; chk.textContent = 'Tekrar denetle';
    if (!list.length) { upList.append(txt('p', 'muted', 'Her şey güncel.')); return; }
    const all = btn('Hepsini güncelle (' + list.length + ')', '', async () => { all.disabled = true; for (const u of list) { all.textContent = u.title + '…'; await safe(() => tool('update', p.id, u.project, u.type)); } R.toast('Güncellemeler tamamlandı.'); R.emit('mods-changed'); chk.click(); });
    upList.append(all);
    list.forEach(u => { const r = el('div', 'top-row'); if (u.icon) { const i = el('img', 'up-ic'); i.src = u.icon; r.append(i); } r.append(txt('b', '', u.title), txt('span', 'muted', u.from + ' → ' + u.to), el('div', 'grow'), btn('Güncelle', 'ghost sm', async (e) => { e.target.disabled = true; await safe(() => tool('update', p.id, u.project, u.type), u.title + ' güncellendi.'); r.remove(); R.emit('mods-changed'); })); upList.append(r); });
  });
  up.append(chk, upList);
  if (p.pack) {
    const pk = btn('Mod paketi güncellemesini denetle', 'ghost', async () => {
      const list = await safe(() => api.packCheck()) || []; const me = list.find(x => x.profile === p.id);
      if (!me) return R.toast('Mod paketi güncel (' + p.pack.version + ').');
      R.modal((box, close) => { box.append(txt('h2', '', p.name + ' güncellensin mi?'), txt('p', '', me.from + ' → ' + me.to + '. Dünyaların, ayarların ve elle eklediğin modlar korunur.'));
        const a = el('div', 'modal-actions'); a.append(btn('Vazgeç', 'ghost', close), btn('Güncelle', '', async () => { close(); const st = await safe(() => api.packUpdate(p.id), 'Mod paketi güncellendi.'); if (st) R.setStore(st); })); box.append(a); });
    });
    up.append(pk);
  }
  // paylaş / kopyala / dışa aktar
  const sh = card('Paylaş ve çoğalt', 'Profilini arkadaşına bir kodla gönder, kopyasını oluştur ya da .mrpack olarak dışa aktar.');
  const code = el('div', 'invite hidden');
  sh.append(code, el('div', 'inline'));
  sh.lastChild.append(
    btn('Paylaşım kodu oluştur', '', async () => {
      const data = await safe(() => tool('shareData', p.id)); if (!data) return;
      const r = await safe(() => R.call('share_put', { data })); if (!r) return;
      code.innerHTML = ''; code.append(txt('b', 'mono', r.code), btn('Kopyala', 'ghost', () => { navigator.clipboard.writeText(r.code); R.toast('Kod kopyalandı.'); })); code.classList.remove('hidden');
    }),
    btn('Kopyasını oluştur', 'ghost', () => R.modal((box, close) => {
      box.append(txt('h2', '', 'Profili kopyala'));
      const n = el('input'); n.value = p.name + ' (kopya)'; n.maxLength = 40;
      const w = el('input'); w.type = 'checkbox'; const wl = el('label', 'ck'); wl.append(w, txt('span', '', 'Dünyaları da kopyala'));
      box.append(n, wl); const a = el('div', 'modal-actions'); a.append(btn('Vazgeç', 'ghost', close), btn('Kopyala', '', async () => { const st = await safe(() => tool('copy', p.id, n.value, w.checked), 'Profil kopyalandı.'); if (st) { R.setStore(st); close(); } })); box.append(a);
    })),
    btn('.mrpack olarak dışa aktar', 'ghost', () => safe(() => tool('export', p.id), (f) => f ? 'Dışa aktarıldı.' : null))
  );
  // kayıt ve çökme
  const lg = card('Oyun kaydı ve sorun giderme');
  lg.append(el('div', 'inline'));
  lg.lastChild.append(btn('Canlı oyun kaydı', '', () => logViewer(p)), btn('Son çökmeyi analiz et', 'ghost', async () => { const a = await safe(() => tool('crash', p.id)); if (a) crashDialog(p, a); }), btn('Dosyaları onar', 'ghost', () => R.modal((box, close) => {
    box.append(txt('h2', '', 'Dosyaları onar'), txt('p', '', 'Minecraft ve Fabric dosyaları silinir, bir sonraki açılışta yeniden indirilir. Dünyalar, modlar ve ayarlar etkilenmez.'));
    const a = el('div', 'modal-actions'); a.append(btn('Vazgeç', 'ghost', close), btn('Onar', '', async () => { close(); await safe(() => tool('repair', p.id), 'Onarıldı. Bir sonraki açılışta dosyalar yeniden indirilecek.'); })); box.append(a);
  })));
  // güvenlik taraması
  const sc = card('Güvenlik taraması', 'Mods klasöründeki dosyaları bilinen hile modlarına ve tanınmayan kaynaklara karşı tarar.');
  const scOut = el('div');
  sc.append(btn('Tara', 'ghost', async () => {
    let cheats = []; try { const r = await fetch((R.config.chatServer || '').replace(/^ws/, 'http').replace('localhost', '127.0.0.1') + '/api/public-config'); cheats = (await r.json()).cheatMods || []; } catch {}
    const r = await safe(() => tool('scanMods', p.id, cheats)); if (!r) return;
    scOut.innerHTML = '';
    scOut.append(txt('p', r.cheats.length ? 'bad' : 'ok-text', r.cheats.length ? '⚠ Hile olarak bilinen ' + r.cheats.length + ' mod bulundu: ' + r.cheats.map(x => x.name).join(', ') : '✓ Hile modu bulunmadı (' + r.total + ' dosya tarandı).'));
    if (r.unknown.length) scOut.append(txt('p', 'muted small', 'Modrinth dışından eklenmiş ' + r.unknown.length + ' dosya: ' + r.unknown.slice(0, 12).map(x => x.name).join(', ') + (r.unknown.length > 12 ? '…' : '') + '. Bunları güvendiğin yerden indirdiysen sorun yok.'));
  }), scOut);
  // yedekler
  const bk = card('Dünya yedekleri', 'Oyun her açılışta, son 24 saatte yedeklenmemiş dünyaları otomatik yedekler (her dünya için son 10 yedek).');
  const bl = el('div', 'up-list'); bk.append(bl);
  const drawBk = async () => {
    bl.innerHTML = '';
    const worlds = await api.worlds(p.id).catch(() => []);
    worlds.forEach(w => { const r = el('div', 'top-row'); r.append(txt('b', '', w.name), txt('span', 'muted', R.ago(w.time)), el('div', 'grow'), btn('Şimdi yedekle', 'ghost sm', async () => { await safe(() => tool('backupWorld', w.path, p.id), 'Yedeklendi.'); drawBk(); })); bl.append(r); });
    const list = await safe(() => tool('backups', p.id)) || [];
    if (list.length) bl.append(txt('div', 'rw-sub', 'Yedekler'));
    list.slice(0, 20).forEach(b => { const r = el('div', 'top-row'); r.append(txt('span', '', b.name.replace(/\.zip$/, '')), txt('span', 'muted', kb(b.size)), el('div', 'grow'), btn('Geri yükle', 'ghost sm', async () => { const x = await safe(() => tool('restoreWorld', b.file, p.id), (y) => '"' + y.name + '" olarak geri yüklendi.'); if (x) drawBk(); }), btn('Sil', 'red sm', async () => { await safe(() => tool('deleteBackup', b.file)); drawBk(); })); bl.append(r); });
    if (!worlds.length && !list.length) bl.append(txt('p', 'muted', 'Bu profilde dünya yok.'));
  };
  drawBk();
  grid.append(up, sh, lg, sc, bk);
};

// =============== CANLI OYUN KAYDI ===============
function logViewer(p) {
  let from = 0, timer = null, filter = '', follow = true;
  R.modal((box, close) => {
    box.classList.add('log-modal');
    const head = el('div', 'log-head'); head.append(txt('h2', '', 'Oyun kaydı · ' + p.name));
    const q = el('input'); q.placeholder = 'Kayıtta ara (ör: ERROR)'; q.oninput = () => { filter = q.value.toLowerCase(); redraw(); };
    const live = txt('span', 'pill', '');
    head.append(q, live, btn('Kopyala', 'ghost sm', () => { navigator.clipboard.writeText(lines.join('\n')); R.toast('Kayıt kopyalandı.'); }), btn('Kapat', 'ghost sm', () => { clearInterval(timer); close(); }));
    const pre = el('div', 'log-view');
    pre.onscroll = () => { follow = pre.scrollHeight - pre.scrollTop - pre.clientHeight < 40; };
    box.append(head, pre);
    const lines = [];
    const cls = (l) => /\bERROR\b|Exception|FATAL/.test(l) ? 'e' : /\bWARN\b/.test(l) ? 'w' : '';
    const add = (l) => { if (filter && !l.toLowerCase().includes(filter)) return; const d = txt('div', cls(l), l); pre.append(d); };
    function redraw() { pre.innerHTML = ''; lines.slice(-3000).forEach(add); pre.scrollTop = pre.scrollHeight; }
    async function poll() {
      const r = await tool('log', p.id, from).catch(() => null); if (!r) return;
      if (r.total < from) { from = 0; lines.length = 0; pre.innerHTML = ''; }
      r.lines.forEach(l => { lines.push(l); add(l); });
      from = r.total; live.textContent = r.live ? '● Canlı' : 'Son oturum'; live.className = 'pill ' + (r.live ? 'ok' : '');
      if (follow) pre.scrollTop = pre.scrollHeight;
      if (!document.body.contains(pre)) clearInterval(timer);
    }
    poll(); timer = setInterval(poll, 1000);
  });
}
R.logViewer = logViewer;

// =============== ÇÖKME YARDIMCISI ===============
function crashDialog(p, a) {
  R.modal((box, close) => {
    box.append(txt('h2', '', '💥 ' + a.summary));
    const ul = el('ul', 'crash-fixes'); a.fixes.forEach(f => ul.append(txt('li', '', f))); box.append(ul);
    if (a.suspects.length && p) {
      const row = el('div', 'inline');
      a.suspects.forEach(s => row.append(btn(s + ' modunu kapat', 'ghost sm', async () => {
        const mods = await api.modsInstalled(p.id); const k = Object.keys(mods).find(id => (mods[id].slug || '').toLowerCase().includes(s.toLowerCase()) || (mods[id].file || '').toLowerCase().includes(s.toLowerCase()) || (mods[id].title || '').toLowerCase().includes(s.toLowerCase()));
        if (!k) return R.toast(s + ' bu profilde bulunamadı.');
        await safe(() => api.modToggle(k, p.id), s + ' kapatıldı.'); R.emit('mods-changed');
      })));
      box.append(row);
    }
    const a2 = el('div', 'modal-actions'); a2.append(btn('Oyun kaydını aç', 'ghost', () => { close(); logViewer(p); }), btn('Tamam', '', close)); box.append(a2);
  });
}
api.on('crash', (d) => { const p = R.profiles.find(x => x.id === d.profile); if (d.analysis) crashDialog(p, d.analysis); });
api.on('warn', (d) => R.toast(d.text));

// =============== KÜTÜPHANE: İÇE AKTARMA, EKRAN GÖRÜNTÜLERİ ===============
$('#libImport').onclick = () => R.modal((box, close) => {
  box.classList.add('wide');
  box.append(txt('h2', '', 'İçe aktar'));
  const tabs = el('div', 'mini-tabs'); const content = el('div', 'imp-body');
  const show = async (k) => {
    tabs.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === k)); content.innerHTML = '';
    if (k === 'code') {
      content.append(txt('p', 'muted', 'Arkadaşının gönderdiği paylaşım kodunu yaz. Profil ve içindeki modlar otomatik kurulur.'));
      const f = el('form', 'inline-form'); const i = el('input'); i.placeholder = 'RTF-XXXXXX'; f.append(i, btn('Kur', '', () => {}));
      f.onsubmit = async (e) => { e.preventDefault(); const s = await safe(() => R.call('share_get', { code: i.value.trim() })); if (!s) return; close(); const r = await safe(() => tool('fromShare', s.data)); if (r) { R.setStore(r.store); R.emit('version', r.store.selected); R.toast('Profil kuruldu' + (r.failed.length ? ' (' + r.failed.length + ' mod bulunamadı)' : '') + '.'); } };
      content.append(f);
    } else {
      content.append(txt('p', 'muted', 'Bilgisayarındaki diğer launcher\'lar taranıyor…'));
      const list = await safe(() => tool('importScan')) || []; content.innerHTML = '';
      if (!list.length) { content.append(txt('p', 'muted', 'Başka bir launcher\'ın profili bulunamadı (Minecraft Launcher, TLauncher, CurseForge, Modrinth App, Prism, MultiMC aranır).')); return; }
      list.forEach(it => {
        const r = el('div', 'top-row'); const t = el('div', 'grow'); t.append(txt('b', '', it.name), txt('small', 'muted', ' ' + it.source + ' · ' + (it.mc || 'sürüm bilinmiyor') + ' · ' + (it.loader === 'other' ? 'Forge/Quilt' : it.loader === 'fabric' ? 'Fabric' : 'Vanilla') + ' · ' + it.mods + ' mod · ' + it.worlds + ' dünya'));
        r.append(t, btn(it.loader === 'other' ? 'Desteklenmiyor' : 'Aktar', it.loader === 'other' ? 'ghost sm' : 'sm', async (e) => {
          if (it.loader === 'other') return;
          let mc = it.mc; if (!mc) { mc = prompt('Bu profilin Minecraft sürümü nedir? (ör: 1.21.11)'); if (!mc) return; }
          e.target.disabled = true; e.target.textContent = 'Aktarılıyor…';
          const st = await safe(() => tool('importRun', it, mc), it.name + ' aktarıldı.'); if (st) { R.setStore(st); e.target.textContent = '✓ Aktarıldı'; }
        }));
        content.append(r);
      });
    }
  };
  [['launchers', 'Diğer launcher\'lar'], ['code', 'Paylaşım kodu']].forEach(([k, l]) => { const b = txt('button', '', l); b.dataset.k = k; b.onclick = () => show(k); tabs.append(b); });
  box.append(tabs, content);
  const a = el('div', 'modal-actions'); a.append(el('span'), btn('Kapat', 'ghost', close)); box.append(a);
  show('launchers');
});
$('#libShots').onclick = () => R.modal(async (box, close) => {
  box.classList.add('shots-modal');
  const head = el('div', 'log-head'); head.append(txt('h2', '', 'Ekran görüntüleri'), el('div', 'grow'), btn('Kapat', 'ghost sm', close)); box.append(head);
  const g = el('div', 'shots-grid'); box.append(g); g.append(txt('p', 'muted', 'Yükleniyor…'));
  const list = await safe(() => tool('screenshots')) || []; g.innerHTML = '';
  if (!list.length) g.append(txt('p', 'muted', 'Henüz ekran görüntüsü yok. Oyunda F2 ile çekebilirsin.'));
  list.forEach(s => {
    const c = el('div', 'shot'); const im = el('img'); im.src = s.thumb || ''; im.alt = s.name; im.loading = 'lazy';
    const cap = el('div', 'shot-cap'); cap.append(txt('span', '', s.profile + ' · ' + R.ago(s.time)));
    const acts = el('div', 'shot-acts');
    const share = btn('Sohbette paylaş', 'sm', async () => { const b64 = await safe(() => tool('screenshot', s.file)); if (!b64) return; R.srv.send({ type: 'send', channel: R.srv.state.active || 'global', text: '', attach: { kind: 'image', data: 'data:image/jpeg;base64,' + b64 } }); R.toast('Sohbette paylaşıldı.'); });
    acts.append(share, btn('Klasörde göster', 'ghost sm', () => tool('showFile', s.file)), btn('Sil', 'red sm', async () => { await safe(() => tool('screenshotDelete', s.file)); c.remove(); }));
    im.onclick = async () => { const b64 = await tool('screenshot', s.file, true).catch(() => null); if (b64) R.modal((b2, cl) => { b2.classList.add('img-view'); const big = el('img'); big.src = 'data:image/jpeg;base64,' + b64; big.onclick = cl; b2.append(big); }); };
    c.append(im, cap, acts); g.append(c);
  });
});

// =============== EK AYARLAR ===============
R.extraSettings = async (body, { row, sw, save, render }) => {
  const S = R.store.settings;
  // görünüm
  const look = card('Görünüm');
  const th = el('div', 'seg');
  [['dark', 'Koyu'], ['darker', 'Daha koyu'], ['orange', 'RTFMC turuncu']].forEach(([k, l]) => { const b = txt('button', (S.theme || 'dark') === k ? 'on' : '', l); b.onclick = async () => { await save({ theme: k }); render(); }; th.append(b); });
  look.append(row('Tema', null, th));
  const ac = el('div', 'color-row');
  ['#1bd96a', '#3e9bff', '#b05cff', '#ff8a1f', '#ff5c8a', '#2bd4c4', '#ffe14d'].forEach(c => { const b = el('button', 'clr' + ((S.accent || '#1bd96a') === c ? ' on' : '')); b.style.background = c; b.setAttribute('aria-label', 'Vurgu rengi ' + c); b.onclick = async () => { await save({ accent: c }); render(); }; ac.append(b); });
  look.append(row('Vurgu rengi', 'Düğmeler, rozetler ve göstergeler bu renkte olur.', ac));
  look.append(row('Ana sayfada video', 'Ana sayfanın arkasında video oynar. Kapalıyken resim görünür, bilgisayar daha az yorulur.', sw(S.homeVideo !== false, (v) => save({ homeVideo: v }))));
  look.append(row('Animasyonlar', 'Geçiş ve hareket efektleri.', sw(S.animations !== false, (v) => save({ animations: v }))));
  look.append(row('Açılış ekranı', 'Launcher açılırken RTFMC logosu gösterilir.', sw(S.splash !== false, (v) => save({ splash: v }))));
  const lang = el('div', 'seg'); [['tr', 'Türkçe'], ['en', 'English']].forEach(([k, l]) => { const b = txt('button', (S.lang || 'tr') === k ? 'on' : '', l); b.onclick = async () => { await save({ lang: k }); R.applyLang && R.applyLang(); render(); }; lang.append(b); });
  look.append(row('Dil / Language', null, lang));
  // oyun ve bildirimler
  const gm = card('Oyun ve bildirimler');
  gm.append(row('Masaüstü bildirimleri', 'Launcher arka plandayken mesaj, RC ve istek bildirimleri.', sw(S.desktopNotify !== false, (v) => save({ desktopNotify: v }))));
  gm.append(row('Otomatik dünya yedeği', 'Oyun açılmadan önce son 24 saatte yedeklenmemiş dünyalar yedeklenir.', sw(S.autoBackup !== false, (v) => save({ autoBackup: v }))));
  gm.append(row('Ortak sunucu listesi', 'Oyundaki sunucu listesi tüm profillerde aynı olur.', sw(!!S.sharedServers, (v) => save({ sharedServers: v }))));
  gm.append(row('Performans modu', 'Oyun açıkken launcher video ve animasyonları durdurur, arka planda kaynak harcamaz.', sw(S.perfMode !== false, (v) => save({ perfMode: v }))));
  // gizlilik: launcher'ın neye eriştiği, açıkça
  const pv = card('Gizlilik ve izinler', 'RTFLauncher bilgisayarında sadece aşağıdakilere erişir. Uzaktan erişim, ekran kaydı ya da tuş kaydı yoktur.');
  const P = [
    ['Dosyalar', 'Sadece kendi klasörü (AppData\\Roaming\\.rtflauncher) ve kurulduğu klasör. Başka launcher klasörlerine yalnızca "İçe aktar"a basınca, dışa aktarırken de sadece seçtiğin yere bakar.'],
    ['Mikrofon', 'Sadece bir ses kanalına katıldığında açılır, ayrılınca kapanır. Ses doğrudan konuştuğun kişilere gider, kaydedilmez.'],
    ['Klavye', 'Ctrl+Shift+M ve Ctrl+Shift+D kısayolları sadece ses kanalındayken dinlenir; başka hiçbir tuş okunmaz.'],
    ['İnternet', 'Minecraft/Mojang ve Microsoft girişi, Fabric, Modrinth, Adoptium (Java), mc-heads (oyuncu kafaları) ve RTF sunucusu. Başka bir yere veri gönderilmez.'],
    ['Yerel sunucu', 'Sohbet sunucusu sadece bu bilgisayardan erişilebilir şekilde (127.0.0.1) çalışır; dışarıdan bağlanılamaz.'],
    ['Şifreler', 'Microsoft oturumu Windows\'un kendi şifrelemesiyle saklanır; şifren hiçbir zaman launcher\'a yazılmaz.'],
    ['Güncellemeler', 'Yeni sürüm sadece imzası doğrulanırsa kurulur; değiştirilmiş bir dosya reddedilir.']
  ];
  P.forEach(([k, v]) => pv.append(row(k, v, txt('span', 'pill ok', '✓'))));
  // güvenlik
  const sec = card('Güvenlik');
  sec.append(row('Launcher kilidi (PIN)', S.hasPin ? 'Launcher açılırken PIN sorulur.' : 'Bilgisayarı başkası kullanıyorsa launcher\'ı PIN ile kilitle.', btn(S.hasPin ? 'PIN\'i kaldır' : 'PIN belirle', 'ghost', () => pinDialog(S.hasPin, render))));
  const ver = R.srv && R.srv.state && R.srv.state.verified;
  sec.append(row('Microsoft doğrulaması', ver ? '✓ Hesabın Microsoft ile doğrulandı; isminin yanında mavi tik görünür.' : 'Gerçek Minecraft hesabın olduğunu kanıtla. Doğrulanan hesapların ismi taklit edilemez.', ver ? txt('span', 'pill ok', 'Doğrulandı') : btn('Doğrula', '', async () => {
    if (!R.account || R.account.type !== 'ms') return R.toast('Önce Microsoft hesabınla giriş yap.');
    const st = await safe(() => R.call('verify_start')); if (!st) return;
    const ok = await safe(() => tool('msVerifyJoin', st.serverId)); if (!ok) return;
    const r = await safe(() => R.call('verify_check'), 'Hesabın doğrulandı!'); if (r) render();
  })));
  sec.append(row('Cihazlar', 'Hesabına giriş yapılan cihazlar. Tanımadığın bir cihaz varsa tümünden çıkış yap.', btn('Cihazları gör', 'ghost', async () => {
    const list = await safe(() => R.call('devices')); if (!list) return;
    R.modal((box, close) => { box.append(txt('h2', '', 'Cihazların'));
      list.forEach(d => { const r = el('div', 'top-row'); r.append(txt('b', '', d.name), txt('span', 'muted', 'ilk ' + new Date(d.first).toLocaleDateString('tr-TR') + ' · son ' + R.ago(d.last)), el('div', 'grow'), btn('Kaldır', 'ghost sm', async () => { await safe(() => R.call('device_remove', { id: d.id })); r.remove(); })); box.append(r); });
      const a = el('div', 'modal-actions'); a.append(btn('Tüm cihazlardan çıkış yap', 'red', async () => { if (!confirm('Hesap anahtarın sıfırlanacak; bu launcher dahil tüm cihazlar yeniden bağlanırken yeni anahtar alacak. Devam edilsin mi?')) return; await safe(() => R.call('device_remove', { all: true }), 'Tüm cihazlardan çıkış yapıldı.'); close(); location.reload(); }), btn('Kapat', 'ghost', close)); box.append(a); });
  })));
  sec.append(row('Dosya bütünlüğü', 'Kozmetik modunun değiştirilip değiştirilmediğini kontrol eder ve onarır.', btn('Kontrol et', 'ghost', async () => { const r = await safe(() => tool('integrity')); if (r) R.toast(r.ok ? '✓ Tüm dosyalar sağlam.' : 'Değiştirilmiş dosyalar bulundu ve onarıldı.'); })));
  // bakım
  const mt = card('Kurulum ve bakım');
  mt.append(row('Kurulum sihirbazı', 'İlk açılıştaki kurulumu tekrar yap: tema, sürümler, mod setleri, kaynak paketleri ve içe aktarma.', btn('Sihirbazı aç', '', () => R.openWizard && R.openWizard({ rerun: true }))));
  mt.append(row('Mod setlerim', 'Performans, görsel, kolaylık gibi hazır mod setlerini mevcut bir profile uygula.', btn('Mod setleri', 'ghost', () => R.openWizard && R.openWizard({ onlyPresets: true }))));
  mt.append(row('Yedekler klasörü', 'Dünya ve launcher verisi yedekleri (launcher verisi her gün otomatik yedeklenir).', btn('Aç', 'ghost', () => tool('openBackups'))));
  mt.append(row('Fabrika ayarları', 'Launcher ayarlarını sıfırlar. Profiller, modlar ve dünyalar silinmez.', btn('Sıfırla', 'red', () => R.modal((box, close) => { box.append(txt('h2', '', 'Ayarlar sıfırlansın mı?'), txt('p', '', 'Tema, Java, bellek ve diğer tüm launcher ayarları varsayılana döner. Profillerin ve dünyaların silinmez.')); const a = el('div', 'modal-actions'); a.append(btn('Vazgeç', 'ghost', close), btn('Sıfırla', 'red', async () => { const st = await safe(() => tool('factoryReset'), 'Ayarlar sıfırlandı.'); if (st) { R.setStore(st); close(); render(); } })); box.append(a); }))));
  body.append(look, gm, pv, sec, mt);
};

// =============== PIN KİLİDİ ===============
function pinDialog(has, done) {
  R.modal((box, close) => {
    box.append(txt('h2', '', has ? 'PIN\'i kaldır' : 'PIN belirle'));
    const i = el('input'); i.type = 'password'; i.inputMode = 'numeric'; i.maxLength = 8; i.placeholder = has ? 'Mevcut PIN' : '4-8 haneli PIN';
    box.append(i);
    const a = el('div', 'modal-actions'); a.append(btn('Vazgeç', 'ghost', close), btn(has ? 'Kaldır' : 'Kaydet', '', async () => {
      if (has) { if (!(await tool('pinCheck', i.value))) return R.toast('PIN yanlış.'); R.setStore(await tool('pinSet', '')); R.toast('PIN kaldırıldı.'); }
      else { if (!/^\d{4,8}$/.test(i.value)) return R.toast('PIN 4-8 rakam olmalı.'); R.setStore(await tool('pinSet', i.value)); R.toast('PIN belirlendi. Launcher açılışta PIN soracak.'); }
      close(); done && done();
    })); box.append(a);
  });
}
function lockScreen() {
  const ov = el('div', 'lock'); const b = el('div', 'lock-box');
  const lg = el('img'); lg.src = 'assets/logo.png'; lg.alt = '';
  const i = el('input'); i.type = 'password'; i.inputMode = 'numeric'; i.maxLength = 8; i.placeholder = 'PIN'; i.setAttribute('aria-label', 'PIN');
  const err = txt('small', 'bad', '');
  let tries = 0;
  const go = async () => { if (await tool('pinCheck', i.value)) { ov.classList.add('out'); setTimeout(() => ov.remove(), 400); } else { tries++; err.textContent = 'PIN yanlış' + (tries >= 3 ? ' · ' + (tries * 5) + ' sn bekle' : ''); i.value = ''; if (tries >= 3) { i.disabled = true; setTimeout(() => { i.disabled = false; i.focus(); }, tries * 5000); } } };
  i.onkeydown = (e) => { if (e.key === 'Enter') go(); };
  b.append(lg, txt('h2', '', 'RTFLauncher kilitli'), i, err, btn('Aç', 'big', go));
  ov.append(b); document.body.append(ov); setTimeout(() => i.focus(), 100);
}
R.on('ready', () => { if (R.store.settings.hasPin) lockScreen(); });

// =============== ARKADAŞIN SUNUCUSUNA KATIL (D2) ===============
let curServer = null;
api.on('game-server', (d) => { curServer = d.server; R.emit('playing-server', d.server); if (R.srv && R.srv.online) R.srv.send({ type: 'status', text: R.playing ? 'Oynuyor: ' + R.playing + (curServer ? ' · sunucu: ' + curServer : '') : '' }); });
R.joinServer = (address) => {
  const p = R.selectedProfile; if (!p) return R.toast('Önce bir profil seç.');
  R.launch(p.id, { type: 'multiplayer', identifier: address });
};
// arkadaş listesine "Yanına katıl" düğmesi
const fl = $('#friendList');
new MutationObserver(() => {
  fl.querySelectorAll('.person').forEach(row => {
    if (row.querySelector('.join-btn')) return;
    const st = row.querySelector('.person-text span:last-child'); const m = st && /sunucu: (\S+)/.exec(st.textContent);
    if (!m) return;
    const b = btn('Yanına katıl', 'sm join-btn', () => R.joinServer(m[1])); b.title = m[1] + ' sunucusuna bağlan';
    row.insertBefore(b, row.querySelector('.icon-btn'));
  });
}).observe(fl, { childList: true, subtree: true });

// =============== PERFORMANS MODU (B2) ===============
R.on('playing', (p) => { if (R.store.settings.perfMode === false) return; document.body.classList.toggle('perf', !!p); });
})();
