import { mulberry, clamp01 } from './util.js';
import { project, unproject } from './v3.js';
import { pointAt, RING_R } from './glass.js';
import { orientId, rampId } from './glyphs.js';
import { gridAdd } from './grid.js';
import { GLASS_DEPTH, holeWorld } from './flock.js';

const SHATTER = 37.0, LIFE = 2.3;

export function buildShards(cr, cam) {
  const aspect = (cam.w * cam.px) / cam.h;
  const uw = aspect < 1 ? 1 : 1 / aspect, uh = aspect < 1 ? aspect : 1;
  const toWorld = ([x, y]) => unproject(cam, (0.8 + x * uw) * cam.w, (0.42 + y * uh) * cam.h, GLASS_DEPTH);
  const order = cr.radials.map((p, i) => [((p.angle % 6.2832) + 6.2832) % 6.2832, i]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
  const hole = holeWorld(cam);
  const r = mulberry(4242);
  const out = [];
  for (let q = 0; q < order.length; q++) {
    const A = cr.radials[order[q]], B = cr.radials[order[(q + 1) % order.length]];
    let da = B.angle - A.angle;
    while (da < 0) da += 6.2832;
    if (da > 2) continue;
    for (let j = 0; j + 1 < RING_R.length; j++) {
      const r0 = RING_R[j], r1 = RING_R[j + 1];
      if (A.final < r1 || B.final < r1) break;
      const corners = [pointAt(A, r0), pointAt(B, r0), pointAt(B, r1), pointAt(A, r1)].map(toWorld);
      const c = [0, 1, 2].map(k => corners.reduce((s, p) => s + p[k], 0) / 4);
      const dx = c[0] - hole[0], dy = c[1] - hole[1], dl = Math.hypot(dx, dy) || 1;
      const sp = (0.5 + 1.1 * r()) / (0.4 + r1 * 2);
      let ax = r() - 0.5, ay = r() - 0.5, az = r() - 0.5;
      const al = Math.hypot(ax, ay, az) || 1;
      out.push({
        c, local: corners.map(p => [p[0] - c[0], p[1] - c[1], p[2] - c[2]]),
        v: [(dx / dl) * sp, (dy / dl) * sp + 0.2, 1.6 + 2.4 * r()],
        axis: [ax / al, ay / al, az / al], spin: 2 + 4 * r(),
        t0: SHATTER + r0 * 0.25, sel: r(),
      });
    }
  }
  return out;
}

function rotate(axis, ang, v) {
  const c = Math.cos(ang), s = Math.sin(ang), [x, y, z] = axis;
  const d = x * v[0] + y * v[1] + z * v[2];
  return [
    v[0] * c + (y * v[2] - z * v[1]) * s + x * d * (1 - c),
    v[1] * c + (z * v[0] - x * v[2]) * s + y * d * (1 - c),
    v[2] * c + (x * v[1] - y * v[0]) * s + z * d * (1 - c),
  ];
}

export function shardAt(s, t) {
  const age = t - s.t0;
  if (age < 0 || age > LIFE) return { visible: false };
  const pos = [s.c[0] + s.v[0] * age, s.c[1] + s.v[1] * age - 0.35 * age * age, s.c[2] + s.v[2] * age];
  if (pos[2] > GLASS_DEPTH - 0.6) return { visible: false };
  const k = 1 - 0.55 * (age / LIFE);
  const corners = s.local.map(p => { const q = rotate(s.axis, s.spin * age, p); return [pos[0] + q[0] * k, pos[1] + q[1] * k, pos[2] + q[2] * k]; });
  return { visible: true, pos, corners, fade: 1 - clamp01((age - LIFE + 0.6) / 0.6) };
}

export function drawShards(grid, view, cam, shards, t, light) {
  const o = [0, 0, 0];
  for (const s of shards) {
    const st = shardAt(s, t);
    if (!st.visible) continue;
    const P = [];
    for (const c of st.corners) { if (!project(cam, c, o)) break; P.push([o[0] / view.SX, o[1] / view.SY]); }
    if (P.length < 4) continue;
    const [a, b, c] = st.corners;
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
    const nl = Math.hypot(...n) || 1;
    n = n.map(v => v / nl);
    const vx = cam.pos[0] - st.pos[0], vy = cam.pos[1] - st.pos[1], vz = cam.pos[2] - st.pos[2], vl = Math.hypot(vx, vy, vz);
    if (n[0] * vx + n[1] * vy + n[2] * vz < 0) n = n.map(v => -v);
    const h = [light[0] + vx / vl, light[1] + vy / vl, light[2] + vz / vl], hl = Math.hypot(...h);
    const glint = Math.pow(Math.max(0, (n[0] * h[0] + n[1] * h[1] + n[2] * h[2]) / hl), 40);
    const edgeB = (0.26 + 0.9 * glint) * st.fade;
    if (glint > 0.6) {
      const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
      const c0 = Math.max(0, Math.floor(Math.min(...xs))), c1 = Math.min(grid.cols - 1, Math.ceil(Math.max(...xs)));
      const r0 = Math.max(0, Math.floor(Math.min(...ys))), r1 = Math.min(grid.rows - 1, Math.ceil(Math.max(...ys)));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        if ((r + c) & 1 || !inside(P, c + 0.5, r + 0.5)) continue;
        const bb = glint * 0.9 * st.fade;
        gridAdd(grid, r * grid.cols + c, rampId(0.35 + 0.5 * glint), 0.85 * bb, 0.94 * bb, bb);
      }
    }
    for (let k = 0; k < 4; k++) {
      const p = P[k], q = P[(k + 1) % 4];
      lineCells(grid, p[0], p[1], q[0], q[1], (view.ax * view.SX) / (view.ay * view.SY), edgeB);
    }
  }
}

function inside(P, x, y) {
  let s = 0;
  for (let k = 0; k < P.length; k++) {
    const a = P[k], b = P[(k + 1) % P.length];
    const cr = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
    if (cr !== 0) { if (s === 0) s = Math.sign(cr); else if (Math.sign(cr) !== s) return false; }
  }
  return true;
}

function lineCells(grid, x0, y0, x1, y1, aspect, b) {
  const dx = x1 - x0, dy = y1 - y0;
  const gi = orientId(Math.atan2(dy, dx * aspect));
  const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 2) + 1;
  for (let s = 0; s <= steps; s++) {
    const c = Math.floor(x0 + (dx * s) / steps), r = Math.floor(y0 + (dy * s) / steps);
    if (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows) continue;
    gridAdd(grid, r * grid.cols + c, gi, 0.8 * b, 0.9 * b, b);
  }
}
