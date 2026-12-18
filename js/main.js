// KadrLab — əsas tətbiq
import { RoomScene } from './scene.js';
import { PlanMap, PHOTO_COLORS } from './map.js';
import { PhotoEditor } from './editor.js';
import { solvePose } from './solver.js';
import { shotIdeas, MOVES, yawTo } from './shots.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
let uid = 1;

class App {
  constructor() {
    this.state = {
      room: { W: 4, D: 5, H: 2.7 },
      cam: { x: 2, y: 1.5, z: 4.4, yaw: 0, pitch: -2, roll: 0, lens: 24 },
      aspect: 16 / 9,
      photos: [],
      furniture: [],
      selFurn: null,
      shots: [],
      shotName: '',
    };
    this.keys = new Set();
    this.anim = null;
    this.dirty = true;
    this.lastCov = 0;

    this.vf = $('#vf');
    this.scene = new RoomScene($('#gl'));
    this.map = new PlanMap($('#map'), this);
    this.editor = new PhotoEditor(this);
    this.bindUI();
    this.rebuild();
    this.renderIdeas();
    this.renderMoves();
    new ResizeObserver(() => { this.resize(); }).observe(this.vf);
    this.resize();
    requestAnimationFrame((t) => this.loop(t));
  }

  // ---------- vəziyyət ----------
  setCam(p, { name } = {}) {
    const c = this.state.cam, { W, D, H } = this.state.room;
    Object.assign(c, p);
    const m = 0.06;
    c.x = clamp(c.x, m, W - m); c.z = clamp(c.z, m, D - m); c.y = clamp(c.y, 0.08, H - 0.08);
    c.pitch = clamp(c.pitch, -80, 80); c.roll = clamp(c.roll, -45, 45); c.lens = clamp(c.lens, 10, 200);
    c.yaw = ((c.yaw + 540) % 360) - 180;
    if (name !== undefined) this.state.shotName = name;
    this.syncControls();
    this.dirty = true;
  }
  setCamPos(x, z) { this.setCam({ x, z }, { name: '' }); }
  placeCameraLookingAt(x, z, tx, tz) {
    this.setCam({ x, z, yaw: yawTo(x, z, tx, tz), pitch: -2, roll: 0 }, { name: 'Seçilmiş nöqtə' });
  }

  rebuild() {
    this.scene.build(this.state.room, this.state.furniture);
    this.scene.setPhotos(this.state.photos);
    this.setCam({});
    this.renderPhotoList();
    this.renderFurniture();
    $('#empty').style.display = this.state.photos.length ? 'none' : '';
    this.dirty = true;
  }

  // ---------- şəkillər ----------
  async addFiles(files) {
    let first = null;
    for (const f of files) {
      try {
        const ph = await this.loadPhoto(f, f.name.replace(/\.[^.]+$/, ''));
        this.state.photos.push(ph);
        first = first || ph;
      } catch (e) {
        console.error(e);
        this.toast('Bu şəkil açılmadı: ' + f.name + ' (HEIC olarsa JPEG kimi göndər)');
      }
    }
    this.rebuild();
    if (first) this.editor.open(first);
  }

