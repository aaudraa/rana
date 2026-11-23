export function eulerMat(yaw, pitch, roll) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(-pitch), sp = Math.sin(-pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  const a00 = cr, a01 = -sr, a10 = cp * sr, a11 = cp * cr, a12 = -sp, a20 = sp * sr, a21 = sp * cr, a22 = cp;
  return new Float32Array([
    cy * a00 + sy * a20, cy * a01 + sy * a21, sy * a22,
    a10, a11, a12,
    -sy * a00 + cy * a20, -sy * a01 + cy * a21, cy * a22,
  ]);
}

export function mulMV(m, v, out) {
  const x = v[0], y = v[1], z = v[2];
  out[0] = m[0] * x + m[1] * y + m[2] * z;
  out[1] = m[3] * x + m[4] * y + m[5] * z;
  out[2] = m[6] * x + m[7] * y + m[8] * z;
  return out;
}

export function makeCamera({ pos, target, fovY, w, h, px = 1, near = 0.05 }) {
  let fx = target[0] - pos[0], fy = target[1] - pos[1], fz = target[2] - pos[2];
  const fl = Math.hypot(fx, fy, fz) || 1;
  fx /= fl; fy /= fl; fz /= fl;
  let rx = -fz, rz = fx;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl; rz /= rl;
  const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
  const focal = (h / 2) / Math.tan(fovY / 2);
  return { pos: pos.slice(), f: [fx, fy, fz], r: [rx, 0, rz], u: [ux, uy, uz], focal, w, h, px, near };
}

export function project(cam, p, out) {
  const dx = p[0] - cam.pos[0], dy = p[1] - cam.pos[1], dz = p[2] - cam.pos[2];
  const z = dx * cam.f[0] + dy * cam.f[1] + dz * cam.f[2];
  if (z < cam.near) return false;
  const x = dx * cam.r[0] + dz * cam.r[2];
  const y = dx * cam.u[0] + dy * cam.u[1] + dz * cam.u[2];
  out[0] = cam.w / 2 + (cam.focal * x) / z / cam.px;
  out[1] = cam.h / 2 - (cam.focal * y) / z;
  out[2] = z;
  return true;
}

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export function norm(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  a[0] /= l; a[1] /= l; a[2] /= l;
  return a;
}

export function unproject(cam, sx, sy, depth) {
  const x = ((sx - cam.w / 2) * cam.px * depth) / cam.focal;
  const y = ((cam.h / 2 - sy) * depth) / cam.focal;
  return [
    cam.pos[0] + cam.f[0] * depth + cam.r[0] * x + cam.u[0] * y,
    cam.pos[1] + cam.f[1] * depth + cam.r[1] * x + cam.u[1] * y,
    cam.pos[2] + cam.f[2] * depth + cam.r[2] * x + cam.u[2] * y,
  ];
}
