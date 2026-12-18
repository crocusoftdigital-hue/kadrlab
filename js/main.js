// KadrLab — sadə axın: 1) kameranın yeri  2) o yerdən şəkillər  3) kamera görüntüsü
import { PanoView } from './scene.js?v=4';
import { alignPhotos } from './solver.js?v=4';
import { loadPhoto } from './editor.js?v=4';
import { pinSvg } from './map.js?v=4';
import { IDEAS, LENSES, ASPECTS } from './shots.js?v=4';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

class App {
  constructor() {
    this.st = {
      spot: null, pin: null,
      views: { left: null, center: null, right: null },
      cam: { yaw: 0, pitch: 0, roll: 0, lens: 24 },
      aspect: 1.7778, idea: null, shots: [],
    };
    this.vf = $('#vf');
    this.view = new PanoView($('#gl'));
    this.dirty = true;
    this.bind();
    this.renderControls();
    new ResizeObserver(() => this.resize()).observe(this.vf);
    this.resize();
    requestAnimationFrame(() => this.loop());
  }

  // ---------- 1: kameranın yeri ----------
  async setSpot(file) {
    try {
      this.st.spot = await loadPhoto(file, 'Kameranın yeri');
      this.st.pin = null;
      this.renderSpot();
    } catch { this.toast('Şəkil açılmadı (HEIC olarsa JPEG seç)'); }
  }
  renderSpot() {
    const { spot, pin } = this.st;
    $('.drop-empty').hidden = !!spot;
    $('#spot-view').hidden = !spot;
    $('#spot-hint').hidden = !spot || !!pin;
    if (spot) { $('#spot-img').src = spot.url; $('#spot-pin').innerHTML = pinSvg(pin); }
    const mini = $('#spot-mini');
    mini.hidden = !(spot && pin && this.st.views.center);
    if (!mini.hidden) mini.innerHTML = `<img src="${spot.url}" alt="">${pinSvg(pin)}`;
    this.updateTop();
  }

