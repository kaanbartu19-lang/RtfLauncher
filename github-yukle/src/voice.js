// Sesli sohbet: ses kanalları, grup sesi ve arkadaş araması.
// Ses doğrudan oyuncular arasında (WebRTC) akar; RTF sunucusu yalnızca bağlantı bilgisini aktarır.
(() => {
const R = window.RTF;
const $ = (s) => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const txt = (tag, cls, t) => { const e = el(tag, cls); e.textContent = t == null ? '' : t; return e; };
const low = (s) => String(s || '').toLowerCase();
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }] };
const IC = {
  mic: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  micOff: '<svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M4 4l16 16"/></svg>',
  head: '<svg viewBox="0 0 24 24"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="7" rx="1.5"/><rect x="17" y="14" width="4" height="7" rx="1.5"/></svg>',
  headOff: '<svg viewBox="0 0 24 24"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="7" rx="1.5"/><rect x="17" y="14" width="4" height="7" rx="1.5"/><path d="M3 3l18 18"/></svg>',
  leave: '<svg viewBox="0 0 24 24"><path d="M3 15c5-5 13-5 18 0l-2.5 2.5-3-1.5v-3a10 10 0 0 0-7 0v3l-3 1.5z"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>',
  spk: '<svg viewBox="0 0 24 24"><path d="M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/></svg>'
};

const V = { room: null, joining: null, calling: null, rooms: {}, channels: [], peers: new Map(), early: new Map(), stream: null, probe: null,
  muted: false, deaf: false, speaking: new Set(), ac: null, ring: null, gateOpen: true };
const settings = () => (R.store && R.store.settings) || {};
const me = () => (R.srv && R.srv.state && R.srv.state.me) || (R.account || {}).name || '';
const online = () => R.srv && R.srv.online;
const send = (o) => online() && R.srv.send(o);
const callRoom = (a, b) => { a = low(a); b = low(b); return 'c:' + (a < b ? a + '|' + b : b + '|' + a); };
const roomName = (id) => {
  if (!id) return '';
  if (id.startsWith('v:')) { const c = V.channels.find(x => 'v:' + x.id === id); return c ? c.name : id.slice(2); }
  if (id.startsWith('g:')) return (R.groupInfo && R.groupInfo.name) || 'Grup';
  if (id.startsWith('c:')) { const o = id.slice(2).split('|').find(x => x !== low(me())); const f = ((R.srv && R.srv.state.friends) || []).find(x => low(x.name) === o); return f ? f.name : o; }
  return id;
};
const members = (id) => V.rooms[id] || [];

// ---------- sesler (dosya yok, WebAudio ile üretilir) ----------
function actx() { if (!V.ac) V.ac = new AudioContext(); if (V.ac.state === 'suspended') V.ac.resume(); return V.ac; }
function tone(freqs, dur = 0.09, vol = 0.07) {
  if (settings().voiceSounds === false) return;
  try { const c = actx(); let t = c.currentTime + 0.01; freqs.forEach(f => { const o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.03); t += dur * 0.85; }); } catch {}
}
const SND = { join: () => tone([523, 784]), leave: () => tone([784, 523]), mute: () => tone([392], 0.07), unmute: () => tone([660], 0.07), peerIn: () => tone([660, 880], 0.07, 0.05), peerOut: () => tone([880, 587], 0.07, 0.05) };
let ringT = null;
const ringStart = () => { ringStop(); const r = () => tone([880, 698, 880, 698], 0.13, 0.06); r(); ringT = setInterval(r, 1700); };
const ringStop = () => { clearInterval(ringT); ringT = null; };

