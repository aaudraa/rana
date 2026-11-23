import { clamp01, smooth, sines, mulberry } from './util.js';
import { makeCamera, project, unproject } from './v3.js';
import { makeButterfly } from './butterfly.js';
import { BIRTHS, T } from './timeline.js';

export const GLASS_DEPTH = 6;
const FOV = 0.75, EMERGE = 2.8, CLOSE = 11;

export function storyCamera(view) {
  return makeCamera({ pos: [0, 1.0, GLASS_DEPTH], target: [0, 0, 0], fovY: FOV, w: view.w, h: view.h, px: view.px });
}

export const holeWorld = cam => unproject(cam, 0.8 * cam.w, 0.42 * cam.h, GLASS_DEPTH);

export function makeFlock(seed) {
  const out = [];
  for (let i = 0; i < 22; i++) {
    const r = mulberry(seed * 131 + i * 7 + 1);
    const size = 0.19 + 0.09 * r();
    const b = makeButterfly(seed * 100 + i, { size, freq: 2.3 + 0.9 * r() });
    b.index = i;
    b.birth = BIRTHS[i];
    b.white = i === 0;
    b.close = i === CLOSE;
    b.home = [0.15 + 0.7 * ((0.5 + i * 0.6180339887) % 1), 0.14 + 0.72 * ((0.3 + i * 0.7548776662) % 1), 4 + 5 * ((0.2 + i * 0.5698402910) % 1)];
    b.wx = sines(seed * 1000 + i * 3 + 1, 3, 0.04, 0.16);
    b.wy = sines(seed * 1000 + i * 3 + 2, 3, 0.05, 0.18);
    b.wz = sines(seed * 1000 + i * 3 + 3, 2, 0.03, 0.1);
    b.openAt = t => smooth(b.birth + 0.05, b.birth + 0.5, t);
    out.push(b);
  }
  return out;
}

function roam(b, t, cam) {
  const [u, v, d] = b.home;
  const H = unproject(cam, u * cam.w, v * cam.h, d);
  const vis = d * Math.tan(FOV / 2), halfW = (vis * cam.w * cam.px) / cam.h;
  return [H[0] + 0.16 * halfW * b.wx(t), H[1] + 0.14 * vis * b.wy(t), H[2] + 0.7 * b.wz(t)];
}

function hermite(p0, v0, p1, v1, u, h) {
  const u2 = u * u, u3 = u2 * u;
  const a = 2 * u3 - 3 * u2 + 1, bb = u3 - 2 * u2 + u, c = -2 * u3 + 3 * u2, d = u3 - u2;
  return [0, 1, 2].map(k => a * p0[k] + bb * h * v0[k] + c * p1[k] + d * h * v1[k]);
}

export function flightPath(b, t, cam) {
  const hole = holeWorld(cam);
  if (t <= b.birth) return hole;
  const tEnd = b.birth + EMERGE;
  let p;
  if (t < tEnd) {
    const p1 = roam(b, tEnd, cam), q = roam(b, tEnd + 0.01, cam);
    const v1 = [(q[0] - p1[0]) / 0.01, (q[1] - p1[1]) / 0.01, (q[2] - p1[2]) / 0.01];
    const dx = p1[0] - hole[0], dy = p1[1] - hole[1], dl = Math.hypot(dx, dy) || 1;
    const v0 = [(dx / dl) * 0.7, (dy / dl) * 0.7 + 0.2, 1.0];
    p = hermite(hole, v0, p1, v1, (t - b.birth) / EMERGE, EMERGE);
  } else p = roam(b, t, cam);
  if (b.close && t > T.closePass[0] && t < T.closePass[1]) {
    const w = Math.pow(Math.sin((Math.PI * (t - T.closePass[0])) / (T.closePass[1] - T.closePass[0])), 2) * 0.9;
    const target = unproject(cam, 0.52 * cam.w, 0.55 * cam.h, 1.7);
    p = [p[0] + (target[0] - p[0]) * w, p[1] + (target[1] - p[1]) * w, p[2] + (target[2] - p[2]) * w];
  }
  return p;
}

export function inFrame(cam, p, margin) {
  const o = [0, 0, 0];
  if (!project(cam, p, o)) return false;
  return o[0] >= margin * cam.w && o[0] <= (1 - margin) * cam.w && o[1] >= margin * cam.h && o[1] <= (1 - margin) * cam.h;
}
