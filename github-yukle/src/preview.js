// 3D karakter önizlemesi (Essential gardırobu tarzı)
// skinview3d (MIT) + şapka katmanı birleştirme + 2D aura parçacıkları
(() => {
const R = window.RTF;
const SV = window.skinview3d;

function loadImg(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
}
// 64x32 eski skin → 64x64 (Minecraft 1.8 dönüşümü: sol kol/bacak, sağdakinin her yüzü aynalanarak)
function toModernSkin(img) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const legacy = img.height === img.width / 2;
  const sc = img.width / 64;
  g.drawImage(img, 0, 0, img.width, img.height, 0, 0, 64, legacy ? 32 : 64);
  // ikinci katmanlar (şapka, ceket, kol ve bacak kılıfları) hiç saydam piksel içermiyorsa
  // geçersizdir (bazı dönüştürülmüş skinlerde siyahla dolu gelir): temizle
  const overlays = legacy ? [[32, 0, 32, 16]] : [[32, 0, 32, 16], [16, 32, 24, 16], [40, 32, 16, 16], [48, 48, 16, 16], [0, 32, 16, 16], [0, 48, 16, 16]];
  overlays.forEach(([x, y, w, h]) => { if (!hasTransparency(g, x, y, w, h)) g.clearRect(x, y, w, h); });
  if (legacy) {
    const copy = (sx, sy, w, h, dx, dy) => {
      g.save(); g.translate(dx + w, dy); g.scale(-1, 1);
      g.drawImage(c, sx, sy, w, h, 0, 0, w, h);
      g.restore();
    };
    // bacak
    copy(4, 16, 4, 4, 20, 48); copy(8, 16, 4, 4, 24, 48);
    copy(0, 20, 4, 12, 24, 52); copy(4, 20, 4, 12, 20, 52); copy(8, 20, 4, 12, 16, 52); copy(12, 20, 4, 12, 28, 52);
    // kol
    copy(44, 16, 4, 4, 36, 48); copy(48, 16, 4, 4, 40, 48);
    copy(40, 20, 4, 12, 40, 52); copy(44, 20, 4, 12, 36, 52); copy(48, 20, 4, 12, 32, 52); copy(52, 20, 4, 12, 44, 52);
  }
  return c;
}
function hasTransparency(g, x, y, w, h) {
  const d = g.getImageData(x, y, w, h).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 255) return true;
  return false;
}
function isEmpty(g, x, y, w, h) {
  const d = g.getImageData(x, y, w, h).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 10) return false;
  return true;
}