// ---------- mikrofon ----------
async function getMic() {
  const s = settings();
  const a = { echoCancellation: s.voiceEcho !== false, noiseSuppression: s.voiceNoise !== false, autoGainControl: s.voiceAgc !== false, channelCount: 1 };
  if (s.voiceInput) a.deviceId = { exact: s.voiceInput };
  try { return await navigator.mediaDevices.getUserMedia({ audio: a, video: false }); }
  catch (e) { if (s.voiceInput) { delete a.deviceId; return navigator.mediaDevices.getUserMedia({ audio: a, video: false }); } throw e; }
}
const micError = (e) => /NotAllowed|Permission|Security/i.test(e.name || e.message) ? 'Mikrofon izni verilmedi. Windows Ayarlar → Gizlilik → Mikrofon bölümünden izin ver.'
  : /NotFound|Overconstrained|DevicesNotFound/i.test(e.name || '') ? 'Mikrofon bulunamadı. Bir mikrofon tak ya da Ayarlar → Sesli sohbet bölümünden seç.'
  : /NotReadable|TrackStart/i.test(e.name || '') ? 'Mikrofon başka bir uygulama tarafından kullanılıyor.' : 'Mikrofon açılamadı: ' + (e.message || e.name);

// ---------- ses seviyesi / konuşma algılama ----------
const meters = new Map();
function meter(key, stream) {
  try { const c = actx(); const src = c.createMediaStreamSource(stream); const a = c.createAnalyser(); a.fftSize = 512; src.connect(a); meters.set(key, { a, src, buf: new Uint8Array(a.fftSize) }); } catch {}
}
function dropMeter(key) { const m = meters.get(key); if (m) { try { m.src.disconnect(); } catch {} meters.delete(key); } }
function level(m) { m.a.getByteTimeDomainData(m.buf); let s = 0; for (let i = 0; i < m.buf.length; i++) { const x = (m.buf[i] - 128) / 128; s += x * x; } return Math.sqrt(s / m.buf.length); }
const threshold = () => Number(settings().voiceThreshold) || 0.012;
let lastLoud = 0;
setInterval(() => {
  if (!V.room) return;
  const now = new Set(), t = Date.now();
  for (const [n, m] of meters) {
    const lv = level(m);
    if (n === me()) {
      // giriş hassasiyeti: eşiğin altındaki sesler gönderilmez
      if (lv > threshold()) lastLoud = t;
      const open = t - lastLoud < 350;
      if (open !== V.gateOpen) { V.gateOpen = open; applyMic(); }
      if (open && !V.muted && !V.deaf) now.add(low(n));
    } else if (lv > 0.012) now.add(low(n));
  }
  const changed = now.size !== V.speaking.size || [...now].some(x => !V.speaking.has(x));
  V.speaking = now; if (changed) paintSpeaking();
}, 100);
function paintSpeaking() { document.querySelectorAll('[data-vname]').forEach(e => e.classList.toggle('speaking', V.speaking.has(e.dataset.vname))); }

function applyMic() { if (V.stream) V.stream.getAudioTracks().forEach(t => { t.enabled = !V.muted && !V.deaf && V.gateOpen; }); }
function applyOut(p) {
  if (!p.audio) return;
  const vols = settings().voiceVolumes || {};
  p.audio.muted = V.deaf;
  p.audio.volume = Math.max(0, Math.min(1, (vols[low(p.name)] != null ? vols[low(p.name)] : 100) / 100));
  const out = settings().voiceOutput; if (out && p.audio.setSinkId) p.audio.setSinkId(out).catch(() => {});
}

