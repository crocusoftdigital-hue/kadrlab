// KadrLab — şəkil üzərində künc/xətt işarələmə redaktoru
import {
  CORNER_IDS, EDGE_IDS, markerLabel, wallTemplate, cornerTemplate,
  makeCamera, projectSegment, edgeEnds, pixelRay,
} from './solver.js';

const ALL_EDGES = EDGE_IDS;
const $ = (s, r = document) => r.querySelector(s);

export class PhotoEditor {
  constructor(app) {
    this.app = app;
    this.el = $('#editor');
    this.stage = $('#ed-stage');
    this.img = $('#ed-img');
    this.svg = $('#ed-svg');
    this.loupe = $('#ed-loupe');
    this.loupeCtx = this.loupe.getContext('2d');
    this.photo = null;
    this.pickMode = false;
    $('#ed-close').onclick = () => this.close();
    $('#ed-lens').onchange = (e) => { this.photo.lens = e.target.value; this.resolve(); };
    $('#ed-add').onchange = (e) => { if (e.target.value) this.addMarker(e.target.value); e.target.value = ''; };
    $('#ed-pick').onclick = () => { this.pickMode = !this.pickMode; this.updatePickBtn(); };
    $('#ed-clear').onclick = () => { this.photo.markers = []; this.resolve(); };
    this.el.querySelectorAll('[data-wall]').forEach((b) => (b.onclick = () => this.applyTemplate(wallTemplate(+b.dataset.wall))));
    this.el.querySelectorAll('[data-corner]').forEach((b) => (b.onclick = () => this.applyTemplate(cornerTemplate(+b.dataset.corner))));
    this.stage.addEventListener('pointerdown', (e) => this.stageDown(e));
    this.stage.addEventListener('pointermove', (e) => this.stageMove(e));
    this.stage.addEventListener('pointerup', (e) => this.stageUp(e));
    this.stage.addEventListener('pointercancel', (e) => this.stageUp(e));
    new ResizeObserver(() => { if (this.photo) { this.fit(); this.draw(); } }).observe($('#ed-wrap'));
    const sel = $('#ed-add');
    sel.innerHTML = '<option value="">+ Nöqtə əlavə et…</option>' +
      '<optgroup label="Künclər">' + CORNER_IDS.map((id) => `<option value="c:${id}">${markerLabel('c', id)}</option>`).join('') + '</optgroup>' +
      '<optgroup label="Xətt üzərində nöqtə">' + ALL_EDGES.map((id) => `<option value="e:${id}">${markerLabel('e', id)}</option>`).join('') + '</optgroup>';
  }

  open(photo, pick = false) {
    this.photo = photo;
    this.pickMode = pick;
    this.img.src = photo.url;
    $('#ed-title').textContent = photo.name;
    $('#ed-lens').value = photo.lens;
    this.el.hidden = false;
    document.body.classList.add('modal-open');
    this.updatePickBtn();
    requestAnimationFrame(() => { this.fit(); this.draw(); });
  }

  close() {
    this.el.hidden = true;
    document.body.classList.remove('modal-open');
    this.photo = null;
    this.app.onPhotosChanged();
  }

  updatePickBtn() {
    $('#ed-pick').classList.toggle('on', this.pickMode);
    $('#ed-pick').textContent = this.pickMode ? '👆 İndi şəkildə döşəməyə toxun' : '📍 Kamera yerini burda seç';
    $('#ed-hint').textContent = this.pickMode
      ? 'Kamera toxunduğun nöqtəyə qoyulacaq və bu şəklin çəkildiyi tərəfə baxacaq.'
      : '';
  }

  fit() {
    const wrap = $('#ed-wrap').getBoundingClientRect();
    const a = this.photo.w / this.photo.h;
    const W = wrap.width - 20, H = wrap.height - 20;
    let w = W, h = w / a;
    if (h > H) { h = H; w = h * a; }
    this.stage.style.width = w + 'px';
    this.stage.style.height = h + 'px';
    this.svg.setAttribute('viewBox', `0 0 ${this.photo.w} ${this.photo.h}`);
  }

  applyTemplate(t) {
    this.photo.markers = t;
    this.photo.template = true;
    this.resolve();
  }

  addMarker(v) {
    const [type, id] = v.split(':');
    this.photo.markers = this.photo.markers.filter((m) => !(m.type === type && m.id === id));
    this.photo.markers.push({ type, id, u: 0.5, v: 0.5 });
    this.resolve();
  }

  resolve() {
    this.app.solvePhoto(this.photo);
    this.draw();
  }