class Preview {
  constructor(container, opts = {}) {
    this.box = document.createElement('div');
    this.box.className = 'pv';
    this.back = document.createElement('canvas'); this.back.className = 'pv-aura';
    this.front = document.createElement('canvas'); this.front.className = 'pv-aura front';
    this.gl = document.createElement('canvas'); this.gl.className = 'pv-gl';
    this.box.append(this.back, this.gl, this.front);
    container.append(this.box);
    this.w = opts.width || 360; this.h = opts.height || 480;
    this.viewer = new SV.SkinViewer({ canvas: this.gl, width: this.w, height: this.h, zoom: opts.zoom || 0.9, fov: 38, pixelRatio: 'match-device' });
    this.viewer.background = null;
    this.viewer.globalLight.intensity = 3.1;
    this.viewer.cameraLight.intensity = 0.45;
    // Essential gibi hafif yukarıdan bakış
    this.viewer.camera.position.y = this.viewer.camera.position.z * 0.16;
    this.viewer.camera.lookAt(0, 0, 0); this.viewer.controls.update();
    this.viewer.controls.enablePan = false;
    this.viewer.controls.enableZoom = !!opts.zoomable;
    this.viewer.animation = new SV.IdleAnimation();
    this._home = this.viewer.camera.position.clone();
    [this.back, this.front].forEach(c => { c.width = this.w; c.height = this.h; });
    this.baseSkin = null; this.slim = false; this.hat = null; this.aura = null; this.particles = [];
    this._tick = this._tick.bind(this); this.raf = requestAnimationFrame(this._tick);
  }
  async setSkin(src, slim) {
    this.slim = !!slim;
    try { this.baseSkin = toModernSkin(await loadImg(src)); } catch { this.baseSkin = null; }
    await this._applySkin();
  }
  async setHat(src) {
    this.hat = src ? await loadImg(src).catch(() => null) : null;
    await this._applySkin();
  }
  async _applySkin() {
    if (!this.baseSkin) return;
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(this.baseSkin, 0, 0);
    if (this.hat) {
      const t = document.createElement('canvas'); t.width = 64; t.height = 64;
      const tg = t.getContext('2d'); tg.imageSmoothingEnabled = false;
      tg.drawImage(this.hat, 0, 0, 64, this.hat.height * 64 / this.hat.width);
      g.clearRect(32, 0, 32, 16);
      if (!isEmpty(tg, 32, 0, 32, 16)) g.drawImage(t, 32, 0, 32, 16, 32, 0, 32, 16);
      else g.drawImage(t, 0, 0, 32, 16, 32, 0, 32, 16);
    }
    this.viewer.loadSkin(c, { model: this.slim ? 'slim' : 'default' });
  }
  async setBack(src, kind) {
    if (!src) { this.viewer.loadCape(null); return; }
    try { this.viewer.loadCape(await loadImg(src), { backEquipment: kind === 'wings' ? 'elytra' : 'cape' }); } catch {}
  }
  async setAura(aura) {
    this.aura = aura ? { color: aura.color || '#ff7a1a', sprite: aura.img ? await loadImg(aura.img).catch(() => null) : null } : null;
    this.particles = [];
  }
  // açıyı animasyonsuz ayarla
  face(kind) {
    const v = this.viewer;
    if (!this._home) this._home = v.camera.position.clone();
    v.camera.position.copy(this._home); v.controls.target.set(0, 0, 0); v.controls.update();
    this._spin = null;
    v.playerWrapper.rotation.y = kind === 'back' ? Math.PI * 0.86 : -0.5;
  }
  view(kind) {
    // Essential gibi: pelerin/kanatta arkadan 3/4, diğerlerinde önden 3/4
    const v = this.viewer;
    if (!this._home) this._home = v.camera.position.clone();
    v.camera.position.copy(this._home); v.controls.target.set(0, 0, 0); v.controls.update();
    const target = kind === 'back' ? Math.PI * 0.86 : kind === 'side' ? Math.PI / 2 : -0.5;
    this._spin = { from: v.playerWrapper.rotation.y, to: target, t: 0 };
  }
  walk(on) { this.viewer.animation = on ? new SV.WalkingAnimation() : new SV.IdleAnimation(); }
  turn(delta) { const v = this.viewer; this._spin = { from: v.playerWrapper.rotation.y, to: v.playerWrapper.rotation.y + delta, t: 0 }; }
  _tick() {
    this.raf = requestAnimationFrame(this._tick);
    if (this._spin) {
      const s = this._spin; s.t = Math.min(1, s.t + 0.06);
      const e = 1 - Math.pow(1 - s.t, 3);
      this.viewer.playerWrapper.rotation.y = s.from + (s.to - s.from) * e;
      if (s.t >= 1) this._spin = null;
    }
    const bg = this.back.getContext('2d'), fg = this.front.getContext('2d');
    bg.clearRect(0, 0, this.w, this.h); fg.clearRect(0, 0, this.w, this.h);
    if (!this.aura) return;
    const cx = this.w / 2, top = this.h * 0.14, bottom = this.h * 0.9, spread = this.w * 0.2;
    // zemin parıltısı
    const grd = bg.createRadialGradient(cx, this.h * 0.55, 10, cx, this.h * 0.55, this.w * 0.42);
    grd.addColorStop(0, this.aura.color + '55'); grd.addColorStop(1, this.aura.color + '00');
    bg.fillStyle = grd; bg.fillRect(0, 0, this.w, this.h);
    if (this.particles.length < 70 && Math.random() < 0.9) {
      this.particles.push({ x: cx + (Math.random() - 0.5) * spread * 2, y: bottom - Math.random() * 30, vy: -(0.5 + Math.random() * 1.2), vx: (Math.random() - 0.5) * 0.4, life: 0, max: 80 + Math.random() * 80, size: 3 + Math.random() * 5, front: Math.random() < 0.35 });
    }
    this.particles = this.particles.filter(p => p.life < p.max && p.y > top);
    for (const p of this.particles) {
      p.life++; p.x += p.vx + Math.sin((p.life + p.y) / 14) * 0.3; p.y += p.vy;
      const a = Math.sin(Math.PI * p.life / p.max);
      const g = p.front ? fg : bg;
      g.globalAlpha = a * 0.9;
      if (this.aura.sprite) { g.imageSmoothingEnabled = false; g.drawImage(this.aura.sprite, p.x - p.size, p.y - p.size, p.size * 2, p.size * 2); }
      else { g.fillStyle = this.aura.color; g.shadowColor = this.aura.color; g.shadowBlur = 8; g.fillRect(p.x, p.y, p.size * 0.8, p.size * 0.8); g.shadowBlur = 0; }
      g.globalAlpha = 1;
    }
  }
  dispose() { cancelAnimationFrame(this.raf); this.viewer.dispose(); this.box.remove(); }
}