// ---------- eşler ----------
function makePeer(name, initiator) {
  const key = low(name);
  let p = V.peers.get(key); if (p) return p;
  const pc = new RTCPeerConnection(ICE);
  p = { name, pc, audio: null, pending: V.early.get(key) || [], tracks: false };
  V.early.delete(key);
  V.peers.set(key, p);
  pc.onicecandidate = (e) => { if (e.candidate) send({ type: 'voice_signal', to: name, data: { ice: e.candidate.toJSON() } }); };
  pc.ontrack = (e) => {
    const st = e.streams[0] || new MediaStream([e.track]);
    if (!p.audio) { p.audio = new Audio(); p.audio.autoplay = true; }
    p.audio.srcObject = st; applyOut(p); p.audio.play().catch(() => {});
    dropMeter(key); meter(key, st);
  };
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && initiator) { try { pc.restartIce(); } catch {} } paint(); };
  if (initiator) {
    pc.onnegotiationneeded = async () => {
      try { await pc.setLocalDescription(await pc.createOffer()); send({ type: 'voice_signal', to: name, data: { sdp: pc.localDescription.toJSON() } }); } catch (e) { console.warn('ses teklifi', e); }
    };
    addTracks(p);
  }
  return p;
}
function addTracks(p) { if (p.tracks || !V.stream) return; V.stream.getTracks().forEach(t => p.pc.addTrack(t, V.stream)); p.tracks = true; }
function dropPeer(name) {
  const key = low(name), p = V.peers.get(key); if (!p) return;
  try { p.pc.close(); } catch {} if (p.audio) { p.audio.srcObject = null; } dropMeter(key); V.peers.delete(key);
}
async function onSignal(from, data) {
  if (!V.room) return;
  const key = low(from); let p = V.peers.get(key);
  try {
    if (data.sdp) {
      if (data.sdp.type === 'offer') {
        if (!p) p = makePeer(from, false);
        await p.pc.setRemoteDescription(data.sdp);
        addTracks(p);
        await p.pc.setLocalDescription(await p.pc.createAnswer());
        send({ type: 'voice_signal', to: from, data: { sdp: p.pc.localDescription.toJSON() } });
      } else if (p) await p.pc.setRemoteDescription(data.sdp);
      if (p) { const list = p.pending; p.pending = []; for (const c of list) await p.pc.addIceCandidate(c).catch(() => {}); }
    } else if (data.ice) {
      if (p && p.pc.remoteDescription) await p.pc.addIceCandidate(data.ice).catch(() => {});
      else if (p) p.pending.push(data.ice);
      else { const l = V.early.get(key) || []; l.push(data.ice); V.early.set(key, l); }
    }
  } catch (e) { console.warn('ses sinyali', e); }
}

// ---------- katıl / ayrıl ----------
async function join(room) {
  if (!online()) return R.toast('Sunucuya bağlı değilsin.');
  if (V.room === room || V.joining === room) return;
  if (V.room || V.joining) leave(true);
  V.joining = room; paint();
  try { V.stream = await getMic(); } catch (e) { V.joining = null; paint(); return R.toast(micError(e)); }
  if (V.joining !== room) { V.stream.getTracks().forEach(t => t.stop()); V.stream = null; return; }
  V.probe = V.stream.clone(); V.probe.getTracks().forEach(t => { t.enabled = true; });
  meter(me(), V.probe);
  V.gateOpen = true; applyMic();
  send({ type: 'voice_join', room, muted: V.muted, deaf: V.deaf });
}
function cleanup() {
  [...V.peers.keys()].forEach(dropPeer); V.early.clear();
  dropMeter(me());
  if (V.stream) V.stream.getTracks().forEach(t => t.stop());
  if (V.probe) V.probe.getTracks().forEach(t => t.stop());
  V.stream = V.probe = null; V.speaking.clear();
  if (R.api && R.api.voiceHotkeys) R.api.voiceHotkeys(false);
}
function leave(silent) {
  const was = V.room || V.joining;
  if (was) send({ type: 'voice_leave' });
  cleanup(); V.room = V.joining = V.calling = null;
  if (was && !silent) SND.leave();
  paint();
}
function setMuted(v) {
  V.muted = v; if (!v && V.deaf) V.deaf = false;
  applyMic(); V.peers.forEach(applyOut);
  if (V.room) { send({ type: 'voice_flags', muted: V.muted, deaf: V.deaf }); (v ? SND.mute : SND.unmute)(); }
  paint();
}
function setDeaf(v) {
  V.deaf = v; applyMic(); V.peers.forEach(applyOut);
  if (V.room) { send({ type: 'voice_flags', muted: V.muted, deaf: V.deaf }); (v ? SND.mute : SND.unmute)(); }
  paint();
}
function callFriend(name) {
  if (!online()) return R.toast('Sunucuya bağlı değilsin.');
  const room = callRoom(me(), name);
  send({ type: 'voice_call', to: name });
  V.calling = name; join(room);
}

