// KadrLab — şəkilləri avtomatik birləşdirmə (AI yoxdur).
// Eyni nöqtədən sola/sağa dönərək çəkilmiş şəkillərin bucaq fərqini
// silindrik proyeksiya + kənar (gradient) korrelyasiyası ilə tapır.

// 35mm ekvivalent fokus → piksel fokus (telefonlarda diaqonala görə)
export function focalPx(eqMM, w, h) {
  return Math.hypot(w, h) * eqMM / 43.27;
}

const DEG = Math.PI / 180;
const STEP = 0.4 * DEG; // silindrik şəbəkənin addımı

// Kiçildilmiş boz rəngli şəkil + Sobel kənar gücü
function edgeMap(canvas, maxW = 360) {
  const s = Math.min(1, maxW / canvas.width);
  const w = Math.round(canvas.width * s), h = Math.round(canvas.height * s);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, w, h);
  const d = ctx.getImageData(0, 0, w, h).data;
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  const e = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    const gx = g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1];
    const gy = g[i + w - 1] + 2 * g[i + w] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - w] - g[i - w + 1];
    e[i] = Math.sqrt(gx * gx + gy * gy);
  }
  return { e, w, h, f: focalPx(26, w, h) };
}

// Şəkli silindrik (bucaq) şəbəkəyə çevirir: sütun = yaw, sətir = pitch
function toCyl(m) {
  const hf = Math.atan(m.w / 2 / m.f), vf = Math.atan(m.h / 2 / m.f);
  const cols = Math.floor(2 * hf / STEP), rows = Math.floor(2 * vf / STEP);
  const out = new Float32Array(cols * rows).fill(NaN);
  for (let r = 0; r < rows; r++) {
    const phi = vf - (r + 0.5) * STEP;
    for (let c = 0; c < cols; c++) {
      const th = -hf + (c + 0.5) * STEP;
      // istiqamət → şəkil pikseli
      const dx = Math.sin(th) * Math.cos(phi), dy = Math.sin(phi), dz = Math.cos(th) * Math.cos(phi);
      const u = m.w / 2 + m.f * dx / dz, v = m.h / 2 - m.f * dy / dz;
      if (u < 1 || v < 1 || u >= m.w - 2 || v >= m.h - 2) continue;
      const x = u | 0, y = v | 0, fx = u - x, fy = v - y, i = y * m.w + x;
      out[r * cols + c] = (m.e[i] * (1 - fx) + m.e[i + 1] * fx) * (1 - fy) + (m.e[i + m.w] * (1 - fx) + m.e[i + m.w + 1] * fx) * fy;
    }
  }
  return { d: out, cols, rows, hf, vf };
}

// side şəklin mərkəzi şəklə görə yaw/pitch fərqini tapır. dir: +1 sol, -1 sağ
export function alignPhotos(centerCanvas, sideCanvas, dir) {
  const A = toCyl(edgeMap(centerCanvas));
  const B = toCyl(edgeMap(sideCanvas));
  const score = (dyaw, dpitch) => {
    // B-nin (c,r) xanası dünyada: yaw = thB + dyaw (sol: müsbət), pitch = phiB + dpitch
    // A-da həmin istiqamət: thA = -(yaw) ... A sütunu: thA = -hfA + (cA+.5)*STEP, dünyada yaw_world = -thA
    const shiftC = Math.round(-dyaw / STEP), shiftR = Math.round(-dpitch / STEP);
    const offC = Math.round((A.hf - B.hf) / STEP), offR = Math.round((A.vf - B.vf) / STEP);
    let n = 0, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0;
    for (let r = 0; r < B.rows; r += 2) {
      const ra = r + offR + shiftR;
      if (ra < 0 || ra >= A.rows) continue;
      for (let c = 0; c < B.cols; c += 2) {
        const ca = c + offC + shiftC;
        if (ca < 0 || ca >= A.cols) continue;
        const a = A.d[ra * A.cols + ca], b = B.d[r * B.cols + c];
        if (a !== a || b !== b) continue;
        n++; sa += a; sb += b; saa += a * a; sbb += b * b; sab += a * b;
      }
    }
    if (n < 400) return -1;
    const cov = sab - sa * sb / n, va = saa - sa * sa / n, vb = sbb - sb * sb / n;
    return cov / Math.sqrt(va * vb + 1e-9);
  };
  let best = { s: -2, y: 0, p: 0 };
  for (let y = 12; y <= 80; y += 1) for (let p = -8; p <= 8; p += 1) {
    const s = score(dir * y * DEG, p * DEG);
    if (s > best.s) best = { s, y, p };
  }
  for (let y = best.y - 1; y <= best.y + 1; y += 0.2) for (let p = best.p - 1; p <= best.p + 1; p += 0.2) {
    const s = score(dir * y * DEG, p * DEG);
    if (s > best.s) best = { s, y, p };
  }
  const ok = best.s > 0.18;
  return { ok, yaw: dir * (ok ? best.y : 50) * DEG, pitch: ok ? best.p * DEG : 0, score: best.s };
}
