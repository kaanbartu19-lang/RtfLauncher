// Sunucular sayfası: öne çıkan RTFMC sunucuları + kendi eklediklerin; ping, oyuncu sayısı, MOTD, doğrudan katıl,
// sunucu açılınca bildirim
(() => {
const R = window.RTF;
const { $, el, txt, api } = R;
const btn = (label, cls, fn) => { const b = el('button', 'mr-btn ' + (cls || ''), label); b.onclick = fn; return b; };
const KEY = 'rtf-my-servers';
const mine = () => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };
const saveMine = (l) => { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch {} };
const status = {}; // adres -> son durum
let featured = [];

function list() {
  const f = (R.srv && R.srv.state && R.srv.state.servers) || featured || [];
  return f.map(s => ({ ...s, featured: true })).concat(mine().filter(m => !f.some(x => x.address === m.address)));
}
async function pingAll(notifyChanges) {
  for (const s of list()) {
    const was = status[s.address];
    const r = await api.tool('ping', s.address).catch(() => ({ online: false }));
    status[s.address] = r;
    if (notifyChanges && s.featured && was && !was.online && r.online) {
      R.toast('🟢 ' + s.name + ' sunucusu açıldı!');
      if (document.hidden) api.tool('notify', s.name + ' sunucusu açıldı!');
    }
    if (R.page === 'servers') draw();
  }
}
function draw() {
  const box = $('#srvList'); box.innerHTML = '';
  const all = list();
  $('#srvInfo').textContent = all.length + ' sunucu';
  if (!all.length) { box.append(el('div', 'soc-empty', 'Henüz sunucu yok. "Sunucu ekle" ile ekleyebilirsin.')); return; }
  all.forEach(s => {
    const st = status[s.address];
    const c = el('div', 'srv-card' + (s.featured ? ' feat' : ''));
    const ic = el('div', 'srv-ic'); if (st && st.icon) { const i = el('img'); i.src = st.icon; i.alt = ''; ic.append(i); } else ic.append(txt('span', '', s.name.slice(0, 1).toUpperCase()));
    const t = el('div', 'srv-text');
    const h = el('div', 'srv-title'); h.append(txt('b', '', s.name)); if (s.featured) h.append(txt('span', 'pill ok', 'RTFMC'));
    t.append(h, txt('span', 'muted', s.address + (s.desc ? ' · ' + s.desc : '')));
    if (st && st.motd) t.append(txt('p', 'srv-motd', st.motd));
    const right = el('div', 'srv-right');
    if (!st) right.append(txt('span', 'muted', 'Kontrol ediliyor…'));
    else if (!st.online) right.append(txt('span', 'srv-off', '● Kapalı'));
    else {
      const pl = txt('span', 'srv-on', '● ' + st.players + ' / ' + st.max + ' oyuncu');
      const ms = txt('span', 'muted', st.ms + ' ms' + (st.version ? ' · ' + st.version : ''));
      right.append(pl, ms);
    }
    const acts = el('div', 'srv-acts');
    acts.append(btn('Doğrudan katıl', '', () => R.joinServer(s.address)), btn('Kopyala', 'ghost sm', () => { navigator.clipboard.writeText(s.address); R.toast('Adres kopyalandı.'); }));
    if (!s.featured) acts.append(btn('Kaldır', 'red sm', () => { saveMine(mine().filter(x => x.address !== s.address)); draw(); }));
    right.append(acts);
    c.append(ic, t, right); box.append(c);
  });
}
$('#srvRefresh').onclick = () => { Object.keys(status).forEach(k => delete status[k]); draw(); pingAll(false); };
$('#srvAdd').onclick = () => R.modal((box, close) => {
  box.append(txt('h2', '', 'Sunucu ekle'));
  const n = el('input'); n.placeholder = 'Sunucu adı'; n.maxLength = 30;
  const a = el('input'); a.placeholder = 'Adres (ör: play.example.com)'; a.maxLength = 80;
  box.append(n, a);
  const r = el('div', 'modal-actions'); r.append(btn('Vazgeç', 'ghost', close), btn('Ekle', '', () => { if (!n.value.trim() || !a.value.trim()) return R.toast('Ad ve adres yaz.'); saveMine(mine().concat([{ name: n.value.trim(), address: a.value.trim() }])); close(); draw(); pingAll(false); }));
  box.append(r);
});
R.on('page', (p) => { if (p === 'servers') { draw(); pingAll(false); } });
R.on('srv-state', (s) => { if (s.servers) featured = s.servers; });
// öne çıkan sunucuları arka planda izle (açılınca haber ver)
setInterval(() => { if (!R.playing) pingAll(true); }, 120000);
setTimeout(() => pingAll(false), 8000);
})();
