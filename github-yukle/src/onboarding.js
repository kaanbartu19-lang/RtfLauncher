// İlk açılış kurulum sihirbazı (OneClient benzeri) + Ayarlar'dan tekrar açma + mod setleri + dil
(() => {
const R = window.RTF;
const { $, el, txt, api } = R;
const btn = (label, cls, fn) => { const b = el('button', 'mr-btn ' + (cls || ''), label); b.onclick = fn; return b; };
const MR = 'https://api.modrinth.com/v2';
const FALLBACK_PRESETS = [
  { id: 'performance', name: 'Performans', desc: 'Daha yüksek FPS, daha az takılma ve daha hızlı açılış', on: true, mods: ['AANobbMI', 'gvQqBUqZ', 'uXXizFIs', 'NNAgCjsB', '5ZwdcRci', 'LQ3K71Q1', '51shyZVL'] },
  { id: 'visual', name: 'Görsel', desc: 'Shader desteği, 3D skin katmanları, bağlantılı camlar, dinamik ışık', on: true, mods: ['YL57xq9U', 'zV5r3pPn', '1IjD5062', 'yBW8D80W', 'WhbRG4iK'] },
  { id: 'qol', name: 'Kolaylık', desc: 'Mod menüsü, açlık göstergesi, envanter kısayolları, zoom, kutu önizleme', on: true, mods: ['mOgUt4GM', 'EsAfCjCV', 'aC3cM3Vq', 'w7ThoJFB', '2M01OLQq', 'UVtY3ZAC', 'x1hIzbuY'] },
  { id: 'hud', name: 'Arayüz ve HUD', desc: 'Mini harita, FPS göstergesi, parlaklık ayarı', on: false, mods: ['xaeros-minimap', 'DIlqwRFH', 'wdLuzzEP'] },
  { id: 'pvp', name: 'PvP', desc: 'Dinamik nişangâh ve vuruş kutuları', on: false, mods: ['ZcR9weSm', 'geGZinIB'] },
  { id: 'social', name: 'Sosyal', desc: 'Sohbette oyuncu kafaları, Discord durumu, sohbet raporlarını kapatma', on: true, mods: ['Wb5oqrBJ', 'DFqQfIBR', 'qQyHxfxd'] }
];
const PRESET_ICON = { performance: '⚡', visual: '✨', qol: '🧰', hud: '🗺️', pvp: '⚔️', social: '💬' };
const THEMES = [['dark', 'Koyu', '#16181c'], ['darker', 'Daha koyu', '#0c0d0f'], ['orange', 'RTFMC turuncu', '#1e1510']];
const ACCENTS = ['#1bd96a', '#3e9bff', '#b05cff', '#ff8a1f', '#ff5c8a', '#2bd4c4', '#ffe14d'];

let W = null; // sihirbaz durumu
async function presets() {
  try { const base = (R.config.chatServer || '').replace(/^ws/, 'http').replace('localhost', '127.0.0.1'); const r = await fetch(base + '/api/public-config'); const j = await r.json(); if (j.presets && j.presets.length) return j.presets; } catch {}
  return FALLBACK_PRESETS;
}
async function projects(ids) {
  if (!ids.length) return {};
  try { const r = await fetch(MR + '/projects?ids=' + encodeURIComponent(JSON.stringify(ids))); const list = await r.json(); const m = {}; list.forEach(p => { m[p.id] = p; m[p.slug] = p; }); return m; } catch { return {}; }
}

R.openWizard = async (opts = {}) => {
  if (document.querySelector('.wiz')) return;
  const S = R.store.settings;
  const dev = await api.deviceInfo().catch(() => ({ ram: 8, cpus: 4 }));
  const sug = await api.tool('ramSuggest').catch(() => ({ ram: 4, tier: 'mid', total: dev.ram }));
  const ps = (await presets()).map(p => ({ ...p, sel: opts.onlyPresets ? false : (sug.tier === 'weak' && p.id === 'visual' ? false : p.on), mods: [...p.mods], off: new Set() }));
  W = {
    opts, step: 0,
    lang: S.lang || 'tr', theme: S.theme || 'dark', accent: S.accent || '#1bd96a', homeVideo: sug.tier === 'weak' ? false : S.homeVideo !== false, animations: S.animations !== false,
    versions: new Set(['1.21.11']), presets: ps, packs: new Set(), shaders: new Set(), imports: new Set(), importList: null,
    tier: sug.tier, ram: sug.ram, total: sug.total, javaPreset: sug.tier === 'strong' ? 'performance' : sug.tier === 'weak' ? 'low' : 'balanced',
    desktopNotify: S.desktopNotify !== false, autoBackup: S.autoBackup !== false, profile: opts.onlyPresets ? (R.profiles.find(p => p.loader === 'fabric' && p.id === R.selected) || R.profiles.find(p => p.loader === 'fabric') || {}).id : null
  };
  const steps = opts.onlyPresets ? ['presets', 'install'] : ['welcome', 'lang', 'account', 'look', 'versions', 'presets', 'packs', 'perf', 'import', 'extras', 'install'];
  W.steps = steps;
  const ov = el('div', 'wiz'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Kurulum sihirbazı');
  const vid = el('video', 'wiz-bg'); vid.src = 'assets/home.mp4'; vid.muted = true; vid.loop = true; vid.autoplay = true; vid.playsInline = true; vid.poster = 'assets/home-poster.jpg';
  const shade = el('div', 'wiz-shade');
  const box = el('div', 'wiz-box');
  const top = el('div', 'wiz-top'); const dots = el('div', 'wiz-dots');
  const skipAll = btn(opts.rerun || opts.onlyPresets ? 'Kapat' : 'Kurulumu atla', 'ghost sm', () => finish(true));
  top.append(dots, skipAll);
  const body = el('div', 'wiz-body');
  const foot = el('div', 'wiz-foot');
  const back = btn('Geri', 'ghost', () => go(W.step - 1));
  const skip = btn('Bu adımı atla', 'ghost', () => go(W.step + 1));
  const next = btn('İleri', '', () => go(W.step + 1));
  foot.append(back, el('div', 'grow'), skip, next);
  box.append(top, body, foot);
  ov.append(vid, shade, box);
  document.body.append(ov);
  setTimeout(() => ov.classList.add('in'), 20);

  function go(i) {
    if (i < 0 || i >= steps.length) return;
    W.step = i;
    dots.innerHTML = ''; steps.forEach((_, j) => dots.append(el('i', j === i ? 'on' : j < i ? 'done' : '')));
    back.classList.toggle('hidden', i === 0 || steps[i] === 'install');
    skip.classList.toggle('hidden', ['welcome', 'install'].includes(steps[i]));
    next.classList.toggle('hidden', ['welcome', 'install'].includes(steps[i]));
    next.textContent = steps[i + 1] === 'install' ? 'Özet ve kur' : 'İleri';
    body.innerHTML = ''; body.classList.remove('anim'); void body.offsetWidth; body.classList.add('anim');
    VIEW[steps[i]](body);
  }
  const H = (t, s) => { const h = el('div', 'wiz-h'); h.append(txt('h1', '', t)); if (s) h.append(txt('p', '', s)); return h; };
  const choice = (label, sub, on, fn, extra) => { const c = el('button', 'wiz-choice' + (on ? ' on' : '')); if (extra) c.append(extra); const t = el('div'); t.append(txt('b', '', label)); if (sub) t.append(txt('small', '', sub)); c.append(t); c.onclick = () => fn(c); return c; };

  const VIEW = {};
  VIEW.welcome = (b) => {
    const w = el('div', 'wiz-welcome');
    const lg = el('img'); lg.src = 'assets/logo.png'; lg.alt = '';
    w.append(lg, txt('h1', '', 'RTFLauncher\'a hoş geldin'), txt('p', '', 'Birkaç adımda launcher\'ı kendine göre ayarlayalım: görünüm, Minecraft sürümleri, mod setleri ve daha fazlası. İstediğin adımı atlayabilir, hepsini sonra Ayarlar\'dan değiştirebilirsin.'), btn('Başlayalım', 'big', () => go(1)));
    b.append(w);
  };
  VIEW.lang = (b) => {
    b.append(H('Dil / Language', 'Launcher\'ın dilini seç.'));
    const g = el('div', 'wiz-grid two');
    [['tr', 'Türkçe', '🇹🇷'], ['en', 'English', '🇬🇧']].forEach(([k, l, f]) => g.append(choice(l, null, W.lang === k, () => { W.lang = k; go(W.step); }, txt('span', 'wiz-flag', f))));
    b.append(g);
  };
  VIEW.account = (b) => {
    b.append(H('Hesabın', R.account ? 'Giriş yaptın: ' + R.account.name : 'Microsoft hesabınla giriş yaparsan çevrimiçi sunuculara girebilir, skinini kullanabilir ve hesabını doğrulayabilirsin.'));
    const g = el('div', 'wiz-col');
    if (R.account) g.append(txt('div', 'wiz-ok', '✓ ' + R.account.name + ' (' + (R.account.type === 'ms' ? 'Microsoft' : 'Çevrimdışı') + ')'));
    g.append(btn('Microsoft ile giriş yap', 'big', async () => { try { const st = await api.loginMs(); R.setStore(st); go(W.step); } catch (e) { R.toast(e.message); } }));
    const f = el('form', 'inline-form'); const i = el('input'); i.placeholder = 'Ya da çevrimdışı bir isim yaz'; i.maxLength = 16;
    f.append(i, btn('Çevrimdışı devam et', 'ghost', () => {}));
    f.onsubmit = async (e) => { e.preventDefault(); try { const st = await api.loginOffline(i.value.trim()); R.setStore(st); go(W.step + 1); } catch (er) { R.toast(er.message); } };
    g.append(f); b.append(g);
  };
  VIEW.look = (b) => {
    b.append(H('Görünüm', 'Temanı ve vurgu rengini seç. Önizleme hemen uygulanır.'));
    const g = el('div', 'wiz-grid three');
    THEMES.forEach(([k, l, c]) => { const sw = el('span', 'wiz-sw'); sw.style.background = c; g.append(choice(l, null, W.theme === k, () => { W.theme = k; preview(); go(W.step); }, sw)); });
    const ac = el('div', 'color-row'); ACCENTS.forEach(c => { const x = el('button', 'clr' + (W.accent === c ? ' on' : '')); x.style.background = c; x.onclick = () => { W.accent = c; preview(); go(W.step); }; ac.append(x); });
    const opts2 = el('div', 'wiz-col');
    opts2.append(toggle('Ana sayfada video', W.homeVideo, v => W.homeVideo = v), toggle('Animasyonlar', W.animations, v => { W.animations = v; preview(); }));
    b.append(g, txt('div', 'rw-sub', 'Vurgu rengi'), ac, opts2);
  };
  function preview() { document.body.classList.remove('theme-dark', 'theme-darker', 'theme-orange'); document.body.classList.add('theme-' + W.theme); document.documentElement.style.setProperty('--accent', W.accent); document.body.classList.toggle('no-anim', !W.animations); }
  function toggle(label, on, fn) { const r = el('label', 'ck big'); const i = el('input'); i.type = 'checkbox'; i.checked = on; i.onchange = () => fn(i.checked); r.append(i, txt('span', '', label)); return r; }
  VIEW.versions = async (b) => {
    b.append(H('Minecraft sürümleri', 'Hangi sürümleri oynayacaksın? Her biri için Fabric profili oluşturulur. Oyun içi kozmetikler 1.21.11\'de çalışır.'));
    const gv = R.gameVersions || { releases: [], fabric: [] };
    let list = (gv.releases || []).filter(v => !gv.fabric || !gv.fabric.length || gv.fabric.includes(v));
    const pick = ['1.21.11', '1.21.10', '1.21.8', '1.21.4', '1.21.1', '1.20.6', '1.20.4', '1.20.1', '1.19.4', '1.18.2', '1.16.5'];
    list = pick.filter(v => !list.length || list.includes(v));
    const have = new Set(R.profiles.map(p => p.mc));
    const g = el('div', 'wiz-grid four');
    list.forEach(v => g.append(choice(v, have.has(v) ? 'Profilin var' : v === '1.21.11' ? 'Önerilen' : null, W.versions.has(v), (c) => { W.versions.has(v) ? W.versions.delete(v) : W.versions.add(v); c.classList.toggle('on'); })));
    b.append(g);
  };
  VIEW.presets = async (b) => {
    b.append(H(opts.onlyPresets ? 'Mod setleri' : 'Mod kategorileri', 'Sevdiğin kategorileri seç; içindeki modlar otomatik kurulur. "Özelleştir" ile tek tek açıp kapatabilirsin.'));
    if (opts.onlyPresets) {
      const fab = R.profiles.filter(p => p.loader === 'fabric');
      if (!fab.length) { b.append(txt('p', 'muted', 'Önce bir Fabric profili oluşturmalısın.')); return; }
      const sel = el('select', 'sel'); fab.forEach(p => sel.append(new Option(p.name + ' · ' + p.mc, p.id))); sel.value = W.profile || fab[0].id; W.profile = sel.value; sel.onchange = () => W.profile = sel.value;
      const l = txt('label', 'fld', 'Hangi profile uygulansın?'); l.append(sel); b.append(l);
    }
    const g = el('div', 'wiz-grid three');
    const info = await projects([...new Set(W.presets.flatMap(p => p.mods))]);
    W.presets.forEach(p => {
      const c = el('div', 'wiz-preset' + (p.sel ? ' on' : ''));
      const hd = el('div', 'wp-head'); hd.append(txt('span', 'wp-ic', PRESET_ICON[p.id] || '📦'), txt('b', '', p.name));
      const ck = el('span', 'wp-ck', '✓'); hd.append(ck);
      const icons = el('div', 'wp-icons'); p.mods.slice(0, 7).forEach(m => { const pr = info[m]; const i = el(pr && pr.icon_url ? 'img' : 'span', 'wp-i'); i.title = pr ? pr.title : m; if (pr && pr.icon_url) { i.src = pr.icon_url; i.alt = ''; } icons.append(i); });
      c.append(hd, txt('p', '', p.desc), icons);
      const cust = btn('Özelleştir (' + (p.mods.length - p.off.size) + '/' + p.mods.length + ')', 'ghost sm', (e) => {
        e.stopPropagation();
        R.modal((box, close) => {
          box.append(txt('h2', '', p.name + ' · modlar'));
          p.mods.forEach(m => { const pr = info[m]; const r = el('label', 'ck mod-ck'); const i = el('input'); i.type = 'checkbox'; i.checked = !p.off.has(m); i.onchange = () => { i.checked ? p.off.delete(m) : p.off.add(m); }; const im = el('img'); if (pr && pr.icon_url) im.src = pr.icon_url; im.alt = ''; const t = el('div'); t.append(txt('b', '', pr ? pr.title : m), txt('small', 'muted', pr ? pr.description : '')); r.append(i, im, t); box.append(r); });
          const a = el('div', 'modal-actions'); a.append(el('span'), btn('Tamam', '', () => { close(); go(W.step); })); box.append(a);
        });
      });
      c.append(cust);
      c.onclick = () => { p.sel = !p.sel; c.classList.toggle('on', p.sel); };
      g.append(c);
    });
    b.append(g);
  };
  VIEW.packs = async (b) => {
    b.append(H('Kaynak paketi ve shader', 'Beğendiklerini seç; seçtiğin sürümlere kurulur. Shader\'lar Iris ile çalışır.'));
    const mc = [...W.versions][0] || '1.21.11';
    const grid = (title, type, set) => {
      const wrap = el('div'); wrap.append(txt('div', 'rw-sub', title)); const g = el('div', 'wiz-grid four'); wrap.append(g);
      const facets = type === 'shader' ? [['project_type:shader'], ['categories:iris'], ['versions:' + mc]] : [['project_type:resourcepack'], ['versions:' + mc]];
      fetch(MR + '/search?limit=8&index=downloads&facets=' + encodeURIComponent(JSON.stringify(facets))).then(r => r.json()).then(d => {
        (d.hits || []).forEach(h => { const im = el('img', 'wiz-pack-img'); im.src = h.gallery && h.gallery[0] || h.icon_url || ''; im.alt = ''; g.append(choice(h.title, (h.description || '').slice(0, 70), set.has(h.project_id), (c) => { set.has(h.project_id) ? set.delete(h.project_id) : set.add(h.project_id); c.classList.toggle('on'); }, im)); });
        if (!(d.hits || []).length) g.append(txt('p', 'muted', 'Öneri bulunamadı.'));
      }).catch(() => g.append(txt('p', 'muted', 'Modrinth\'e bağlanılamadı.')));
      return wrap;
    };
    if (W.tier === 'weak') b.append(txt('p', 'warn-text', 'Bilgisayarın zayıf görünüyor; shader\'lar FPS\'i çok düşürebilir.'));
    b.append(grid('Shaderlar', 'shader', W.shaders), grid('Kaynak paketleri', 'resourcepack', W.packs));
  };
  VIEW.perf = (b) => {
    const T = { strong: ['Güçlü bilgisayar', 'Shader ve yüksek ayarlar rahat çalışır.'], mid: ['Orta seviye bilgisayar', 'Performans modlarıyla akıcı oynarsın.'], weak: ['Zayıf bilgisayar', 'Performans modları ve düşük ayarlar önerilir.'] };
    b.append(H('Performans', 'Bilgisayarına baktık: ' + W.total + ' GB RAM, ' + (dev.cpus || '?') + ' çekirdek' + (sug.cpu ? ' (' + sug.cpu.trim() + ')' : '') + '.'));
    const g = el('div', 'wiz-grid three');
    Object.entries(T).forEach(([k, [l, s]]) => g.append(choice(l + (k === sug.tier ? ' · senin' : ''), s, W.tier === k, () => { W.tier = k; W.javaPreset = k === 'strong' ? 'performance' : k === 'weak' ? 'low' : 'balanced'; go(W.step); })));
    const rv = txt('b', 'rv', W.ram + ' GB'); const r = el('input'); r.type = 'range'; r.min = 2; r.max = Math.max(4, Math.floor(W.total * 0.75)); r.value = W.ram; r.oninput = () => { W.ram = Number(r.value); rv.textContent = r.value + ' GB'; };
    const rr = el('div', 'inline'); rr.append(r, rv);
    b.append(g, txt('div', 'rw-sub', 'Minecraft\'a ayrılacak RAM (önerilen: ' + sug.ram + ' GB)'), rr);
  };
  VIEW.import = async (b) => {
    b.append(H('Başka launcher\'dan aktar', 'İstersen diğer launcher\'lardaki profillerini (modlar, dünyalar, ayarlar) buraya kopyalayabilirsin. Sadece sen izin verirsen ve sadece launcher klasörlerine bakılır.'));
    const g = el('div', 'wiz-col'); b.append(g);
    if (!W.importList) {
      g.append(txt('p', 'muted', 'Bakılacak yerler: Minecraft Launcher, TLauncher, CurseForge, Modrinth App, Prism ve MultiMC klasörleri.'));
      const sc = txt('button', 'mr-btn', 'Profillerimi bul'); g.append(sc);
      sc.onclick = async () => { sc.disabled = true; sc.textContent = 'Aranıyor…'; W.importList = await api.tool('importScan').catch(() => []); go(W.step); };
      return;
    }
    g.innerHTML = '';
    const ok = W.importList.filter(x => x.loader !== 'other');
    if (!ok.length) { g.append(txt('p', 'muted', 'Aktarılabilecek profil bulunamadı.')); return; }
    ok.forEach((it, i) => g.append(choice(it.name, it.source + ' · ' + (it.mc || 'sürüm bilinmiyor') + ' · ' + it.mods + ' mod · ' + it.worlds + ' dünya', W.imports.has(i), (c) => { W.imports.has(i) ? W.imports.delete(i) : W.imports.add(i); c.classList.toggle('on'); })));
    W.importOk = ok;
  };
  VIEW.extras = (b) => {
    b.append(H('Son dokunuşlar'));
    const g = el('div', 'wiz-col');
    g.append(toggle('Masaüstü bildirimleri (mesaj, RC, arkadaşlık istekleri)', W.desktopNotify, v => W.desktopNotify = v));
    g.append(toggle('Oyun açılmadan önce dünyaları otomatik yedekle', W.autoBackup, v => W.autoBackup = v));
    g.append(txt('p', 'muted small', 'Discord\'da ne oynadığını göstermek istersen "Sosyal" mod setindeki CraftPresence modu oyun içinden Discord durumunu ayarlar.'));
    b.append(g);
  };
  VIEW.install = (b) => {
    const chosen = W.presets.filter(p => p.sel);
    const mods = [...new Set(chosen.flatMap(p => p.mods.filter(m => !p.off.has(m))))];
    const vers = opts.onlyPresets ? [] : [...W.versions];
    b.append(H(opts.onlyPresets ? 'Uygula' : 'Özet', opts.onlyPresets ? 'Seçtiğin setler profile kurulacak.' : 'Her şey hazır. "Kur"a basınca aşağıdakiler kurulacak.'));
    const sum = el('ul', 'wiz-sum');
    if (!opts.onlyPresets) sum.append(txt('li', '', 'Tema: ' + THEMES.find(t => t[0] === W.theme)[1] + ' · RAM: ' + W.ram + ' GB · Java: ' + ({ performance: 'Performans', balanced: 'Dengeli', low: 'Düşük RAM' })[W.javaPreset]));
    if (vers.length) sum.append(txt('li', '', 'Profiller: ' + vers.map(v => 'Fabric ' + v).join(', ')));
    sum.append(txt('li', '', 'Mod setleri: ' + (chosen.map(p => p.name).join(', ') || 'yok') + (mods.length ? ' (' + mods.length + ' mod)' : '')));
    if (W.shaders.size || W.packs.size) sum.append(txt('li', '', W.shaders.size + ' shader, ' + W.packs.size + ' kaynak paketi'));
    if (W.imports.size) sum.append(txt('li', '', W.imports.size + ' profil içe aktarılacak'));
    b.append(sum);
    const prog = el('div', 'wiz-prog hidden'); const bar = el('div', 'q-bar'); const fill = el('i'); bar.append(fill); const pt = txt('p', 'muted', ''); const log = el('div', 'wiz-log'); prog.append(bar, pt, log);
    const go2 = btn(opts.onlyPresets ? 'Uygula' : 'Kur', 'big', async () => {
      go2.disabled = true; back.classList.add('hidden'); prog.classList.remove('hidden');
      const jobs = [];
      const mcFallback = vers[0] || (R.selectedProfile || {}).mc || '1.21.11';
      if (!opts.onlyPresets) (W.importOk || []).forEach((it, i) => { if (W.imports.has(i)) jobs.push(['import', it]); });
      let targets = [];
      if (opts.onlyPresets) targets = [W.profile];
      for (const v of vers) jobs.push(['profile', v]);
      const total = () => jobs.length;
      let done = 0;
      const step = (t) => { done++; fill.style.width = Math.round(done / Math.max(1, total()) * 100) + '%'; pt.textContent = t; };
      const line = (t, bad) => { const d = txt('div', bad ? 'bad' : '', t); log.append(d); log.scrollTop = log.scrollHeight; };
      // önce profiller
      for (const [k, v] of jobs.slice()) {
        if (k === 'import') { try { R.setStore(await api.tool('importRun', v, mcFallback)); line('✓ ' + v.name + ' aktarıldı'); } catch (e) { line('✗ ' + v.name + ': ' + e.message, true); } step('İçe aktarılıyor'); }
        if (k === 'profile') {
          let p = R.profiles.find(x => x.loader === 'fabric' && x.mc === v && !x.pack);
          if (!p) { try { const st = await api.profileCreate({ name: 'Fabric ' + v, loader: 'fabric', mc: v, color: W.accent }); R.setStore(st); p = R.profiles.find(x => x.id === st.selected); line('✓ Fabric ' + v + ' profili oluşturuldu'); } catch (e) { line('✗ Fabric ' + v + ': ' + e.message, true); } }
          step('Profiller hazırlanıyor'); if (p) targets.push(p.id);
        }
      }
      // sonra içerik
      const content = []; targets.forEach(t => { mods.forEach(m => content.push([t, m, 'mod'])); W.shaders.forEach(m => content.push([t, m, 'shader'])); W.packs.forEach(m => content.push([t, m, 'resourcepack'])); });
      jobs.push(...content.map(c => ['content', c]));
      for (const [t, m, type] of content) {
        const p = R.profiles.find(x => x.id === t);
        try { await api.modInstall(m, t, type); line('✓ ' + m + ' → ' + (p ? p.name : t)); } catch (e) { line('– ' + m + ': ' + (/fetch failed|ENOTFOUND/.test(e.message) ? 'İnternete bağlanılamadı' : e.message), true); }
        step('İçerik kuruluyor: ' + (done + 1) + '/' + total());
      }
      if (!opts.onlyPresets) {
        const jp = { performance: '-XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=50 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC -XX:+AlwaysPreTouch -XX:G1NewSizePercent=30 -XX:G1MaxNewSizePercent=40 -XX:G1HeapRegionSize=8M -XX:G1ReservePercent=20', balanced: '-XX:+UseG1GC -XX:+ParallelRefProcEnabled -XX:MaxGCPauseMillis=200 -XX:+UnlockExperimentalVMOptions -XX:+DisableExplicitGC', low: '-XX:+UseSerialGC -XX:+UseStringDeduplication -Xss1M' }[W.javaPreset];
        R.setStore(await api.settings({ onboarded: true, lang: W.lang, theme: W.theme, accent: W.accent, homeVideo: W.homeVideo, animations: W.animations, ram: W.ram, javaPreset: W.javaPreset, jvmArgs: jp, desktopNotify: W.desktopNotify, autoBackup: W.autoBackup }));
        if (targets[0]) { await api.select(targets[0]).catch(() => {}); R.selectProfile && R.selectProfile(targets[0]); }
      }
      fill.style.width = '100%'; pt.textContent = 'Tamamlandı!';
      R.emit('mods-changed'); R.applyLang && R.applyLang();
      const fin = btn(opts.onlyPresets ? 'Kapat' : 'Oyna!', 'big', () => { finish(false); if (!opts.onlyPresets) R.showPage('home'); });
      go2.replaceWith(fin);
    });
    b.append(go2, prog);
  };

  async function finish(skipped) {
    if (!opts.rerun && !opts.onlyPresets && skipped) R.setStore(await api.settings({ onboarded: true }));
    if (skipped) R.applyTheme && R.applyTheme();
    ov.classList.remove('in'); setTimeout(() => ov.remove(), 400); W = null;
  }
  go(0);
};
R.on('ready', () => { if (!R.store.settings.onboarded) setTimeout(() => R.openWizard({}), 1100); });

// =============== DİL (basit sözlük çevirisi) ===============
const EN = {
  'Ana Sayfa': 'Home', 'Kütüphane': 'Library', 'Modlar': 'Mods', 'Sunucular': 'Servers', 'Kozmetik': 'Cosmetics', 'Ödüller': 'Rewards', 'Arkadaşlar': 'Friends', 'Sohbet': 'Chat', 'Admin Paneli': 'Admin Panel', 'Ayarlar': 'Settings',
  'Oyunu Başlat': 'Play', 'Haberler': 'News', 'Son Oynananlar': 'Recently Played', 'Tümünü Gör': 'See all', 'Mağaza': 'Store', 'Giriş yap': 'Log in', 'Çevrimdışı': 'Offline', 'Çevrimiçi': 'Online',
  'Yeni profil': 'New profile', 'Yeni profil oluştur': 'Create new profile', 'İçe aktar': 'Import', 'Ekran görüntüleri': 'Screenshots', 'Profil ara...': 'Search profiles...', 'Oyna': 'Play', 'İçerik': 'Content', 'Dünyalar': 'Worlds', 'Araçlar': 'Tools', 'Profil ayarları': 'Profile settings',
  'Keşfet': 'Discover', 'Kaynak paketleri': 'Resource packs', 'Shaderlar': 'Shaders', 'Mod paketleri': 'Modpacks', 'Yükle': 'Install', 'Yüklü': 'Installed', 'Kaldır': 'Remove', 'Kategoriler': 'Categories', 'Temizle': 'Clear', 'Ortam': 'Environment', 'İstemci': 'Client', 'Sunucu': 'Server', 'Diğer': 'Other', 'Açık kaynak': 'Open source',
  'Sırala:': 'Sort:', 'İlgililik': 'Relevance', 'İndirme': 'Downloads', 'Takipçi': 'Followers', 'En yeni': 'Newest', 'Son güncellenen': 'Updated',
  'Görevler': 'Quests', 'Bugün': 'Today', 'Bu hafta': 'This week', 'Liderlik tablosu': 'Leaderboard', 'Kod kullan': 'Redeem code', 'Kullan': 'Redeem', 'İsim rengi': 'Name color', 'Başarımlar': 'Achievements', 'Etkinlikler': 'Events', 'Ödülü al': 'Claim',
  'Gelen istekler': 'Incoming requests', 'Gönderilen istekler': 'Sent requests', 'Arkadaşların': 'Your friends', 'İstek gönder': 'Send request', 'Grup': 'Group', 'Aktivite': 'Activity', 'Takaslar': 'Trades',
  'Kanallar': 'Channels', 'Özel mesajlar': 'Direct messages', 'Bildirimler': 'Notifications', 'Tümünü okundu say': 'Mark all read',
  'Java': 'Java', 'Bellek': 'Memory', 'Oyun penceresi': 'Game window', 'Launcher': 'Launcher', 'Görünüm': 'Appearance', 'Tema': 'Theme', 'Vurgu rengi': 'Accent color', 'Güvenlik': 'Security', 'Kurulum ve bakım': 'Setup & maintenance', 'Oyun ve bildirimler': 'Game & notifications',
  'Doğrudan katıl': 'Join', 'Sunucu ekle': 'Add server', 'Yenile': 'Refresh', 'Kopyala': 'Copy', 'Kapat': 'Close', 'Vazgeç': 'Cancel', 'Kaydet': 'Save', 'Gönder': 'Send', 'Sil': 'Delete', 'Hazır': 'Ready',
  'Gardırop': 'Wardrobe', 'Sahip olduklarım': 'Owned', 'Pelerin': 'Cape', 'Kanat': 'Wings', 'Şapka': 'Hat', 'Aura': 'Aura', 'Kozmetikler': 'Cosmetics', 'Satın al': 'Buy', 'Tak': 'Equip', 'Çıkar': 'Unequip',
  'Profil oluştur': 'Create profile', 'Profili aç': 'Open profile', 'Profil klasörünü aç': 'Open profile folder', 'Başlatılıyor...': 'Launching...', 'Oyun açık': 'Game running'
};
const REV = {}; Object.entries(EN).forEach(([k, v]) => REV[v] = k);
let obs = null;
function translateNode(root, dict) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: (n) => n.parentElement && n.parentElement.closest('.msg-text,.chat-log,.news-text,#newsTitle,input,textarea,.np-text') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  let n; while ((n = w.nextNode())) { const t = n.nodeValue.trim(); if (t && dict[t]) n.nodeValue = n.nodeValue.replace(t, dict[t]); }
  root.querySelectorAll && root.querySelectorAll('[placeholder]').forEach(i => { const t = i.getAttribute('placeholder'); if (dict[t]) i.setAttribute('placeholder', dict[t]); });
}
R.applyLang = () => {
  const en = (R.store && R.store.settings.lang) === 'en';
  document.documentElement.lang = en ? 'en' : 'tr';
  translateNode(document.body, en ? EN : REV);
  if (obs) { obs.disconnect(); obs = null; }
  if (en) { obs = new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) translateNode(n, EN); else if (n.nodeType === 3 && EN[n.nodeValue.trim()]) n.nodeValue = EN[n.nodeValue.trim()]; }))); obs.observe(document.body, { childList: true, subtree: true }); }
};
R.on('ready', () => { if (R.store.settings.lang === 'en') R.applyLang(); });
})();
