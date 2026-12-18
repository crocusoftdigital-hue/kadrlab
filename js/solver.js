// KadrLab — kamera pozasının riyazi həlli (AI yoxdur).
// Şəkildə işarələnmiş otaq künclərindən və xətlərindən telefonun yerini,
// istiqamətini və (istəyə görə) fokus məsafəsini Levenberg–Marquardt ilə tapır.

export const CORNER_IDS = ['f1', 'f2', 'f3', 'f4', 'c1', 'c2', 'c3', 'c4'];
export const EDGE_IDS = ['f12', 'f23', 'f34', 'f41', 'c12', 'c23', 'c34', 'c41', 'v1', 'v2', 'v3', 'v4'];

export function cornerPos(id, room) {
  const k = +id[1];
  const xz = [[0, 0], [room.W, 0], [room.W, room.D], [0, room.D]][k - 1];
  return [xz[0], id[0] === 'c' ? room.H : 0, xz[1]];
}

export function edgeEnds(id, room) {
  if (id[0] === 'v') {
    const k = id[1];
    return [cornerPos('f' + k, room), cornerPos('c' + k, room)];
  }
  return [cornerPos(id[0] + id[1], room), cornerPos(id[0] + id[2], room)];
}

export function markerLabel(type, id) {
  if (type === 'c') return (id[0] === 'f' ? 'Döşəmə küncü ' : 'Tavan küncü ') + id[1];
  if (id[0] === 'v') return 'Şaquli künc xətti ' + id[1];
  return (id[0] === 'f' ? 'Döşəmə xətti ' : 'Tavan xətti ') + id[1] + '–' + id[2];
}

// Kamera→dünya fırlanması, Euler sırası YXZ (Three.js ilə eyni)
export function rotMat(yaw, pitch, roll) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  // Ry * Rx * Rz
  return [
    cy * cr + sy * sp * sr, -cy * sr + sy * sp * cr, sy * cp,
    cp * sr, cp * cr, -sp,
    -sy * cr + cy * sp * sr, sy * sr + cy * sp * cr, cy * cp,
  ];
}

// 35mm ekvivalent fokus → piksel fokus (diaqonala görə, telefonlarda belədir)
export function focalPx(eqMM, w, h) {
  return Math.hypot(w, h) * eqMM / 43.27;
}
export function eqFromFocalPx(f, w, h) {
  return f * 43.27 / Math.hypot(w, h);
}

function toCam(p, R, C) {
  const dx = p[0] - C[0], dy = p[1] - C[1], dz = p[2] - C[2];
  // R^T * d
  return [
    R[0] * dx + R[3] * dy + R[6] * dz,
    R[1] * dx + R[4] * dy + R[7] * dz,
    R[2] * dx + R[5] * dy + R[8] * dz,
  ];
}

function projCam(pc, f, w, h) {
  const z = -pc[2];
  return [w / 2 + f * pc[0] / z, h / 2 - f * pc[1] / z];
}

export function makeCamera(params, w, h) {
  const [yaw, pitch, roll, cx, cy, cz, logf] = params;
  return { R: rotMat(yaw, pitch, roll), C: [cx, cy, cz], f: Math.exp(logf), w, h, yaw, pitch, roll };
}

// Dünya nöqtəsi → şəkil pikseli (arxadadırsa null)
export function projectPoint(cam, p) {
  const pc = toCam(p, cam.R, cam.C);
  if (pc[2] > -0.02) return null;
  return projCam(pc, cam.f, cam.w, cam.h);
}

// 3D parçanı kameranın önünə kəsib proyeksiya edir
export function projectSegment(cam, a, b) {
  let pa = toCam(a, cam.R, cam.C), pb = toCam(b, cam.R, cam.C);
  const lim = -0.05;
  if (pa[2] > lim && pb[2] > lim) return null;
  if (pa[2] > lim || pb[2] > lim) {
    const t = (lim - pa[2]) / (pb[2] - pa[2]);
    const pm = [pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t, lim];
    if (pa[2] > lim) pa = pm; else pb = pm;
  }
  return [projCam(pa, cam.f, cam.w, cam.h), projCam(pb, cam.f, cam.w, cam.h)];
}