  uvFromEvent(e) {
    const r = this.stage.getBoundingClientRect();
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))];
  }

  stageDown(e) {
    const t = e.target.closest('[data-mi]');
    if (this.pickMode) {
      const [u, v] = this.uvFromEvent(e);
      this.pickFloor(u, v);
      return;
    }
    if (!t) return;
    e.preventDefault();
    this.stage.setPointerCapture(e.pointerId);
    this.dragIdx = +t.dataset.mi;
    this.loupe.hidden = false;
    this.stageMove(e);
  }

  stageMove(e) {
    if (this.dragIdx == null) return;
    const [u, v] = this.uvFromEvent(e);
    const m = this.photo.markers[this.dragIdx];
    m.u = u; m.v = v;
    this.draw(true);
    this.drawLoupe(e, u, v);
  }

  stageUp() {
    if (this.dragIdx == null) return;
    this.dragIdx = null;
    this.loupe.hidden = true;
    this.photo.template = false;
    this.resolve();
  }

  drawLoupe(e, u, v) {
    const L = this.loupe, ctx = this.loupeCtx, ph = this.photo;
    const r = this.stage.getBoundingClientRect();
    const size = 130;
    L.width = L.height = size;
    let lx = e.clientX - r.left - size / 2, ly = e.clientY - r.top - size - 40;
    if (ly < 0) ly = e.clientY - r.top + 40;
    L.style.left = lx + 'px'; L.style.top = ly + 'px';
    const zoom = 3 * ph.w / r.width;
    const sw = size / 3 * (ph.w / r.width);
    ctx.drawImage(ph.canvas, u * ph.w - sw / 2, v * ph.h - sw / 2, sw, sw, 0, 0, size, size);
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(size / 2, 0); ctx.lineTo(size / 2, size); ctx.moveTo(0, size / 2); ctx.lineTo(size, size / 2); ctx.stroke();
    void zoom;
  }

  pickFloor(u, v) {
    const ph = this.photo;
    if (!ph.solve?.ok) { this.app.toast('Əvvəlcə bu şəkli kalibrlə (nöqtələri yerləşdir)'); return; }
    const cam = makeCamera(ph.solve.params, ph.w, ph.h);
    const ray = pixelRay(cam, u * ph.w, v * ph.h);
    if (ray.d[1] > -0.01) { this.app.toast('Döşəməyə toxun (üfüqdən aşağı)'); return; }
    const t = -ray.o[1] / ray.d[1];
    const x = ray.o[0] + ray.d[0] * t, z = ray.o[2] + ray.d[2] * t;
    this.app.placeCameraLookingAt(x, z, cam.C[0], cam.C[2]);
    this.app.toast('Kamera yerləşdirildi — bu şəklin çəkildiyi tərəfə baxır');
    this.close();
  }

  draw(fast = false) {
    const ph = this.photo; if (!ph) return;
    const sc = ph.w / this.stage.getBoundingClientRect().width;
    const R = (matchMedia('(pointer: coarse)').matches ? 13 : 10) * sc;
    let out = '';
    // kalibrləmədən sonra otağın proyeksiyası
    if (ph.solve?.params && !fast) {
      const cam = makeCamera(ph.solve.params, ph.w, ph.h);
      const col = ph.solve.ok ? '#22c55e' : '#f97316';
      for (const id of ALL_EDGES) {
        const s = projectSegment(cam, ...edgeEnds(id, this.app.state.room));
        if (!s) continue;
        out += `<line x1="${s[0][0]}" y1="${s[0][1]}" x2="${s[1][0]}" y2="${s[1][1]}" stroke="${col}" stroke-width="${2.2 * sc}" stroke-dasharray="${8 * sc} ${5 * sc}" opacity="0.9"/>`;
      }
    }
    ph.markers.forEach((m, i) => {
      const x = m.u * ph.w, y = m.v * ph.h;
      const isC = m.type === 'c';
      const col = isC ? (m.id[0] === 'f' ? '#38bdf8' : '#f472b6') : '#facc15';
      const label = isC ? (m.id[0] === 'f' ? '▼' : '▲') + m.id[1] : (m.id[0] === 'v' ? '│' + m.id[1] : m.id[1] + '–' + m.id[2]);
      const shape = isC
        ? `<circle cx="${x}" cy="${y}" r="${R}" fill="${col}" fill-opacity="0.25" stroke="${col}" stroke-width="${2.5 * sc}"/>
           <circle cx="${x}" cy="${y}" r="${2 * sc}" fill="#fff"/>`
        : `<rect x="${x - R * 0.8}" y="${y - R * 0.8}" width="${R * 1.6}" height="${R * 1.6}" transform="rotate(45 ${x} ${y})" fill="${col}" fill-opacity="0.25" stroke="${col}" stroke-width="${2.5 * sc}"/>
           <circle cx="${x}" cy="${y}" r="${2 * sc}" fill="#fff"/>`;
      out += `<g data-mi="${i}" class="mk">
        <circle cx="${x}" cy="${y}" r="${R * 2.6}" fill="transparent"/>
        ${shape}
        <text x="${x + R * 1.4}" y="${y - R * 1.2}" font-size="${13 * sc}" font-weight="700" fill="#fff" stroke="#000" stroke-width="${3 * sc}" paint-order="stroke">${label}</text>
      </g>`;
    });
    this.svg.innerHTML = out;
    if (fast) return;
    // status
    const st = $('#ed-status');
    $('#ed-choose').hidden = ph.markers.length > 0;
    $('#ed-pick').hidden = !ph.solve?.ok || ph.template;
    if (!ph.markers.length) st.innerHTML = '<b>Bu şəkildə nə görünür?</b> Planındakı nömrələrə görə seç:';
    else if (!ph.solve) st.innerHTML = '⚠️ Nöqtələr kifayət deyil.';
    else if (ph.template) st.innerHTML = '<b>İndi nöqtələri sürüşdür:</b> ● dairələr — künclərə, ◆ romblar — döşəmə/tavan xəttinin üstünə.';
    else if (ph.solve.ok) st.innerHTML = `✅ Hazırdır! Yaşıl xətlər divar sərhədlərinə oturubsa, <b>Hazırdır</b> bas.`;
    else st.innerHTML = `⚠️ ${ph.solve.reason || 'Uyğunlaşmadı'}`;
    st.className = 'ed-status ' + (ph.solve?.ok ? 'ok' : 'warn');
    $('#ed-list').innerHTML = ph.markers.map((m, i) => `<span class="chip ${m.type}">${markerLabel(m.type, m.id)}<button data-del="${i}" title="Sil">×</button></span>`).join('');
    $('#ed-list').querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { ph.markers.splice(+b.dataset.del, 1); this.resolve(); }));
  }
}