  // ---------- 2: o yerdən şəkillər ----------
  async setView(slot, file) {
    const el = $(`.slot[data-slot="${slot}"]`);
    el.classList.add('busy');
    try {
      const ph = await loadPhoto(file, slot);
      this.st.views[slot] = ph;
      if (slot === 'center') this.st.cam = { ...this.st.cam, yaw: 0, pitch: 0 };
      await this.align();
      if (slot === 'center' && innerWidth < 960) setTimeout(() => $('#step3').scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    } catch (e) { console.error(e); this.toast('Şəkil açılmadı (HEIC olarsa JPEG seç)'); }
    el.classList.remove('busy');
    this.renderSlots();
  }

  async align() {
    const v = this.st.views, msg = [];
    await new Promise((r) => setTimeout(r, 30));
    for (const [slot, dir] of [['left', 1], ['right', -1]]) {
      const ph = v[slot];
      if (!ph) continue;
      if (!v.center) { ph.yaw = dir * 50 * Math.PI / 180; ph.pitch = 0; continue; }
      const r = alignPhotos(v.center.canvas, ph.canvas, dir);
      ph.yaw = r.yaw; ph.pitch = r.pitch;
      msg.push(r.ok ? `✓ ${slot === 'left' ? 'Sol' : 'Sağ'} şəkil birləşdirildi` : `⚠ ${slot === 'left' ? 'Sol' : 'Sağ'} şəkil tam uyğunlaşmadı — düz şəkillə ortaq hissə olsun`);
    }
    $('#stitch-msg').textContent = msg.join(' · ');
    this.updateScene();
  }

  updateScene() {
    const v = this.st.views;
    const list = [];
    if (v.left) list.push({ ...v.left, main: false });
    if (v.right) list.push({ ...v.right, main: false });
    if (v.center) list.push({ ...v.center, main: true, yaw: 0, pitch: 0 });
    this.view.setPhotos(v.center ? list : []);
    const has = !!v.center;
    $('#vf-empty').hidden = has;
    $('#btn-snap').hidden = !has;
    $('#drag-hint').hidden = !has;
    this.renderSpot();
    this.dirty = true;
  }

  renderSlots() {
    $$('.slot').forEach((el) => {
      const ph = this.st.views[el.dataset.slot];
      el.classList.toggle('has', !!ph);
      el.style.backgroundImage = ph ? `url(${ph.url})` : '';
      el.querySelector('.x')?.remove();
      if (ph) {
        const x = document.createElement('button');
        x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', 'Sil');
        x.onclick = (e) => { e.preventDefault(); e.stopPropagation(); this.st.views[el.dataset.slot] = null; this.renderSlots(); this.align(); };
        el.appendChild(x);
      }
    });
    this.updateTop();
  }

  updateTop() {
    const s = this.st;
    $('#btn-reset').hidden = !(s.spot || s.views.center || s.views.left || s.views.right);
  }

  // ---------- 3: kamera ----------
  setCam(p, ideaTitle) {
    const c = this.st.cam;
    Object.assign(c, p);
    const b = this.view.bounds();
    c.lens = clamp(c.lens, 12, 135);
    c.yaw = clamp(c.yaw, b.y0, b.y1);
    c.pitch = clamp(c.pitch, b.p0, b.p1);
    if (ideaTitle !== undefined) this.st.idea = ideaTitle;
    this.renderControls();
    this.dirty = true;
  }

  renderControls() {
    const c = this.st.cam;
    $('#lenses').innerHTML = LENSES.map((l) => `<button data-l="${l}" class="${Math.abs(c.lens - l) < 0.5 ? 'on' : ''}">${l}<small>mm</small></button>`).join('');
    $('#aspects').innerHTML = ASPECTS.map((a) => `<button data-a="${a.v}" class="${Math.abs(this.st.aspect - a.v) < 0.01 ? 'on' : ''}">${a.t}</button>`).join('');
    $('#ideas').innerHTML = IDEAS.map((s, i) => `<button data-i="${i}" class="${this.st.idea === s.title ? 'on' : ''}"><span>${s.icon}</span>${s.title}</button>`).join('');
    $$('#lenses button').forEach((b) => (b.onclick = () => this.setCam({ lens: +b.dataset.l }, null)));
    $$('#aspects button').forEach((b) => (b.onclick = () => { this.st.aspect = +b.dataset.a; this.st.idea = null; this.resize(); this.renderControls(); }));
    $$('#ideas button').forEach((b) => (b.onclick = () => {
      const s = IDEAS[+b.dataset.i];
      this.st.aspect = s.aspect;
      this.resize();
      this.setCam({ lens: s.lens, pitch: s.pitch, roll: s.roll }, s.title);
    }));
  }

  bind() {
    $('#inp-spot').onchange = (e) => { const f = e.target.files[0]; if (f) this.setSpot(f); e.target.value = ''; };
    $('#spot-del').onclick = (e) => { e.stopPropagation(); this.st.spot = null; this.st.pin = null; this.renderSpot(); };
    $('#spot-view').addEventListener('click', (e) => {
      if (e.target.closest('.x')) return;
      const r = $('#spot-img').getBoundingClientRect();
      this.st.pin = { u: clamp((e.clientX - r.left) / r.width, 0, 1), v: clamp((e.clientY - r.top) / r.height, 0, 1) };
      this.renderSpot();
      if (!this.st.views.center) this.toast('Yaxşı! İndi o nöqtədə dayanıb 2-ci addımdakı şəkilləri çək');
    });
    $$('.slot input').forEach((inp) => (inp.onchange = (e) => {
      const f = e.target.files[0];
      if (f) this.setView(inp.closest('.slot').dataset.slot, f);
      e.target.value = '';
    }));
    $('#btn-snap').onclick = () => this.snapshot();
    $('#btn-demo').onclick = () => this.loadDemo();
    $('#btn-reset').onclick = () => this.reset();
    $('#btn-dl-all').onclick = () => this.st.shots.forEach((s, i) => download(s.url, `kadr-${i + 1}.jpg`));

    // sürüşdürmə = kadrı yönəltmək, iki barmaq = zoom
    const gl = $('#gl'), pts = new Map();
    let last = null, pinch = null;
    gl.addEventListener('pointerdown', (e) => {
      gl.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); last = [e.clientX, e.clientY];
      if (pts.size === 2) pinch = { d: dist(pts), lens: this.st.cam.lens };
    });
    gl.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2 && pinch) { this.setCam({ lens: pinch.lens * dist(pts) / pinch.d }, null); return; }
      if (pts.size !== 1 || !last) return;
      const k = (this.view.camera.fov / this.vf.clientHeight);
      this.setCam({ yaw: this.st.cam.yaw + (e.clientX - last[0]) * k, pitch: this.st.cam.pitch + (e.clientY - last[1]) * k });
      last = [e.clientX, e.clientY];
    });
    const end = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; last = pts.size ? [...pts.values()][0] : null; };
    gl.addEventListener('pointerup', end); gl.addEventListener('pointercancel', end);
    gl.addEventListener('wheel', (e) => { e.preventDefault(); this.setCam({ lens: this.st.cam.lens * Math.exp(-e.deltaY * 0.0012) }, null); }, { passive: false });
  }

  // ---------- render ----------
  frameRect() {
    const r = this.vf.getBoundingClientRect(), a = this.st.aspect, ca = r.width / r.height;
    let w, h;
    if (a > ca) { w = r.width; h = r.width / a; } else { h = r.height; w = r.height * a; }
    return { x: (r.width - w) / 2, y: (r.height - h) / 2, w, h, cw: r.width, ch: r.height };
  }

  resize() {
    this.vf.classList.toggle('portrait', this.st.aspect < 1);
    const r = this.vf.getBoundingClientRect();
    if (r.width < 10) return;
    this.view.resize(Math.round(r.width), Math.round(r.height));
    const f = this.frameRect();
    const set = (s, x, y, w, h) => Object.assign($(s).style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    set('.m-top', 0, 0, f.cw, f.y); set('.m-bot', 0, f.y + f.h, f.cw, f.ch - f.y - f.h);
    set('.m-left', 0, f.y, f.x, f.h); set('.m-right', f.x + f.w, f.y, f.cw - f.x - f.w, f.h);
    set('#frame', f.x, f.y, f.w, f.h);
    $('#frame').classList.toggle('narrow', f.w < 300);
    this.dirty = true;
  }

  draw() {
    const r = this.vf.getBoundingClientRect();
    this.view.setView(this.st.cam, this.st.aspect, r.width, r.height);
    this.view.render();
  }

  loop() {
    requestAnimationFrame(() => this.loop());
    if (!this.dirty) return;
    this.dirty = false;
    this.draw();
    const c = this.st.cam;
    $('#hud-lens').textContent = `${Math.round(c.lens)}mm · ${ASPECTS.find((a) => Math.abs(a.v - this.st.aspect) < 0.01)?.t || ''}`;
    $('#hud-name').textContent = this.st.idea || 'KADR';
    const r = this.vf.getBoundingClientRect();
    const cov = this.st.views.center ? this.view.coverage(this.st.aspect, r.width, r.height) : 1;
    $('#hud-warn').hidden = cov > 0.97;
  }

  // ---------- kadr saxla ----------
  snapshot() {
    this.draw();
    const gl = $('#gl'), f = this.frameRect(), s = gl.width / f.cw;
    const w = Math.min(1600, Math.round(f.w * s)), h = Math.round(w * f.h / f.w);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    cv.getContext('2d').drawImage(gl, f.x * s, f.y * s, f.w * s, f.h * s, 0, 0, w, h);
    this.st.shots.push({ url: cv.toDataURL('image/jpeg', 0.92), label: `${this.st.idea || 'Kadr'} · ${Math.round(this.st.cam.lens)}mm` });
    this.vf.animate([{ filter: 'brightness(2)' }, { filter: 'none' }], { duration: 220 });
    this.renderStory();
    this.toast('📸 Kadr saxlandı');
  }

  renderStory() {
    const el = $('#story');
    $('#story-wrap').hidden = !this.st.shots.length;
    el.innerHTML = this.st.shots.map((s, i) => `<div class="shot"><img src="${s.url}" alt=""><button class="dl" data-dl="${i}" aria-label="Yüklə">⬇</button><button class="x" data-x="${i}" aria-label="Sil">×</button><small>${i + 1}. ${s.label}</small></div>`).join('');
    $$('[data-x]', el).forEach((b) => (b.onclick = () => { this.st.shots.splice(+b.dataset.x, 1); this.renderStory(); }));
    $$('[data-dl]', el).forEach((b) => (b.onclick = () => download(this.st.shots[+b.dataset.dl].url, `kadr-${+b.dataset.dl + 1}.jpg`)));
  }

  // ---------- nümunə / sıfırla ----------
  async loadDemo() {
    try {
      const d = await (await fetch('demo/demo.json')).json();
      this.toast('Nümunə yüklənir…');
      this.st.spot = await loadPhoto('demo/' + d.spot, 'Kameranın yeri');
      this.st.pin = d.pin;
      for (const k of ['left', 'center', 'right']) this.st.views[k] = d.views[k] ? await loadPhoto('demo/' + d.views[k], k) : null;
      this.st.cam = { yaw: 0, pitch: 0, roll: 0, lens: 24 };
      this.renderSpot(); this.renderSlots();
      await this.align();
      this.setCam({}, null);
      this.toast('Nümunə hazırdır — obyektivləri və ideyaları sına');
    } catch (e) { console.error(e); this.toast('Nümunə yüklənmədi'); }
  }

  reset() {
    this.st.spot = null; this.st.pin = null;
    this.st.views = { left: null, center: null, right: null };
    $('#stitch-msg').textContent = '';
    this.renderSpot(); this.renderSlots(); this.updateScene();
    scrollTo({ top: 0, behavior: 'smooth' });
  }

  toast(m) {
    const t = $('#toast'); t.textContent = m; t.hidden = false;
    clearTimeout(this.tt); this.tt = setTimeout(() => (t.hidden = true), 2600);
  }
}

function dist(p) { const [a, b] = [...p.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; }
function download(url, name) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }

window.app = new App();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