// Şəkildəki pikseldən dünyaya şüa
export function pixelRay(cam, u, v) {
  const d = [(u - cam.w / 2) / cam.f, -(v - cam.h / 2) / cam.f, -1];
  const R = cam.R;
  const dw = [
    R[0] * d[0] + R[1] * d[1] + R[2] * d[2],
    R[3] * d[0] + R[4] * d[1] + R[5] * d[2],
    R[6] * d[0] + R[7] * d[1] + R[8] * d[2],
  ];
  const n = Math.hypot(...dw);
  return { o: cam.C.slice(), d: dw.map((x) => x / n) };
}

function residuals(params, markers, room, w, h, out) {
  const cam = makeCamera(params, w, h);
  const diag = Math.hypot(w, h);
  const BIG = 0.5 * diag;
  let k = 0;
  for (const m of markers) {
    const mu = m.u * w, mv = m.v * h;
    if (m.type === 'c') {
      const p = projectPoint(cam, cornerPos(m.id, room));
      if (!p) { out[k++] = BIG; out[k++] = BIG; continue; }
      out[k++] = p[0] - mu; out[k++] = p[1] - mv;
    } else {
      const [a, b] = edgeEnds(m.id, room);
      const s = projectSegment(cam, a, b);
      if (!s) { out[k++] = BIG; continue; }
      const dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1];
      const L = Math.hypot(dx, dy) || 1e-6;
      out[k++] = ((mu - s[0][0]) * dy - (mv - s[0][1]) * dx) / L;
    }
  }
  return k;
}

function countRes(markers) {
  return markers.reduce((n, m) => n + (m.type === 'c' ? 2 : 1), 0);
}

function solveLinear(A, b, n) {
  // Qauss eliminasiyası (kiçik sistemlər)
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c];
    if (Math.abs(d) < 1e-12) return null;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / d;
      if (f) for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((row, i) => row[n] / row[i]);
}

function lm(p0, free, markers, room, w, h, iters) {
  const m = countRes(markers);
  const r = new Float64Array(m), r2 = new Float64Array(m);
  let p = p0.slice();
  residuals(p, markers, room, w, h, r);
  let cost = r.reduce((s, x) => s + x * x, 0);
  let lambda = 1e-2;
  const n = free.length;
  const J = Array.from({ length: m }, () => new Float64Array(n));
  for (let it = 0; it < iters; it++) {
    for (let j = 0; j < n; j++) {
      const idx = free[j];
      const hstep = 1e-5;
      const pp = p.slice(); pp[idx] += hstep;
      residuals(pp, markers, room, w, h, r2);
      for (let i = 0; i < m; i++) J[i][j] = (r2[i] - r[i]) / hstep;
    }
    const A = Array.from({ length: n }, () => new Array(n).fill(0));
    const g = new Array(n).fill(0);
    for (let i = 0; i < m; i++) {
      const Ji = J[i];
      for (let a = 0; a < n; a++) {
        g[a] += Ji[a] * r[i];
        for (let b = a; b < n; b++) A[a][b] += Ji[a] * Ji[b];
      }
    }
    for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) A[a][b] = A[b][a];
    let improved = false;
    for (let tries = 0; tries < 8; tries++) {
      const Ad = A.map((row, i) => row.map((v, j) => (i === j ? v * (1 + lambda) + 1e-9 : v)));
      const delta = solveLinear(Ad, g.map((x) => -x), n);
      if (!delta) { lambda *= 10; continue; }
      const pn = p.slice();
      for (let j = 0; j < n; j++) pn[free[j]] += delta[j];
      residuals(pn, markers, room, w, h, r2);
      const cn = r2.reduce((s, x) => s + x * x, 0);
      if (cn < cost) {
        p = pn; cost = cn; r.set(r2); lambda = Math.max(lambda / 3, 1e-7); improved = true;
        break;
      }
      lambda *= 10;
    }
    if (!improved) break;
  }
  return { p, cost, m };
}