// ---------- sunucu mesajları ----------
let ringBox = null;
R.on('voice-msg', (m) => {
  switch (m.type) {
    case 'voice_state': {
      const prev = V.room ? members(V.room).map(x => low(x.name)) : null;
      V.rooms = m.rooms || {}; V.channels = m.channels || [];
      if (V.room && !m.me) { cleanup(); V.room = null; }
      if (V.room && prev) {
        const now = members(V.room).map(x => low(x.name));
        if (now.some(n => !prev.includes(n) && n !== low(me()))) SND.peerIn();
        if (V.calling && now.length > 1) V.calling = null;
      }
      paint(); break;
    }
    case 'voice_joined':
      V.room = m.room; V.joining = null;
      if (settings().voiceHotkeys !== false && R.api.voiceHotkeys) R.api.voiceHotkeys(true);
      (m.peers || []).forEach(n => makePeer(n, true));
      SND.join(); paint(); break;
    case 'voice_peer_left': dropPeer(m.name); SND.peerOut(); paint(); break;
    case 'voice_signal': onSignal(m.from, m.data); break;
    case 'voice_ended': if (V.room === m.room) { leave(true); SND.leave(); R.toast('Arama sona erdi.'); } break;
    case 'voice_declined': if (V.calling && low(V.calling) === low(m.name)) { leave(true); R.toast(m.name + ' aramayı reddetti.'); } break;
    case 'voice_missed': if (V.calling && low(V.calling) === low(m.name)) { leave(true); R.toast(m.name + ' cevap vermedi.'); } break;
    case 'voice_ring': incoming(m); break;
    case 'voice_ring_cancel': if (ringBox && ringBox.room === m.room) { ringBox.close(); } break;
  }
});
function incoming(m) {
  if (V.room === m.room) return;
  if (ringBox) ringBox.close();
  ringStart();
  if (document.hidden || !document.hasFocus()) { try { new Notification('Gelen arama', { body: m.from + ' seni arıyor', silent: true }); } catch {} }
  const box = el('div', 'call-pop');
  box.append(R.head ? R.head(m.from) : el('div'), (() => { const t = el('div', 'cp-text'); t.append(txt('b', '', m.from), txt('span', '', 'seni arıyor…')); return t; })());
  const no = el('button', 'cp-btn no', IC.leave); no.title = 'Reddet';
  const yes = el('button', 'cp-btn yes', IC.phone); yes.title = 'Kabul et';
  box.append(no, yes); document.body.append(box);
  const close = () => { ringStop(); box.remove(); if (ringBox && ringBox.box === box) ringBox = null; clearTimeout(tm); };
  const tm = setTimeout(close, 31000);
  ringBox = { box, room: m.room, close };
  no.onclick = () => { send({ type: 'voice_decline', from: m.from }); close(); };
  yes.onclick = () => { close(); join(m.room); R.emit('open-channel', 'voice:' + m.room); };
}
R.on('srv-state', () => { if (!online() && (V.room || V.joining)) { cleanup(); V.room = V.joining = V.calling = null; paint(); } });
R.on('account', () => leave(true));
if (R.api && R.api.on) R.api.on('voice-hotkey', (k) => { if (!V.room) return; if (k === 'mute') setMuted(!V.muted); if (k === 'deaf') setDeaf(!V.deaf); });

