// Ayarlar sayfası
(() => {
const R = window.RTF;
const { $, el, txt, api } = R;

function row(label, desc, control) {
  const r = el('div', 'set-row');
  const t = el('div', 'set-label'); t.append(txt('b', '', label)); if (desc) t.append(txt('small', '', desc));
  r.append(t, control);
  return r;
}
function sw(on, onChange) {
  const b = el('button', 'switch' + (on ? ' on' : '')); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(on));
  b.onclick = () => { const v = !b.classList.contains('on'); b.classList.toggle('on', v); b.setAttribute('aria-checked', String(v)); onChange(v); };
  return b;
}
async function save(patch) { R.setStore(await api.settings(patch)); }

async function render() {
  const S = R.store.settings;
  const body = $('#setBody'); body.innerHTML = '';

  // ---------- Java ----------
  const java = el('section', 'set-card');
  java.append(txt('h2', '', 'Java'));
  const mode = el('div', 'seg');
  [['auto', 'Otomatik (önerilen)'], ['manual', 'Elle seç']].forEach(([k, l]) => {
    const b = txt('button', S.javaMode === k ? 'on' : '', l);
    b.onclick = async () => { await save({ javaMode: k }); render(); };
    mode.append(b);
  });
  java.append(row('Java yönetimi', 'Otomatik modda her Minecraft sürümü için doğru Java (8, 17 veya 21) ilk açılışta kendiliğinden indirilir.', mode));
  if (S.javaMode === 'manual') {
    const w = el('div', 'inline');
    const inp = el('input'); inp.value = S.javaPath || ''; inp.placeholder = 'C:\\Program Files\\Java\\jdk-21\\bin\\javaw.exe';
    inp.onchange = () => save({ javaPath: inp.value.trim() });
    const pick = txt('button', 'mr-btn ghost', 'Gözat');
    pick.onclick = async () => { const p = await api.pickJava(); if (p) { inp.value = p; save({ javaPath: p }); } };
    w.append(inp, pick);
    java.append(row('Java yolu', 'Tüm profiller bu Java ile açılır.', w));
  }
  const jl = el('div', 'java-list');
  const list = await api.javaList();
  list.forEach(j => {
    const it = el('div', 'java-item');
    const info = el('div'); info.append(txt('b', '', 'Java ' + j.major), txt('small', '', j.major === 8 ? 'Minecraft 1.16.5 ve öncesi' : j.major === 17 ? 'Minecraft 1.17 – 1.20.4' : 'Minecraft 1.20.5 ve sonrası'));
    const st = txt('span', 'pill ' + (j.installed ? 'ok' : ''), j.installed ? 'Kurulu' : 'Kurulu değil');
    const btn = txt('button', j.installed ? 'mr-btn ghost' : 'mr-btn', j.installed ? 'Kaldır' : 'Şimdi indir');
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        if (j.installed) await api.javaRemove(j.major);
        else { btn.textContent = 'İndiriliyor…'; await api.javaInstall(j.major); R.toast('Java ' + j.major + ' kuruldu.'); }
      } catch (e) { R.toast(e.message); }
      render();
    };
    it.append(info, st, btn); jl.append(it);
  });
  java.append(jl);

  // ---------- Bellek ----------
  const mem = el('section', 'set-card');
  mem.append(txt('h2', '', 'Bellek'));
  const rv = txt('b', 'rv', S.ram + ' GB');
  const ram = el('input'); ram.type = 'range'; ram.min = 1; ram.max = 32; ram.value = S.ram;
  ram.oninput = () => { rv.textContent = ram.value + ' GB'; };
  ram.onchange = () => save({ ram: Number(ram.value) });
  const rw = el('div', 'inline'); rw.append(ram, rv);
  const sug = txt('button', 'mr-btn ghost sm', 'Akıllı öneri'); sug.onclick = async () => { const r = await api.tool('ramSuggest', R.selected); ram.value = r.ram; rv.textContent = r.ram + ' GB'; await save({ ram: r.ram }); R.toast('Bilgisayarında ' + r.total + ' GB RAM var, seçili profilde ' + r.mods + ' mod var → ' + r.ram + ' GB önerildi.'); };
  rw.append(sug);
  mem.append(row('Ayrılan en fazla RAM', 'Modlu profillerde 4-6 GB, vanilla için 2-4 GB yeterli. "Akıllı öneri" bilgisayarına ve mod sayısına göre seçer.', rw));
  const mv = txt('b', 'rv', S.minRam + ' GB');
  const mn = el('input'); mn.type = 'range'; mn.min = 1; mn.max = 8; mn.value = S.minRam;
  mn.oninput = () => { mv.textContent = mn.value + ' GB'; };
  mn.onchange = () => save({ minRam: Number(mn.value) });
  const mw = el('div', 'inline'); mw.append(mn, mv);
  mem.append(row('En az RAM', 'Oyun açılırken ayrılan başlangıç belleği.', mw));

  // ---------- Oyun penceresi ----------
  const game = el('section', 'set-card');
  game.append(txt('h2', '', 'Oyun penceresi'));
  game.append(row('Tam ekran başlat', null, sw(S.fullscreen, (v) => save({ fullscreen: v }).then(render))));
  if (!S.fullscreen) {
    const w = el('div', 'inline');
    const wi = el('input'); wi.type = 'number'; wi.value = S.width; wi.min = 640; wi.style.width = '100px';
    const he = el('input'); he.type = 'number'; he.value = S.height; he.min = 480; he.style.width = '100px';
    wi.onchange = () => save({ width: Number(wi.value) }); he.onchange = () => save({ height: Number(he.value) });
    w.append(wi, txt('span', 'muted', '×'), he);
    game.append(row('Pencere boyutu', 'Genişlik × yükseklik (piksel)', w));
  }
  const PRESETS = { balanced: ['Dengeli', '-XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC'], performance: ['Performans', '-XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=50 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC -XX:+AlwaysPreTouch -XX:G1NewSizePercent=30 -XX:G1MaxNewSizePercent=40 -XX:G1HeapRegionSize=8M -XX:G1ReservePercent=20'], low: ['Düşük RAM', '-XX:+UseSerialGC -XX:+UseStringDeduplication -Xss1M'], custom: ['Özel', null] };
  const ps = el('div', 'seg');
  Object.entries(PRESETS).forEach(([k, [l, args]]) => { const b = txt('button', (S.javaPreset || 'custom') === k ? 'on' : '', l); b.onclick = async () => { await save(args != null ? { javaPreset: k, jvmArgs: args } : { javaPreset: 'custom' }); render(); }; ps.append(b); });
  game.append(row('Java ayar hazır seti', 'Dengeli çoğu bilgisayar için en iyisi. Performans güçlü bilgisayarlarda takılmayı azaltır. Düşük RAM eski bilgisayarlar için.', ps));
  const jvm = el('input'); jvm.value = S.jvmArgs || ''; jvm.placeholder = '-XX:+UseG1GC -XX:MaxGCPauseMillis=50';
  jvm.onchange = () => save({ jvmArgs: jvm.value, javaPreset: 'custom' });
  game.append(row('Ek JVM argümanları', 'Ne yaptığını bilmiyorsan boş bırak.', jvm));
  game.append(row('Oyun içi kozmetikler', 'Pelerin, kanat, şapka ve auralar oyunda görünsün (Fabric 1.21.11). Mod ve Fabric API otomatik kurulur.', sw(S.cosmeticsMod !== false, (v) => save({ cosmeticsMod: v }))));

  // ---------- Launcher ----------
  const lc = el('section', 'set-card');
  lc.append(txt('h2', '', 'Launcher'));
  const al = el('select');
  [['keep', 'Açık kalsın'], ['hide', 'Küçültülsün (oyun kapanınca geri gelir)'], ['close', 'Kapansın']].forEach(([k, l]) => { const o = txt('option', '', l); o.value = k; al.append(o); });
  al.value = S.afterLaunch;
  al.onchange = () => save({ afterLaunch: al.value });
  lc.append(row('Oyun açılınca launcher', null, al));
  const folder = txt('button', 'mr-btn ghost', 'Klasörü aç');
  folder.onclick = () => api.open('root');
  lc.append(row('Oyun klasörü', R.store.root, folder));
  const acc = R.account;
  const ab = txt('button', 'mr-btn ghost', acc ? 'Çıkış yap' : 'Giriş yap');
  ab.onclick = async () => { if (acc) { R.setStore(await api.logout()); location.reload(); } else document.querySelector('#userBtn').click(); };
  lc.append(row('Hesap', acc ? acc.name + ' (' + (acc.type === 'ms' ? 'Microsoft' : 'Çevrimdışı') + ')' : 'Giriş yapılmadı', ab));
  const srv = txt('span', 'muted small', (R.config.chatServer || '-') + (R.srv && R.srv.online ? ' · bağlı' : ' · bağlı değil'));
  lc.append(row('Sohbet sunucusu', 'Arkadaşlar, sohbet, RC ve mağaza bu sunucu üzerinden çalışır. Adres config.js dosyasında.', srv));

  // ---------- Hakkında ----------
  const ab2 = el('section', 'set-card about');
  const lg = el('img'); lg.src = 'assets/logo.png'; lg.alt = '';
  const at = el('div'); at.append(txt('b', '', 'RTFLauncher'), txt('small', '', 'Sürüm ' + R.store.version + ' · RTFMC'));
  const chk = txt('button', 'mr-btn ghost', 'Güncellemeleri denetle'); chk.style.marginLeft = 'auto';
  chk.onclick = async () => {
    chk.disabled = true; chk.textContent = 'Denetleniyor…';
    try { const u = await R.checkUpdate(); if (u) R.updateDialog(); else R.toast('Launcher güncel (v' + R.store.version + ').'); }
    catch (e) { R.toast(e.message); }
    chk.disabled = false; chk.textContent = 'Güncellemeleri denetle';
  };
  ab2.append(lg, at, chk);

  body.append(java, mem, game, lc);
  if (R.extraSettings) { try { await R.extraSettings(body, { row, sw, save, render }); } catch (e) { console.error(e); } }
  if (R.voiceSettings) { try { await R.voiceSettings(body, { row, sw, save, render }); } catch (e) { console.error(e); } }
  body.append(ab2);
}
R.renderSettings = render;

R.on('page', (p) => { if (p === 'settings') render(); });
})();