// ---------- küçük resimler ----------
function thumb(item, img, size) {
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  if (item.type === 'aura') {
    const grd = g.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    grd.addColorStop(0, (item.color || '#ff7a1a') + 'ee'); grd.addColorStop(1, (item.color || '#ff7a1a') + '00');
    g.fillStyle = grd; g.fillRect(0, 0, size, size);
    if (img) g.drawImage(img, size * 0.25, size * 0.25, size * 0.5, size * 0.5);
    return c;
  }
  if (!img) return c;
  const s = img.width / 64;
  if (item.type === 'hat') {
    const t = document.createElement('canvas'); t.width = 64; t.height = 64; const tg = t.getContext('2d');
    tg.drawImage(img, 0, 0, 64, img.height * 64 / img.width);
    const ox = isEmpty(tg, 32, 0, 32, 16) ? 8 : 40;
    g.drawImage(t, ox, 8, 8, 8, size * 0.1, size * 0.1, size * 0.8, size * 0.8);
  } else if (item.type === 'wings') {
    g.drawImage(img, 22 * s, 0, 24 * s, 22 * s, size * 0.08, size * 0.1, size * 0.84, size * 0.8);
  } else {
    const h = size * 0.86, w = h * 10 / 16;
    g.drawImage(img, 1 * s, 1 * s, 10 * s, 16 * s, (size - w) / 2, (size - h) / 2, w, h);
  }
  return c;
}