// ---------- arayüz ----------
function memberRow(x, small) {
  const r = el('div', 'vm' + (small ? ' sm' : ''));
  r.dataset.vname = low(x.name);
  r.append(R.head ? R.head(x.name) : el('div'));
  r.append(txt('span', 'vm-name', x.name));
  if (x.deaf) r.append(el('i', 'vm-flag', IC.headOff)); else if (x.muted) r.append(el('i', 'vm-flag', IC.micOff));
  if (low(x.name) !== low(me())) r.oncontextmenu = (e) => { e.preventDefault(); volumePop(x.name, e.clientX, e.clientY); };
  if (V.speaking.has(low(x.name))) r.classList.add('speaking');
  return r;
}
function volumePop(name, x, y) {
  document.querySelectorAll('.vol-pop').forEach(e => e.remove());
  const vols = settings().voiceVolumes || {}; const cur = vols[low(name)] != null ? vols[low(name)] : 100;
  const p = el('div', 'vol-pop'); p.style.left = Math.min(x, innerWidth - 230) + 'px'; p.style.top = Math.min(y, innerHeight - 90) + 'px';
  const r = el('input'); r.type = 'range'; r.min = 0; r.max = 100; r.value = cur;
  const v = txt('span', '', cur + '%');
  r.oninput = () => { v.textContent = r.value + '%'; const p2 = V.peers.get(low(name)); if (p2 && p2.audio) p2.audio.volume = r.value / 100; };
  r.onchange = () => R.api.settings({ voiceVolumes: { ...(settings().voiceVolumes || {}), [low(name)]: Number(r.value) } }).then(s => R.setStore(s));
  p.append(txt('b', '', name + ' ses seviyesi'), r, v);
  document.body.append(p);
  setTimeout(() => document.addEventListener('mousedown', function h(e) { if (!p.contains(e.target)) { p.remove(); document.removeEventListener('mousedown', h); } }), 0);
}
// sohbet kanal listesine ses kanalları
R.voiceList = (box, active) => {
  if (!V.channels.length) return;
  box.append(txt('div', 'ch-label', 'Ses kanalları'));
  V.channels.forEach(c => {
    const id = 'v:' + c.id, list = members(id);
    const b = el('button', 'ch vch' + (active === 'voice:' + id ? ' on' : '') + (V.room === id ? ' live' : ''));
    b.append(el('span', 'ch-hash', IC.spk), txt('span', '', c.name));
    if (list.length) b.append(txt('small', 'vch-n', list.length));
    b.onclick = () => { R.emit('open-channel', 'voice:' + id); if (V.room !== id) join(id); };
    box.append(b);
    if (list.length) { const ml = el('div', 'vch-members'); list.forEach(x => ml.append(memberRow(x, true))); box.append(ml); }
  });
};
// kanalın büyük görünümü (sohbet alanında)
R.voiceStage = (box, id) => {
  box.innerHTML = '';
  const st = el('div', 'vstage');
  const list = members(id); const inIt = V.room === id;
  const grid = el('div', 'vs-grid');
  list.forEach(x => {
    const t = el('div', 'vs-tile'); t.dataset.vname = low(x.name);
    if (V.speaking.has(low(x.name))) t.classList.add('speaking');
    const hd = el('div', 'vs-head'); const img = el('img'); img.alt = ''; (R.headSrc ? R.headSrc(x.name, 96) : Promise.resolve('https://mc-heads.net/avatar/' + encodeURIComponent(x.name) + '/96')).then(src => { img.src = src; }); img.onerror = () => img.remove(); hd.append(img);
    t.append(hd, txt('b', '', x.name));
    if (x.deaf || x.muted) t.append(el('i', 'vs-flag', x.deaf ? IC.headOff : IC.micOff));
    if (low(x.name) !== low(me())) t.oncontextmenu = (e) => { e.preventDefault(); volumePop(x.name, e.clientX, e.clientY); };
    grid.append(t);
  });
  if (!list.length) grid.append(el('div', 'vs-empty', 'Kanalda kimse yok.<br>Katıl ve arkadaşlarını çağır.'));
  st.append(grid);
  const bar = el('div', 'vs-bar');
  if (inIt) {
    const m = el('button', 'vs-btn' + (V.muted ? ' off' : ''), V.muted ? IC.micOff : IC.mic); m.title = V.muted ? 'Mikrofonu aç' : 'Mikrofonu kapat'; m.onclick = () => setMuted(!V.muted);
    const d = el('button', 'vs-btn' + (V.deaf ? ' off' : ''), V.deaf ? IC.headOff : IC.head); d.title = V.deaf ? 'Sesi aç' : 'Sesi kapat'; d.onclick = () => setDeaf(!V.deaf);
    const l = el('button', 'vs-btn leave', IC.leave); l.title = 'Ayrıl'; l.onclick = () => leave();
    bar.append(m, d, l);
  } else {
    const j = txt('button', 'mr-btn big', V.joining === id ? 'Bağlanıyor…' : 'Kanala katıl'); j.disabled = V.joining === id; j.onclick = () => join(id);
    bar.append(j);
  }
  st.append(bar, txt('small', 'vs-hint', 'Kısayollar (oyundayken de çalışır): Ctrl+Shift+M mikrofon · Ctrl+Shift+D ses · Sağ tık: kişi ses seviyesi'));
  box.append(st);
};
R.voiceInfo = (id) => ({ name: roomName(id), count: members(id).length, inIt: V.room === id });
R.voice = { join, leave, call: callFriend, callRoom, setMuted, setDeaf, get state() { return V; } };

