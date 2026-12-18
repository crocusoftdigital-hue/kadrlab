// Demo generatoru üçün sadə pinhole proyeksiya (Euler YXZ, Three.js ilə eyni)
export function makeCamera([yaw, pitch, roll, cx, cy, cz, logf], w, h) {
  const c1 = Math.cos(yaw), s1 = Math.sin(yaw), c2 = Math.cos(pitch), s2 = Math.sin(pitch), c3 = Math.cos(roll), s3 = Math.sin(roll);
  const R = [c1 * c3 + s1 * s2 * s3, -c1 * s3 + s1 * s2 * c3, s1 * c2, c2 * s3, c2 * c3, -s2, -s1 * c3 + c1 * s2 * s3, s1 * s3 + c1 * s2 * c3, c1 * c2];
  return { R, C: [cx, cy, cz], f: Math.exp(logf), w, h };
}
export function projectPoint(cam, p) {
  const d = [p[0] - cam.C[0], p[1] - cam.C[1], p[2] - cam.C[2]], R = cam.R;
  const x = R[0] * d[0] + R[3] * d[1] + R[6] * d[2], y = R[1] * d[0] + R[4] * d[1] + R[7] * d[2], z = R[2] * d[0] + R[5] * d[1] + R[8] * d[2];
  if (z > -0.02) return null;
  return [cam.w / 2 + cam.f * x / -z, cam.h / 2 - cam.f * y / -z];
}