  loadPhoto(src, name) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const max = 2048;
        const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.naturalWidth * s); cv.height = Math.round(img.naturalHeight * s);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        if (typeof src !== 'string') URL.revokeObjectURL(img.src);
        resolve({
          id: uid++, name: name || 'Şəkil', canvas: cv, w: cv.width, h: cv.height,
          url: cv.toDataURL('image/jpeg', 0.9), lens: '26', markers: [], solve: null, hidden: false,
        });
      };
      img.onerror = reject;
      img.src = typeof src === 'string' ? src : URL.createObjectURL(src);
    });
  }

  solvePhoto(ph) {
    if (!ph.markers.length) { ph.solve = null; return; }
    const r = solvePose(ph, this.state.room);
    ph.solve = r.params ? r : null;
    if (!r.params) ph.solve = { ok: false, reason: r.reason };
  }

  onPhotosChanged() {
    this.rebuild();
  }

  renderPhotoList() {
    const el = $('#photo-list');
    el.innerHTML = this.state.photos.map((p, i) => {
      const s = p.solve;
      const status = !p.markers.length ? '<span class="warn">Nöqtələri yerləşdir</span>'
        : p.template ? '<span class="warn">Nöqtələri yerləşdir</span>'
        : s?.ok ? '<span class="ok">✓ Hazırdır</span>'
          : '<span class="warn">⚠ Nöqtələri yoxla</span>';
      void s;
      return `<div class="photo" style="--c:${PHOTO_COLORS[i % PHOTO_COLORS.length]}">
        <img src="${p.url}" alt="" />
        <div class="meta"><b>${i + 1}. ${escapeHtml(p.name)}</b>${status}</div>
        <div class="acts">
          <button data-act="edit" data-i="${i}">✏️ Nöqtələr</button>
          <button data-act="pick" data-i="${i}">📍 Kamera yeri</button>
          <button class="sq" data-act="hide" data-i="${i}" title="${p.hidden ? 'Göstər' : 'Gizlət'}">${p.hidden ? '🙈' : '👁'}</button>
          <button class="sq" data-act="del" data-i="${i}" title="Sil">🗑</button>
        </div></div>`;
    }).join('');
    $$('button', el).forEach((b) => (b.onclick = () => {
      const p = this.state.photos[+b.dataset.i];
      if (b.dataset.act === 'edit') this.editor.open(p);
      if (b.dataset.act === 'pick') this.editor.open(p, true);
      if (b.dataset.act === 'hide') { p.hidden = !p.hidden; this.rebuild(); }
      if (b.dataset.act === 'del') { this.state.photos.splice(+b.dataset.i, 1); this.rebuild(); }
    }));
  }

  // ---------- əşyalar ----------
  addFurniture(name, w, d, h) {
    const c = this.state.cam, yaw = c.yaw * Math.PI / 180;
    const f = {
      id: uid++, name, w, d, h, rot: Math.round(-c.yaw / 90) * 90 % 360,
      x: clamp(c.x - Math.sin(yaw) * 1.8, w / 2, this.state.room.W - w / 2),
      z: clamp(c.z - Math.cos(yaw) * 1.8, d / 2, this.state.room.D - d / 2),
    };
    this.state.furniture.push(f);
    this.state.selFurn = f.id;
    this.rebuild();
  }
  selectFurniture(id) { this.state.selFurn = id; this.renderFurniture(); this.dirty = true; }
  onFurnitureMoved() { this.furnMovedPending = true; this.dirty = true; }
  onMapDragEnd() { if (this.furnMovedPending) { this.furnMovedPending = false; this.rebuild(); } }

  renderFurniture() {
    const el = $('#furn-list');
    if (!this.state.furniture.length) { el.innerHTML = ''; return; }
    el.innerHTML = '<div class="furn-head"><span>Ad</span><span>En</span><span>Dər.</span><span>Hünd.</span><span></span><span></span></div>' +
      this.state.furniture.map((f, i) => `<div class="furn ${f.id === this.state.selFurn ? 'sel' : ''}">
        <b>${escapeHtml(f.name)}</b>
        <input type="number" step="0.05" min="0.1" value="${f.w}" data-i="${i}" data-k="w" />
        <input type="number" step="0.05" min="0.1" value="${f.d}" data-i="${i}" data-k="d" />
        <input type="number" step="0.05" min="0.1" value="${f.h}" data-i="${i}" data-k="h" />
        <button data-rot="${i}" title="90° döndər">⟳</button>
        <button data-del="${i}" title="Sil">🗑</button></div>`).join('');
    $$('input', el).forEach((inp) => (inp.onchange = () => {
      const f = this.state.furniture[+inp.dataset.i];
      f[inp.dataset.k] = clamp(+inp.value || 0.1, 0.05, 10);
      this.rebuild();
    }));
    $$('[data-rot]', el).forEach((b) => (b.onclick = () => { const f = this.state.furniture[+b.dataset.rot]; f.rot = ((f.rot || 0) + 90) % 360; this.rebuild(); }));
    $$('[data-del]', el).forEach((b) => (b.onclick = () => { this.state.furniture.splice(+b.dataset.del, 1); this.rebuild(); }));
  }

  // ---------- UI ----------
  bindUI() {
    const st = this.state;
    $('#inp-photos').onchange = (e) => { this.addFiles([...e.target.files]); e.target.value = ''; };
    for (const k of ['w', 'd', 'h']) {
      $('#room-' + k).onchange = (e) => {
        st.room[k.toUpperCase()] = clamp(+e.target.value || 3, k === 'h' ? 1.8 : 1, 30);
        st.photos.forEach((p) => this.solvePhoto(p));
        this.rebuild();
      };
    }
    $$('#furn-add button').forEach((b) => (b.onclick = () => {
      const [n, w, d, h] = b.dataset.f.split(',');
      this.addFurniture(n, +w, +d, +h);
    }));
    const slider = (id, key, fmt) => {
      const el = $('#c-' + id);
      el.oninput = () => this.setCam({ [key]: +el.value }, { name: '' });
      this.fmt = this.fmt || {}; this.fmt[key] = fmt;
    };
    slider('lens', 'lens', (v) => Math.round(v) + ' mm');
    slider('y', 'y', (v) => v.toFixed(2) + ' m');
    slider('pitch', 'pitch', (v) => v.toFixed(1) + '°');
    slider('roll', 'roll', (v) => v.toFixed(1) + '°');
    slider('yaw', 'yaw', (v) => v.toFixed(0) + '°');
    $$('[data-lens]').forEach((b) => (b.onclick = () => this.setCam({ lens: +b.dataset.lens })));
    $('#c-aspect').onchange = (e) => { st.aspect = +e.target.value; this.resize(); };
    $('#c-grid').onchange = (e) => $('#hud').classList.toggle('nogrid', !e.target.checked);
    $('#c-cov').onchange = () => { this.dirty = true; };
    $('#btn-snap').onclick = () => this.snapshot();
    $('#btn-rec').onclick = () => this.recordMove();
    $('#btn-dl-all').onclick = () => st.shots.forEach((s, i) => download(s.url, `kadr-${i + 1}.jpg`));
    $('#btn-demo').onclick = $('#btn-demo2').onclick = () => this.loadDemo();
    $('#btn-help').onclick = () => { $('#help').hidden = false; };
    $('#help-close').onclick = () => { $('#help').hidden = true; };
    $('#help').onclick = (e) => { if (e.target.id === 'help') $('#help').hidden = true; };
    $('#btn-save').onclick = () => this.saveProject();
    $('#inp-open').onchange = (e) => { const f = e.target.files[0]; if (f) this.openProject(f); e.target.value = ''; };
    $$('#tabs button').forEach((t) => (t.onclick = () => this.showPane(t.dataset.pane)));
    $('#btn-move').onclick = () => this.playMove(this.lastMove || MOVES[0]);

    // klaviatura
    window.addEventListener('keydown', (e) => {
      if (e.target.matches('input, select, textarea') || !$('#editor').hidden) return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'KeyQ', 'KeyE', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) {
        this.keys.add(e.code); e.preventDefault();
      }
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    // d-pad
    $$('#dpad button').forEach((b) => {
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.keys.add(b.dataset.k); b.setPointerCapture(e.pointerId); });
      const up = () => this.keys.delete(b.dataset.k);
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    });

    // ekranda sürüşdürmə = pan/tilt, iki barmaq = zoom
    const gl = $('#gl');
    const pts = new Map();
    let last = null, pinch0 = null;
    gl.addEventListener('pointerdown', (e) => { gl.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); last = [e.clientX, e.clientY]; if (pts.size === 2) pinch0 = { d: pdist(pts), lens: st.cam.lens }; });
    gl.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2 && pinch0) { this.setCam({ lens: pinch0.lens * pdist(pts) / pinch0.d }); return; }
      if (pts.size !== 1 || !last) return;
      const k = 0.12 * (35 / st.cam.lens) ** 0.6;
      this.setCam({ yaw: st.cam.yaw + (e.clientX - last[0]) * k, pitch: st.cam.pitch + (e.clientY - last[1]) * k }, { name: '' });
      last = [e.clientX, e.clientY];
    });
    const end = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch0 = null; last = pts.size ? [...pts.values()][0] : null; };
    gl.addEventListener('pointerup', end); gl.addEventListener('pointercancel', end);
    gl.addEventListener('wheel', (e) => { e.preventDefault(); this.setCam({ lens: st.cam.lens * Math.exp(-e.deltaY * 0.0012) }); }, { passive: false });
  }

  syncControls() {
    const c = this.state.cam;
    for (const k of ['lens', 'y', 'pitch', 'roll', 'yaw']) {
      const el = $('#c-' + k);
      if (document.activeElement !== el) el.value = c[k];
      $('#v-' + k).textContent = this.fmt[k](c[k]);
    }
    $('#c-y').max = this.state.room.H.toFixed(2);
    $$('[data-lens]').forEach((b) => b.classList.toggle('on', Math.abs(+b.dataset.lens - c.lens) < 0.5));
    $('#room-w').value = this.state.room.W; $('#room-d').value = this.state.room.D; $('#room-h').value = this.state.room.H;
  }

  renderIdeas() {
    const all = shotIdeas(this.state.room, this.state.cam);
    const ideas = [...all.here, ...all.best];
    const el = $('#ideas');
    el.innerHTML = ideas.map((s, i) => `<button class="card" data-i="${i}">
      <span class="ic">${s.icon}</span><b>${s.title}</b><em>${s.set.lens}mm${s.set.x !== undefined ? ' · yer dəyişir' : ''}</em></button>`).join('');
    $$('.card', el).forEach((b) => (b.onclick = () => {
      const s = ideas[+b.dataset.i];
      this.stopAnim();
      this.setCam({ ...s.set }, { name: s.title });
      this.toast(s.title + ' — ' + s.desc);
    }));
  }

  showPane(id) {
    $$('#tabs button').forEach((x) => x.classList.toggle('active', x.dataset.pane === id));
    $$('.pane').forEach((p) => p.classList.toggle('active', p.id === 'pane-' + id));
    if (id === 'shot') this.renderIdeas();
    requestAnimationFrame(() => this.map.draw());
  }

  renderMoves() {
    const el = $('#moves');
    el.innerHTML = MOVES.map((m, i) => `<button class="card" data-i="${i}">
      <span class="ic">${m.icon}</span><b>${m.title}</b><em>▶ ${m.dur}s</em></button>`).join('');
    $$('.card', el).forEach((b) => (b.onclick = () => this.playMove(MOVES[+b.dataset.i], b)));
  }

  playMove(m, btn, onDone) {
    this.stopAnim();
    this.lastMove = m;
    const start = { ...this.state.cam };
    this.anim = { m, start, t0: performance.now(), btn, onDone, name: this.state.shotName };
    btn?.classList.add('playing');
    $('#rec').classList.add('on');
  }
  stopAnim(restore = true) {
    const a = this.anim;
    if (!a) return;
    this.anim = null;
    a.btn?.classList.remove('playing');
    if (!this.recording) $('#rec').classList.remove('on');
    if (restore && !$('#c-keep').checked) this.setCam(a.start);
    a.onDone?.();
  }

  // ---------- kadr / video ----------
  frameRect() {
    const r = this.vf.getBoundingClientRect();
    const a = this.state.aspect, ca = r.width / r.height;
    let fw, fh;
    if (a > ca) { fw = r.width; fh = r.width / a; } else { fh = r.height; fw = r.height * a; }
    return { x: (r.width - fw) / 2, y: (r.height - fh) / 2, w: fw, h: fh, cw: r.width, ch: r.height };
  }

  grabFrame(maxW = 1600) {
    const gl = $('#gl');
    const fr = this.frameRect();
    const sx = gl.width / fr.cw;
    const w = Math.min(maxW, Math.round(fr.w * sx));
    const h = Math.round(w * fr.h / fr.w);
    const cv = this.grabCanvas || (this.grabCanvas = document.createElement('canvas'));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    this.renderNow();
    cv.getContext('2d').drawImage(gl, fr.x * sx, fr.y * sx, fr.w * sx, fr.h * sx, 0, 0, w, h);
    return cv;
  }

  snapshot() {
    const cv = this.grabFrame();
    const c = { ...this.state.cam };
    const label = this.state.shotName || 'Kadr';
    this.state.shots.push({ url: cv.toDataURL('image/jpeg', 0.92), cam: c, label });
    this.renderStory();
    this.toast('📸 Kadr saxlandı — 🎬 Kadr bölməsində');
    this.vf.animate([{ filter: 'brightness(2.2)' }, { filter: 'none' }], { duration: 250 });
  }

  renderStory() {
    const el = $('#story');
    if (!this.state.shots.length) { el.innerHTML = '<p class="hint">Saxladığın kadrlar burada görünəcək.</p>'; return; }
    el.innerHTML = this.state.shots.map((s, i) => `<div class="shot">
      <img src="${s.url}" data-i="${i}" alt="" title="Bu kadra qayıt" />
      <button class="dl" data-dl="${i}" title="Yüklə">⬇</button><button class="x" data-x="${i}" title="Sil">×</button>
      <div class="cap"><b>${i + 1}. ${escapeHtml(s.label)}</b><br>${Math.round(s.cam.lens)}mm · h ${s.cam.y.toFixed(2)}m · tilt ${s.cam.pitch.toFixed(0)}°</div></div>`).join('');
    $$('img', el).forEach((im) => (im.onclick = () => { const s = this.state.shots[+im.dataset.i]; this.setCam(s.cam, { name: s.label }); }));
    $$('[data-x]', el).forEach((b) => (b.onclick = () => { this.state.shots.splice(+b.dataset.x, 1); this.renderStory(); }));
    $$('[data-dl]', el).forEach((b) => (b.onclick = () => download(this.state.shots[+b.dataset.dl].url, `kadr-${+b.dataset.dl + 1}.jpg`)));
  }

  recordMove() {
    const m = this.lastMove || MOVES[0];
    if (!window.MediaRecorder) { this.toast('Bu brauzer video yazmağı dəstəkləmir'); return; }
    const cv = this.grabFrame(1280);
    const stream = cv.captureStream(30);
    const types = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'];
    const mime = types.find((t) => MediaRecorder.isTypeSupported(t)) || '';
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8e6 } : undefined);
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: rec.mimeType || 'video/webm' });
      const ext = (rec.mimeType || '').includes('mp4') ? 'mp4' : 'webm';
      download(URL.createObjectURL(blob), `kadrlab-${m.id}.${ext}`);
      this.recording = false;
      $('#rec').classList.remove('on');
      $('#btn-rec').classList.remove('on');
      this.toast('Video yükləndi');
    };
    this.recording = rec;
    $('#btn-rec').classList.add('on');
    this.toast('Yazılır: ' + m.title);
    rec.start();
    this.playMove(m, null, () => setTimeout(() => rec.stop(), 150));
  }

  // ---------- render ----------
  resize() {
    const r = this.vf.getBoundingClientRect();
    this.scene.resize(Math.round(r.width), Math.round(r.height));
    const fr = this.frameRect();
    const set = (el, x, y, w, h) => Object.assign($(el).style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    set('.m-top', 0, 0, fr.cw, fr.y);
    set('.m-bot', 0, fr.y + fr.h, fr.cw, fr.ch - fr.y - fr.h);
    set('.m-left', 0, fr.y, fr.x, fr.h);
    set('.m-right', fr.x + fr.w, fr.y, fr.cw - fr.x - fr.w, fr.h);
    set('#frame', fr.x, fr.y, fr.w, fr.h);
    this.dirty = true;
  }

  renderNow() {
    const r = this.vf.getBoundingClientRect();
    const st = this.state;
    this.scene.setCamera(st.cam, st.aspect, r.width, r.height);
    if (this.scene.material) this.scene.material.uniforms.uCoverage.value = $('#c-cov').checked ? 1 : 0;
    this.scene.render();
  }

  loop(t) {
    requestAnimationFrame((tt) => this.loop(tt));
    const dt = Math.min(0.05, (t - (this.lastT || t)) / 1000);
    this.lastT = t;
    const st = this.state;
    // klaviatura ilə hərəkət
    if (this.keys.size) {
      const c = st.cam, sp = 0.9 * dt, rs = 50 * dt, y = c.yaw * Math.PI / 180;
      let { x, z } = c, cy = c.y, yaw = c.yaw, pitch = c.pitch;
      const f = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
      const s = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
      x += -Math.sin(y) * f * sp + Math.cos(y) * s * sp;
      z += -Math.cos(y) * f * sp - Math.sin(y) * s * sp;
      cy += ((this.keys.has('KeyR') ? 1 : 0) - (this.keys.has('KeyF') ? 1 : 0)) * sp * 0.7;
      yaw += ((this.keys.has('ArrowLeft') || this.keys.has('KeyQ') ? 1 : 0) - (this.keys.has('ArrowRight') || this.keys.has('KeyE') ? 1 : 0)) * rs;
      pitch += ((this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('ArrowDown') ? 1 : 0)) * rs;
      this.setCam({ x, z, y: cy, yaw, pitch }, { name: '' });
    }
    // animasiya
    let tc = 0;
    if (this.anim) {
      const a = this.anim, el = (t - a.t0) / 1000, k = Math.min(1, el / a.m.dur);
      tc = el;
      Object.assign(st.cam, a.m.fn(a.start, k));
      this.setCam({}, { name: a.m.title });
      if (this.recording) this.grabFrame(1280);
      if (k >= 1) this.stopAnim();
    }
    if (!this.dirty && !this.anim) return;
    this.dirty = false;
    this.renderNow();
    this.map.draw();
    this.updateHud(tc);
    if (t - this.lastCov > 350) {
      this.lastCov = t;
      const cov = st.photos.some((p) => p.solve?.ok) ? this.scene.measureCoverage(st.aspect) : 0;
      this.renderNow();
      const el = $('#hud-cov');
      el.textContent = st.photos.length ? `Örtük ${Math.round(cov * 100)}%` : '';
      el.style.color = cov > 0.9 ? '#86efac' : cov > 0.7 ? '#fde68a' : '#fca5a5';
    }
  }

  updateHud(tc) {
    const c = this.state.cam;
    const fps = 25, fr = Math.floor(tc * fps);
    const pad = (n) => String(n).padStart(2, '0');
    $('#tc').textContent = `00:${pad(Math.floor(fr / fps / 60))}:${pad(Math.floor(fr / fps) % 60)}:${pad(fr % fps)}`;
    $('#rec').textContent = this.anim ? '● REC' : '● STBY';
    const fov = 2 * Math.atan(18 / c.lens) * 180 / Math.PI;
    $('#hud-lens').textContent = `${Math.round(c.lens)}mm · ${fov.toFixed(0)}°`;
    $('#hud-pos').textContent = `H ${c.y.toFixed(2)}m · tilt ${c.pitch.toFixed(0)}°`;
    $('#hud-shot').textContent = this.state.shotName || '';
    const hz = $('#horizon');
    hz.style.transform = `rotate(${-c.roll}deg) translateY(${clamp(c.pitch * 2, -80, 80)}px)`;
    hz.classList.toggle('level', Math.abs(c.roll) < 0.6);
  }

  // ---------- layihə ----------
  saveProject() {
    const st = this.state;
    const data = {
      app: 'KadrLab', v: 1, room: st.room, cam: st.cam, aspect: st.aspect, furniture: st.furniture,
      photos: st.photos.map((p) => ({ name: p.name, url: p.url, lens: p.lens, markers: p.markers, hidden: p.hidden, template: p.template })),
    };
    download(URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' })), 'kadrlab-layihe.json');
  }

  async openProject(file) {
    try {
      const data = JSON.parse(await file.text());
      await this.applyProject(data);
      this.toast('Layihə açıldı');
    } catch (e) { console.error(e); this.toast('Fayl açılmadı'); }
  }

  async applyProject(data, base = '') {
    const st = this.state;
    st.room = { ...data.room };
    st.furniture = (data.furniture || []).map((f) => ({ ...f, id: uid++ }));
    st.aspect = data.aspect || 16 / 9;
    $('#c-aspect').value = String(st.aspect);
    st.photos = [];
    for (const p of data.photos) {
      const ph = await this.loadPhoto(p.url.startsWith('data:') ? p.url : base + p.url, p.name);
      ph.lens = p.lens; ph.markers = p.markers; ph.hidden = !!p.hidden; ph.template = !!p.template;
      this.solvePhoto(ph);
      st.photos.push(ph);
    }
    this.rebuild();
    this.resize();
    this.setCam({ ...data.cam }, { name: data.shotName || '' });
  }

  async loadDemo() {
    try {
      const data = await (await fetch('demo/demo.json')).json();
      await this.applyProject(data, 'demo/');
      this.showPane('plan');
      this.toast('Demo otaq yükləndi — plana toxunub kameranı gəzdir');
    } catch (e) { console.error(e); this.toast('Demo yüklənmədi'); }
  }

  toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(this.toastT);
    this.toastT = setTimeout(() => (t.hidden = true), 2600);
  }
}

function pdist(pts) { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; }
function escapeHtml(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function download(url, name) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }

window.app = new App();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