// sol menüdeki ses paneli
function paint() {
  let p = $('#voicePanel');
  if (!p) { p = el('div', 'voice-panel hidden'); p.id = 'voicePanel'; const uw = document.querySelector('.user-wrap'); uw.parentNode.insertBefore(p, uw); }
  const id = V.room || V.joining;
  p.classList.toggle('hidden', !id);
  if (id) {
    p.innerHTML = '';
    const info = el('button', 'vp-info'); info.title = 'Kanalı aç';
    const status = V.joining ? 'Bağlanıyor…' : V.calling ? 'Aranıyor…' : 'Ses bağlı';
    info.append(txt('b', V.joining || V.calling ? 'wait' : '', status), txt('span', '', (id.startsWith('c:') ? '📞 ' : id.startsWith('g:') ? '👥 ' : '🔊 ') + roomName(id)));
    info.onclick = () => R.emit('open-channel', 'voice:' + id);
    const m = el('button', 'vp-btn' + (V.muted ? ' off' : ''), V.muted ? IC.micOff : IC.mic); m.title = (V.muted ? 'Mikrofonu aç' : 'Mikrofonu kapat') + ' (Ctrl+Shift+M)'; m.onclick = () => setMuted(!V.muted);
    const d = el('button', 'vp-btn' + (V.deaf ? ' off' : ''), V.deaf ? IC.headOff : IC.head); d.title = (V.deaf ? 'Sesi aç' : 'Sesi kapat') + ' (Ctrl+Shift+D)'; d.onclick = () => setDeaf(!V.deaf);
    const l = el('button', 'vp-btn leave', IC.leave); l.title = 'Ayrıl'; l.onclick = () => leave();
    const row = el('div', 'vp-row'); row.append(m, d, l);
    p.append(info, row);
  }
  R.emit('voice-changed');
}
R.on('ready', paint);