// ---------- manken küçük resimleri (Essential kartları gibi 3D render) ----------
class ThumbRenderer {
  constructor(size) {
    this.size = size;
    this.canvas = document.createElement('canvas');
    this.viewer = new SV.SkinViewer({ canvas: this.canvas, width: size, height: size, preserveDrawingBuffer: true, renderPaused: true, fov: 30 });
    this.viewer.background = null;
    this.viewer.globalLight.intensity = 3.1; this.viewer.cameraLight.intensity = 0.4;
    this.skin = null; this.slim = false;
    this.queue = Promise.resolve(); this.cache = {};
  }
  frame(kind) {
    const v = this.viewer, cam = v.camera, p = v.playerWrapper;
    p.rotation.set(0, 0, 0);
    if (kind === 'back') { p.rotation.y = Math.PI - 0.3; cam.position.set(0, 8, 42); cam.lookAt(0, 4, 0); }
    else if (kind === 'wings') { p.rotation.y = Math.PI - 0.22; cam.position.set(0, 7, 58); cam.lookAt(0, 3, 0); }
    else if (kind === 'head') { p.rotation.y = -0.45; cam.position.set(0, 17, 34); cam.lookAt(0, 11, 0); }
    else { p.rotation.y = -0.4; cam.position.set(0, 4, 74); cam.lookAt(0, 1, 0); }
  }
  setSkin(src, slim) {
    this.skinP = loadImg(src).then(i => { this.skin = toModernSkin(i); this.slim = !!slim; }).catch(() => {});
    this.skinKey = src.length + ':' + src.slice(-40); this.cache = {};
  }
  render(item, imgSrc) {
    const key = item.id + ':' + item.v + ':' + this.skinKey;
    if (this.cache[key]) return Promise.resolve(this.cache[key]);
    const job = this.queue.then(async () => {
      await this.skinP;
      const v = this.viewer;
      const model = { model: this.slim ? 'slim' : 'default' };
      const img = imgSrc ? await loadImg(imgSrc).catch(() => null) : null;
      v.loadCape(null);
      if (item.type === 'hat') {
        const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
        if (this.skin) g.drawImage(this.skin, 0, 0);
        if (img) {
          const t = document.createElement('canvas'); t.width = 64; t.height = 64; const tg = t.getContext('2d'); tg.imageSmoothingEnabled = false;
          tg.drawImage(img, 0, 0, 64, img.height * 64 / img.width);
          if (!isEmpty(tg, 32, 0, 32, 16)) g.drawImage(t, 32, 0, 32, 16, 32, 0, 32, 16); else g.drawImage(t, 0, 0, 32, 16, 32, 0, 32, 16);
        }
        v.loadSkin(c, model);
        this.frame('head');
      } else {
        if (this.skin) v.loadSkin(this.skin, model);
        if ((item.type === 'cape' || item.type === 'wings') && img) v.loadCape(img, { backEquipment: item.type === 'wings' ? 'elytra' : 'cape' });
        this.frame(item.type === 'aura' ? 'full' : item.type === 'wings' ? 'wings' : 'back');
      }
      v.render();
      const out = document.createElement('canvas'); out.width = this.size; out.height = this.size;
      const g = out.getContext('2d');
      if (item.type === 'aura') {
        const col = item.color || '#ff7a1a', S = this.size;
        const grd = g.createRadialGradient(S / 2, S * 0.55, 4, S / 2, S * 0.55, S * 0.45);
        grd.addColorStop(0, col + '66'); grd.addColorStop(1, col + '00'); g.fillStyle = grd; g.fillRect(0, 0, S, S);
        g.drawImage(this.canvas, 0, 0);
        let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
        for (let i = 0; i < 26; i++) {
          const x = S * (0.28 + rnd() * 0.44), y = S * (0.15 + rnd() * 0.75), z = 3 + rnd() * 5;
          g.globalAlpha = 0.5 + rnd() * 0.5;
          if (img) { g.imageSmoothingEnabled = false; g.drawImage(img, x, y, z * 1.6, z * 1.6); }
          else { g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 6; g.fillRect(x, y, z, z); g.shadowBlur = 0; }
        }
        g.globalAlpha = 1;
      } else g.drawImage(this.canvas, 0, 0);
      const url = out.toDataURL('image/png');
      this.cache[key] = url;
      return url;
    });
    this.queue = job.catch(() => {});
    return job;
  }
}
let thumbR = null;
R.cosThumbSkin = (src, slim) => { if (!thumbR) thumbR = new ThumbRenderer(220); thumbR.setSkin(src, slim); };
R.cosRender = (item, imgSrc) => { if (!thumbR) thumbR = new ThumbRenderer(220); if (!thumbR.skinP) thumbR.setSkin('assets/default-skin.png', false); return thumbR.render(item, imgSrc); };

R.Preview = Preview;
R.toModernSkin = toModernSkin;
R.cosThumb = thumb;
R.loadImg = loadImg;
})();
