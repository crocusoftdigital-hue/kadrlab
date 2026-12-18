// KadrLab — yuxarıdan görünüş (plan): kamera nöqtəsini seçmək, əşyaları sürüşdürmək
import { makeCamera } from './solver.js';

const PHOTO_COLORS = ['#f59e0b', '#22d3ee', '#a78bfa', '#f472b6', '#34d399', '#fb7185'];
export { PHOTO_COLORS };

export class PlanMap {
  constructor(canvas, app) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.app = app;
    this.drag = null;
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    window.addEventListener('pointerup', () => { if (this.drag) { this.drag = null; this.app.onMapDragEnd(); } });
    new ResizeObserver(() => this.draw()).observe(canvas);
  }

  layout() {
    const { W, D } = this.app.state.room;
    const r = this.cv.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    if (this.cv.width !== Math.round(r.width * dpr)) { this.cv.width = Math.round(r.width * dpr); this.cv.height = Math.round(r.height * dpr); }
    const pad = 34;
    const s = Math.min((r.width - pad * 2) / W, (r.height - pad * 2) / D);
    this.s = s; this.dpr = dpr;
    this.ox = (r.width - W * s) / 2; this.oz = (r.height - D * s) / 2;
  }
  toPx(x, z) { return [this.ox + x * this.s, this.oz + z * this.s]; }
  toWorld(px, pz) { return [(px - this.ox) / this.s, (pz - this.oz) / this.s]; }
  evPos(e) { const r = this.cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  camHandle() {
    const c = this.app.state.cam;
    const yaw = c.yaw * Math.PI / 180;
    const L = 0.75;
    return [c.x - Math.sin(yaw) * L, c.z - Math.cos(yaw) * L];
  }

  down(e) {
    this.layout();
    const [px, pz] = this.evPos(e);
    const st = this.app.state;
    const near = (x, z, r) => { const [a, b] = this.toPx(x, z); return Math.hypot(a - px, b - pz) < r; };
    this.cv.setPointerCapture(e.pointerId);
    const h = this.camHandle();
    if (near(h[0], h[1], 16)) { this.drag = { kind: 'aim' }; return; }
    if (near(st.cam.x, st.cam.z, 18)) { this.drag = { kind: 'cam' }; return; }
    const [wx, wz] = this.toWorld(px, pz);
    for (const f of [...st.furniture].reverse()) {
      const a = -(f.rot || 0) * Math.PI / 180;
      const dx = wx - f.x, dz = wz - f.z;
      const lx = dx * Math.cos(a) - dz * Math.sin(a), lz = dx * Math.sin(a) + dz * Math.cos(a);
      if (Math.abs(lx) < f.w / 2 && Math.abs(lz) < f.d / 2) {
        this.drag = { kind: 'furn', f, offx: dx, offz: dz };
        this.app.selectFurniture(f.id);
        return;
      }
    }
    // boş yerə toxunmaq → kameranı ora qoy
    this.app.setCamPos(wx, wz);
    this.drag = { kind: 'cam' };
  }

  move(e) {
    if (!this.drag) return;
    const [px, pz] = this.evPos(e);
    const [wx, wz] = this.toWorld(px, pz);
    const st = this.app.state;
    if (this.drag.kind === 'cam') this.app.setCamPos(wx, wz);
    else if (this.drag.kind === 'aim') {
      const yaw = Math.atan2(-(wx - st.cam.x), -(wz - st.cam.z)) * 180 / Math.PI;
      this.app.setCam({ yaw });
    } else if (this.drag.kind === 'furn') {
      const f = this.drag.f;
      f.x = Math.min(st.room.W, Math.max(0, wx - this.drag.offx));
      f.z = Math.min(st.room.D, Math.max(0, wz - this.drag.offz));
      this.app.onFurnitureMoved();
    }
  }

  draw() {
    if (this.cv.getBoundingClientRect().width < 20) return;
    this.layout();
    const ctx = this.ctx, st = this.app.state, { W, D } = st.room, s = this.s;
    const r = this.cv.getBoundingClientRect();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, r.width, r.height);

    // şəbəkə (0.5 m)
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = 1;
    for (let x = 0; x <= W + 1e-6; x += 0.5) { const [a, b] = this.toPx(x, 0); ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(a, b + D * s); ctx.stroke(); }
    for (let z = 0; z <= D + 1e-6; z += 0.5) { const [a, b] = this.toPx(0, z); ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(a + W * s, b); ctx.stroke(); }

    // otaq
    const [x0, z0] = this.toPx(0, 0);
    ctx.strokeStyle = '#e5e7eb'; ctx.lineWidth = 3;
    ctx.strokeRect(x0, z0, W * s, D * s);

    // künc nömrələri
    ctx.font = '600 12px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    [[0, 0], [W, 0], [W, D], [0, D]].forEach(([x, z], i) => {
      const [a, b] = this.toPx(x, z);
      const dx = x === 0 ? -14 : 14, dz = z === 0 ? -14 : 14;
      ctx.fillStyle = '#111827'; ctx.beginPath(); ctx.arc(a + dx, b + dz, 10, 0, 7); ctx.fill();
      ctx.strokeStyle = '#9ca3af'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#f9fafb'; ctx.fillText(String(i + 1), a + dx, b + dz + 0.5);
    });
    // ölçülər
    ctx.fillStyle = '#9ca3af'; ctx.font = '11px Inter, system-ui, sans-serif';
    ctx.fillText(W.toFixed(2) + ' m', x0 + W * s / 2, z0 - 12);
    ctx.save(); ctx.translate(x0 - 12, z0 + D * s / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(D.toFixed(2) + ' m', 0, 0); ctx.restore();

    // əşyalar
    for (const f of st.furniture) {
      const [a, b] = this.toPx(f.x, f.z);
      ctx.save(); ctx.translate(a, b); ctx.rotate((f.rot || 0) * Math.PI / 180);
      ctx.fillStyle = f.id === st.selFurn ? 'rgba(250,204,21,0.35)' : 'rgba(148,163,184,0.25)';
      ctx.strokeStyle = f.id === st.selFurn ? '#facc15' : '#94a3b8'; ctx.lineWidth = 1.5;
      ctx.fillRect(-f.w * s / 2, -f.d * s / 2, f.w * s, f.d * s);
      ctx.strokeRect(-f.w * s / 2, -f.d * s / 2, f.w * s, f.d * s);
      ctx.fillStyle = '#e5e7eb'; ctx.font = '10px Inter, system-ui, sans-serif';
      ctx.fillText(f.name, 0, 0);
      ctx.restore();
    }

    // şəkil kameraları
    st.photos.forEach((ph, i) => {
      if (!ph.solve?.ok) return;
      const cam = makeCamera(ph.solve.params, ph.w, ph.h);
      const col = PHOTO_COLORS[i % PHOTO_COLORS.length];
      const half = Math.atan(ph.w / 2 / cam.f);
      this.drawCone(cam.C[0], cam.C[2], cam.yaw, half, 1.1, col, ph.hidden ? 0.05 : 0.14);
      const [a, b] = this.toPx(cam.C[0], cam.C[2]);
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(a, b, 6, 0, 7); ctx.fill();
      ctx.fillStyle = '#0b0d10'; ctx.font = '700 9px Inter, system-ui, sans-serif'; ctx.fillText(String(i + 1), a, b + 0.5);
    });

    // virtual kamera
    const c = st.cam;
    const hf = Math.atan(18 / c.lens);
    this.drawCone(c.x, c.z, c.yaw * Math.PI / 180, hf, 3, '#ef4444', 0.18);
    const [cx, cz] = this.toPx(c.x, c.z);
    const [hx, hz] = this.toPx(...this.camHandle());
    ctx.strokeStyle = '#ef4444'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cz); ctx.lineTo(hx, hz); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx, hz, 7, 0, 7); ctx.fill();
    ctx.strokeStyle = '#ef4444'; ctx.stroke();
    ctx.save(); ctx.translate(cx, cz); ctx.rotate(-c.yaw * Math.PI / 180);
    ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.roundRect(-9, -6, 18, 13, 3); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(-4, -10, 8, 4);
    ctx.restore();
  }

  drawCone(x, z, yaw, half, len, col, alpha) {
    const ctx = this.ctx;
    const [a, b] = this.toPx(x, z);
    const pt = (ang) => this.toPx(x - Math.sin(yaw + ang) * len / Math.cos(half), z - Math.cos(yaw + ang) * len / Math.cos(half));
    const p1 = pt(half), p2 = pt(-half);
    ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(...p1); ctx.lineTo(...p2); ctx.closePath();
    ctx.globalAlpha = alpha; ctx.fillStyle = col; ctx.fill();
    ctx.globalAlpha = 0.9; ctx.strokeStyle = col; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.globalAlpha = 1;
  }
}