// ---------- ayarlar ----------
R.voiceSettings = async (body, { row, sw, save, render }) => {
  const S = settings();
  const c = el('section', 'set-card'); c.append(txt('h2', '', 'Sesli sohbet'));
  let devs = [];
  try { devs = await navigator.mediaDevices.enumerateDevices(); } catch {}
  const sel = (kind, key, label, desc) => {
    const s = el('select'); const o0 = txt('option', '', 'Varsayılan'); o0.value = ''; s.append(o0);
    devs.filter(d => d.kind === kind && d.deviceId !== 'default' && d.deviceId !== 'communications').forEach((d, i) => { const o = txt('option', '', d.label || (kind === 'audioinput' ? 'Mikrofon ' : 'Hoparlör ') + (i + 1)); o.value = d.deviceId; s.append(o); });
    s.value = S[key] || ''; s.onchange = async () => { await save({ [key]: s.value }); if (key === 'voiceOutput') V.peers.forEach(applyOut); if (key === 'voiceInput' && V.room) { const r = V.room; leave(true); setTimeout(() => join(r), 200); } };
    c.append(row(label, desc, s));
  };
  sel('audioinput', 'voiceInput', 'Mikrofon', null);
  sel('audiooutput', 'voiceOutput', 'Hoparlör / kulaklık', null);
  // mikrofon testi + hassasiyet
  const test = el('div', 'mic-test');
  const bar = el('div', 'mt-bar'); const fill = el('i'); const mark = el('b'); bar.append(fill, mark);
  const thr = el('input'); thr.type = 'range'; thr.min = 3; thr.max = 120; thr.value = Math.round((Number(S.voiceThreshold) || 0.012) * 1000);
  const place = () => { mark.style.left = Math.min(100, thr.value / 1.2) + '%'; };
  place(); thr.oninput = place; thr.onchange = () => save({ voiceThreshold: thr.value / 1000 });
  const tb = txt('button', 'mr-btn ghost', 'Mikrofonu test et'); let ts = null, ti = null, tm = null;
  const stop = () => { clearInterval(ti); if (ts) ts.getTracks().forEach(t => t.stop()); ts = null; if (tm) { try { tm.src.disconnect(); } catch {} } tm = null; fill.style.width = '0'; tb.textContent = 'Mikrofonu test et'; };
  tb.onclick = async () => {
    if (ts) return stop();
    try { ts = await getMic(); } catch (e) { return R.toast(micError(e)); }
    const cx = actx(); const src = cx.createMediaStreamSource(ts); const a = cx.createAnalyser(); a.fftSize = 512; src.connect(a); tm = { a, src, buf: new Uint8Array(512) };
    tb.textContent = 'Testi durdur';
    ti = setInterval(() => { if (!document.body.contains(bar)) return stop(); const lv = level(tm); fill.style.width = Math.min(100, lv * 1000 / 1.2) + '%'; fill.classList.toggle('hot', lv * 1000 > thr.value); }, 60);
  };
  test.append(bar, thr, tb);
  c.append(row('Giriş hassasiyeti', 'Konuş ve çubuğu izle. Beyaz çizginin altındaki sesler (klavye, fan) gönderilmez.', test));
  c.append(row('Gürültü engelleme', 'Arka plandaki sabit gürültüyü azaltır.', sw(S.voiceNoise !== false, (v) => save({ voiceNoise: v }))));
  c.append(row('Yankı engelleme', 'Hoparlörden gelen sesin mikrofona geri dönmesini önler.', sw(S.voiceEcho !== false, (v) => save({ voiceEcho: v }))));
  c.append(row('Otomatik ses seviyesi', 'Sesini otomatik olarak dengeler.', sw(S.voiceAgc !== false, (v) => save({ voiceAgc: v }))));
  c.append(row('Bildirim sesleri', 'Katılma, ayrılma ve sessize alma sesleri.', sw(S.voiceSounds !== false, (v) => save({ voiceSounds: v }))));
  c.append(row('Kısayollar', 'Ctrl+Shift+M mikrofon · Ctrl+Shift+D ses. Sadece bir ses kanalındayken etkin olur, oyundayken de çalışır.', sw(S.voiceHotkeys !== false, (v) => { save({ voiceHotkeys: v }); if (V.room && R.api.voiceHotkeys) R.api.voiceHotkeys(v); })));
  body.append(c);
};
})();