// Əsas funksiya: photo = {w,h,lens ('auto' | mm), markers:[{type,id,u,v}]}
export function solvePose(photo, room, hint) {
  const { w, h, markers } = photo;
  const nres = countRes(markers);
  const pts3 = [];
  for (const m of markers) {
    if (m.type === 'c') pts3.push(cornerPos(m.id, room)); else pts3.push(...edgeEnds(m.id, room));
  }
  const flat = [0, 2].some((ax) => pts3.every((q) => Math.abs(q[ax] - pts3[0][ax]) < 1e-6));
  // tək divarla fokus etibarlı tapılmır → yalnız ≥2 divar görünəndə avtomatik
  const autoF = photo.lens === 'auto' && nres >= 8 && !flat;
  const eq = photo.lens === 'auto' ? 26 : +photo.lens;
  if (nres < 6) return { ok: false, reason: 'Ən azı 3 künc və ya 6 xətt nöqtəsi lazımdır' };

  // işarələrin 3D mərkəzi — ilkin baxış istiqaməti üçün
  let cx = 0, cy = 0, cz = 0;
  for (const m of markers) {
    let p;
    if (m.type === 'c') p = cornerPos(m.id, room);
    else { const [a, b] = edgeEnds(m.id, room); p = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; }
    cx += p[0]; cy += p[1]; cz += p[2];
  }
  cx /= markers.length; cy /= markers.length; cz /= markers.length;

  const logf = Math.log(focalPx(eq, w, h));
  const camH = Math.min(1.45, room.H * 0.6);
  const starts = [];
  const fr = [0.12, 0.5, 0.88];
  for (const fx of fr) for (const fz of fr) starts.push([fx * room.W, camH, fz * room.D]);
  if (hint) starts.unshift(hint);

  const free6 = [0, 1, 2, 3, 4, 5];
  let best = null;
  for (const s of starts) {
    const yaw = Math.atan2(-(cx - s[0]), -(cz - s[2]));
    const pitch = Math.atan2(cy - s[1], Math.hypot(cx - s[0], cz - s[2]));
    const res = lm([yaw, pitch, 0, s[0], s[1], s[2], logf], free6, markers, room, w, h, 40);
    if (!best || res.cost < best.cost) best = res;
  }
  let fin = lm(best.p, free6, markers, room, w, h, 100);
  if (autoF) {
    const f2 = lm(fin.p, [0, 1, 2, 3, 4, 5, 6], markers, room, w, h, 150);
    const eqNew = eqFromFocalPx(Math.exp(f2.p[6]), w, h);
    if (eqNew > 10 && eqNew < 120) fin = f2;
  }
  const rmsPx = Math.sqrt(fin.cost / fin.m);
  const diag = Math.hypot(w, h);
  const p = fin.p;
  // açıları normallaşdır
  p[0] = Math.atan2(Math.sin(p[0]), Math.cos(p[0]));
  return {
    ok: rmsPx < diag * 0.02,
    params: p,
    rmsPx,
    rmsRel: rmsPx / diag,
    eqLens: eqFromFocalPx(Math.exp(p[6]), w, h),
    reason: rmsPx < diag * 0.02 ? '' : 'Nöqtələr uyğun gəlmir — yerlərini və otaq ölçülərini yoxla',
  };
}

// İşarə şablonları
// Divar k: künclər k və k+1 (içəridən baxanda k solda)
export function wallTemplate(k) {
  const a = k, b = (k % 4) + 1;
  return [
    { type: 'c', id: 'f' + a, u: 0.18, v: 0.78 },
    { type: 'c', id: 'f' + b, u: 0.82, v: 0.78 },
    { type: 'c', id: 'c' + b, u: 0.82, v: 0.2 },
    { type: 'c', id: 'c' + a, u: 0.18, v: 0.2 },
  ];
}
export function edgeId(prefix, a, b) {
  const lo = Math.min(a, b), hi = Math.max(a, b);
  if (lo === 1 && hi === 4) return prefix + '41';
  return prefix + lo + hi;
}
// Künc k: sol divar (k-1,k), sağ divar (k,k+1)
export function cornerTemplate(k) {
  const prev = ((k + 2) % 4) + 1, next = (k % 4) + 1;
  return [
    { type: 'c', id: 'f' + k, u: 0.5, v: 0.74 },
    { type: 'c', id: 'c' + k, u: 0.5, v: 0.2 },
    { type: 'e', id: edgeId('f', prev, k), u: 0.15, v: 0.9 },
    { type: 'e', id: edgeId('c', prev, k), u: 0.15, v: 0.08 },
    { type: 'e', id: edgeId('f', k, next), u: 0.85, v: 0.9 },
    { type: 'e', id: edgeId('c', k, next), u: 0.85, v: 0.08 },
  ];
}
