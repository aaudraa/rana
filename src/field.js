import { clamp01, lerp, smooth, smoothU, easeInOut, hash, mulberry } from './util.js';
import { makeCamera, project } from './v3.js';
import { subClear } from './raster.js';
import { resolve } from './cells.js';
import { gid } from './glyphs.js';
import { gridAdd } from './grid.js';
import { poseAt, drawButterfly } from './butterfly.js';
import { trail, drawSparks, LIGHT } from './sparkle.js';
import { flightPath, storyCamera } from './flock.js';
import { drawTulip, CUP_H, CUP_Z, wind } from './tulip.js';
import { T, BAR } from './timeline.js';

export const GROUND = -2.0;
const F_FOV = 0.75, F_RAD = Math.PI / 180;
const CAM_A = { pos: [0, 1, 6], target: [0, 0, 0] };
const CAM_B = { pos: [0, 0.4, 6.6], target: [0, -0.25, 0] };
const DOLLY = [0, -0.25, -1.2];
const BLOOM = 1.6, WHITE_SIZE = 0.46, HEAD_Y = -1.0, WHITE_Y = -0.55;
const DOWNBEAT = 35.69;
const sx = p => p[0] / (CAM_B.pos[2] - p[2]);

const mix3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
export const pushAt = t => easeInOut(clamp01((t - T.pushFrom) / (T.end - T.pushFrom)));

export function fieldCamera(view, t) {
  const e = easeInOut(clamp01((t - T.morph) / 8)), p = pushAt(t);
  const d = [DOLLY[0] * p, DOLLY[1] * p, DOLLY[2] * p];
  const pos = mix3(CAM_A.pos, CAM_B.pos, e), target = mix3(CAM_A.target, CAM_B.target, e);
  return makeCamera({
    pos: [pos[0] + d[0], pos[1] + d[1], pos[2] + d[2]], target: [target[0] + d[0], target[1] + d[1], target[2] + d[2]],
    fovY: F_FOV, w: view.w, h: view.h, px: view.px,
  });
}

const ROW_D = [2.9, 3.5, 4.2, 5.0, 5.9, 6.8, 7.8, 8.9, 10.2, 11.7, 13.5, 15.7, 18.4, 21.7, 25.8, 31];
const WHITE_D = 4.6;

export function makeField(seed, aspect) {
  const r = mulberry(seed * 7919 + 17);
  const tanH = Math.tan(F_FOV / 2) * aspect;
  const hw = z => (CAM_B.pos[2] - z) * tanH;
  const white = { pos: [0, WHITE_Y, CAM_B.pos[2] - WHITE_D], white: true };
  const rows = ROW_D.map((d, k) => [k, d, Math.max(2, (2.1 * d * tanH) / (0.36 + 0.03 * d))]);
  const total = rows.reduce((a, x) => a + x[2], 0), cap = Math.max(1, total / 140);
  const all = [];
  for (const [k, d, n0] of rows) {
    const n = Math.max(2, Math.round(n0 / cap)), z0 = CAM_B.pos[2] - d;
    const shift = (k % 2 ? 0.5 : 0) / n;
    for (let j = 0; j < n; j++) {
      const z = z0 + (r() - 0.5) * 0.25 * (ROW_D[Math.min(k + 1, ROW_D.length - 1)] - ROW_D[Math.max(0, k - 1)]);
      const f = -1 + (2 * j + 1) / n + 2 * shift - shift + (r() - 0.5) * (0.8 / n);
      const x = 1.05 * hw(z) * f;
      if (d < WHITE_D + 0.3 && Math.abs(x) < 0.28) continue;
      all.push({ k, d: CAM_B.pos[2] - z, pos: [x, HEAD_Y + (r() - 0.5) * 0.14, z], size: (0.21 + 0.07 * r()) * BLOOM, yaw: r() * Math.PI * 2, h: r() });
    }
  }
  const cand = all.filter(c => c.d > WHITE_D + 0.3 && c.d < 10.5).sort((a, b) => sx(a.pos) - sx(b.pos));
  const pick = new Set();
  for (let i = 0; i < 21; i++) pick.add(cand[Math.min(cand.length - 1, Math.floor(((i + 0.5) * cand.length) / 21))]);
  const front = [white, ...[...pick].map(c => ({ pos: c.pos, white: false }))];
  const back = all.filter(c => !pick.has(c)).sort((a, b) => a.d - b.d).map((c, i) => ({
    pos: c.pos, yaw: c.yaw, size: c.size, ground: GROUND, white: false, seed: 100 + i,
    rise: 54 + 8.6 * clamp01((c.k - 0) / (ROW_D.length - 1)) + 0.5 * c.h,
    dim: c.d < 3.2 ? 0.5 : c.d < 3.8 ? 0.7 : 1, flat: c.d < 3.8 ? 0.6 : undefined,
  }));
  return { front, back, aspect };
}


export function landingPlan(flock, field, fcam) {
  const E8 = BAR / 8, q8 = t => DOWNBEAT + Math.round((t - DOWNBEAT) / E8) * E8;
  const plan = [];
  const non = flock.filter(b => !b.white), white = flock.find(b => b.white);
  [...non].sort((a, c) => hash(a.index, 7, 7) - hash(c.index, 7, 7)).forEach((b, k, arr) => {
    const td = q8(53.6 + (k * (60.0 - 53.6)) / (arr.length - 1));
    plan[b.index] = { td, ts: Math.max(T.morph, td - 2.4) };
  });
  const tdW = q8(61.38);
  plan[white.index] = { td: tdW, ts: tdW - 2.6 };
  const spots = field.front.filter(s => !s.white).map(s => s.pos).sort((a, c) => sx(a) - sx(c));
  non.map(b => [b, sx(flightPath(b, plan[b.index].ts, fcam))]).sort((a, c) => a[1] - c[1])
    .forEach(([b], i) => { plan[b.index].spot = spots[i]; });
  plan[white.index].spot = field.front.find(s => s.white).pos;
  for (const b of flock) {
    const L = plan[b.index], f = flightPath(b, L.ts, fcam), dx = L.spot[0] - f[0];
    L.dir = dx > 0.05 ? 1 : dx < -0.05 ? -1 : b.index % 2 ? 1 : -1;
    L.tulip = { pos: L.spot, yaw: (L.dir * Math.PI) / 2, size: b.size, bloom: b.white ? WHITE_SIZE / b.size : BLOOM, ground: GROUND, white: b.white, seed: b.index };
  }
  return plan;
}

function herm(p0, v0, p1, v1, u) {
  const u2 = u * u, u3 = u2 * u;
  const a = 2 * u3 - 3 * u2 + 1, b = u3 - 2 * u2 + u, c = -2 * u3 + 3 * u2, d = u3 - u2;
  return [0, 1, 2].map(k => a * p0[k] + b * v0[k] + c * p1[k] + d * v1[k]);
}

export function landingPath(b, t, L, fcam) {
  if (t <= L.ts) return flightPath(b, t, fcam);
  const p0 = flightPath(b, L.ts, fcam), p1 = flightPath(b, L.ts + 0.02, fcam);
  const D = L.td - L.ts, h = D / 2;
  const u = clamp01((t - L.ts) / D), ue = 1 - (1 - u) * (1 - u);
  const v0 = [0, 1, 2].map(k => ((p1[k] - p0[k]) / 0.02) * h);
  const v1 = [L.dir * 0.5 * D, -0.3 * D, 0];
  return herm(p0, v0, L.spot, v1, ue);
}

function turnTo(a, b, u) {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * u;
}

const BRAKE = 0.75;
const brakeAngle = tau => (tau < 0.35 ? 70 - 100 * smoothU(tau / 0.35) : -30 + 118 * smoothU((tau - 0.35) / 0.65)) * F_RAD;

export function landingPose(b, t, L, fcam) {
  const path = tt => landingPath(b, Math.min(tt, L.td), L, fcam);
  const pose = poseAt(b, t, path);
  if (t <= L.ts) return pose;
  const k = smooth(L.td - 0.6, L.td, t), p = path(t);
  pose.pos = mix3(pose.pos, p, k);
  pose.yaw = turnTo(pose.yaw, (L.dir * Math.PI) / 2, smooth(L.td - 1.1, L.td - 0.15, t));
  pose.pitch = lerp(pose.pitch, 0, k);
  pose.roll = lerp(pose.roll, 0, k);
  const tb = L.td - BRAKE, w = smooth(tb - 0.15, tb + 0.05, t);
  if (w > 0) {
    const tau = clamp01((t - tb) / BRAKE), a = brakeAngle(tau);
    pose.fore = lerp(pose.fore, a, w);
    pose.hind = lerp(pose.hind, a - 3 * F_RAD * smooth(0.6, 1, tau), w);
    pose.flex *= 1 - w;
  }
  return pose;
}

export function whiteBloom(L) {
  const beat = BAR / 4;
  return DOWNBEAT + Math.floor((L.td + 1.5 - DOWNBEAT) / beat + 1e-9) * beat;
}

export const morphAt = (L, t) => smoothU(clamp01((t - L.td - 0.05) / (L.tulip.white ? whiteBloom(L) - L.td - 0.05 : 1.5)));

const RING_V = 2.6, RING_LIFE = 3;
export function ringBoost(L, dist, t) {
  const a = t - whiteBloom(L);
  if (a < 0 || a >= RING_LIFE) return 1;
  const s = Math.pow(1 - a / RING_LIFE, 1.5), x = (dist - RING_V * a) / 0.45;
  return 1 + 0.9 * s * Math.exp(-x * x);
}

function gather(L, t) {
  const tb = whiteBloom(L), t0 = L.td + 0.1, out = [];
  if (t < t0 || t > tb + 0.05) return out;
  const S = L.tulip.size * L.tulip.bloom, c = L.spot, cy = c[1] + 0.5 * CUP_H * S;
  for (let k = 0; k < 44; k++) {
    const h1 = hash(k, 3, 21), h2 = hash(k, 3, 22), h3 = hash(k, 3, 23);
    const st = t0 + 0.45 * h3, q = clamp01((t - st) / (tb - st));
    if (q <= 0) continue;
    const r = S * (2.4 + 2.2 * h1) * (1 - Math.pow(q, 1.6)), th = h2 * Math.PI * 2 + 2.4 * q;
    out.push({ x: c[0] + Math.cos(th) * r, y: cy + (h1 - 0.5) * S * 1.6 * (1 - q), z: c[2] + Math.sin(th) * r * 0.8, a: Math.pow(Math.sin(Math.PI * q), 0.6), s: h3 });
  }
  return out;
}

function ringSparks(L, t) {
  const a = t - whiteBloom(L), out = [];
  if (a < 0 || a >= RING_LIFE) return out;
  const R = RING_V * a, s = Math.pow(1 - a / RING_LIFE, 1.5);
  for (let k = 0; k < 120; k++) {
    const h1 = hash(k, 5, 31), h2 = hash(k, 5, 32), th = (k / 120) * Math.PI * 2 + h1 * 0.05;
    const rr = R + (h2 - 0.5) * 0.35;
    out.push({ x: L.spot[0] + Math.cos(th) * rr, y: HEAD_Y + 0.32 + 0.1 * h2, z: L.spot[2] + Math.sin(th) * rr, a: s * (0.45 + 0.55 * h1), s: h2 });
  }
  return out;
}

const DIRT = ['.', '`', "'", '·'].map(gid);
function makeGround(seed, aspect) {
  const r = mulberry(seed * 31 + 7), out = [];
  const tanH = Math.tan(F_FOV / 2) * aspect;
  for (let i = 0; i < 420; i++) {
    const d = 3.2 * Math.pow(34 / 3.2, r()), z = CAM_B.pos[2] - d;
    out.push([(r() * 2 - 1) * d * tanH * 1.1, z, DIRT[Math.floor(r() * 4)], 0.5 + 0.5 * r(), d > 12 ? HEAD_Y + 0.25 * r() : GROUND]);
  }
  return out;
}

function morphBurst(L, t) {
  const w = L.tulip.white, t0 = w ? whiteBloom(L) : L.td + 0.25, dur = 1.2, n = w ? 46 : 18;
  const a = (t - t0) / dur;
  if (a < 0 || a > 1) return [];
  const S = L.tulip.size * L.tulip.bloom * (w ? 1.5 : 1), c = L.spot, out = [];
  for (let k = 0; k < n; k++) {
    const h1 = hash(k, L.tulip.seed, 11), h2 = hash(k, L.tulip.seed, 12), h3 = hash(k, L.tulip.seed, 13);
    const th = h1 * Math.PI * 2, ph = (h2 - 0.3) * 1.6, rr = S * (0.35 + 1.9 * Math.sqrt(a)) * (0.6 + 0.4 * h3);
    out.push({
      x: c[0] + Math.cos(th) * Math.cos(ph) * rr,
      y: c[1] + 0.5 * CUP_H * S + Math.sin(ph) * rr + 0.25 * a * S,
      z: c[2] + Math.sin(th) * Math.cos(ph) * rr,
      a: Math.pow(1 - a, 1.5), s: h3,
    });
  }
  return out;
}

function halo(fx, view, cam, L, t) {
  const tb = whiteBloom(L), g = smooth(tb - 0.4, tb + 1.2, t);
  if (g <= 0) return;
  const S = L.tulip.size * (1 + (L.tulip.bloom - 1) * smooth(0.08, 0.7, morphAt(L, t))), sw = wind(L.spot[0], L.spot[2], t) * smooth(0.5, 1, morphAt(L, t));
  const hy = L.spot[1] - GROUND;
  const base = [L.spot[0] - hy * Math.sin(sw), GROUND + hy * Math.cos(sw), L.spot[2] + CUP_Z * S];
  const o = [0, 0, 0], o2 = [0, 0, 0], o3 = [0, 0, 0];
  if (!project(cam, [base[0], base[1] + 0.5 * CUP_H * S, base[2]], o)) return;
  project(cam, [base[0], base[1] + CUP_H * S, base[2]], o2);
  project(cam, [base[0], GROUND + 0.25 * hy, base[2]], o3);
  const k = view.R.CW / view.SX, ky = view.R.CH / view.SY;
  const cx = o[0] * k, cy = o[1] * ky, ch = Math.max(8, (o[1] - o2[1]) * ky);
  const pulse = 1 + 0.09 * Math.sin(2 * Math.PI * 0.22 * t);
  const R = ch * 2.1 * pulse, a = 0.34 * g * pulse;
  const gr = fx.createRadialGradient(cx, cy, 0, cx, cy, R);
  gr.addColorStop(0, `rgba(255,246,222,${a})`);
  gr.addColorStop(0.4, `rgba(255,236,200,${a * 0.45})`);
  gr.addColorStop(1, 'rgba(255,230,190,0)');
  fx.fillStyle = gr;
  fx.fillRect(cx - R, cy - R, 2 * R, 2 * R);
  const fl = t >= tb ? Math.exp(-(t - tb) / 0.35) : smooth(tb - 0.25, tb, t);
  if (fl > 0.01) {
    const R2 = ch * 5.5;
    const g2 = fx.createRadialGradient(cx, cy, 0, cx, cy, R2);
    g2.addColorStop(0, `rgba(255,250,235,${0.6 * fl})`);
    g2.addColorStop(0.3, `rgba(255,240,210,${0.25 * fl})`);
    g2.addColorStop(1, 'rgba(255,235,200,0)');
    fx.fillStyle = g2;
    fx.fillRect(cx - R2, cy - R2, 2 * R2, 2 * R2);
  }
  const sy0 = cy + ch * 0.45, sy1 = o3[1] * ky, sw2 = ch * 0.5;
  const lg = fx.createLinearGradient(0, sy0, 0, sy1);
  lg.addColorStop(0, `rgba(235,245,215,${0.26 * g})`);
  lg.addColorStop(1, 'rgba(235,245,215,0)');
  fx.fillStyle = lg;
  fx.beginPath();
  fx.ellipse(cx, (sy0 + sy1) / 2, sw2, Math.max(1, (sy1 - sy0) / 2), 0, 0, Math.PI * 2);
  fx.fill();
}

const FS = { key: '', field: null, plan: null, ground: null };

export function fieldState(view, flock) {
  const vv = { w: view.sub.w, h: view.sub.h, px: view.px };
  const key = vv.w + 'x' + vv.h;
  if (FS.key !== key) {
    const aspect = (vv.w * vv.px) / vv.h;
    FS.key = key;
    FS.field = makeField(5, aspect);
    FS.plan = landingPlan(flock, FS.field, storyCamera(vv));
    FS.ground = makeGround(9, aspect);
  }
  return FS;
}

export function renderField(t, view, grid, fx, flock) {
  const vv = { w: view.sub.w, h: view.sub.h, px: view.px };
  const S = fieldState(view, flock);
  const fcam = storyCamera(vv), cam = fieldCamera(vv, t), sub = view.sub;
  const others = 1 - 0.22 * pushAt(t);
  const W = S.plan[flock.find(b => b.white).index];
  const boost = p => ringBoost(W, Math.hypot(p[0] - W.spot[0], p[2] - W.spot[2]), t);
  subClear(sub);
  const nBack = Math.round(S.field.back.length * (view.back ?? 1));
  S.field.back.forEach((tl, i) => {
    if (i >= nBack) return;
    const g = clamp01((t - tl.rise) / 1.3);
    if (g > 0) drawTulip(sub, cam, tl, 1, LIGHT, 40 + i, { t, grow: g, dim: tl.dim * others, flat: tl.flat, bright: boost(tl.pos) });
  });
  for (const b of flock) {
    const L = S.plan[b.index], br = b.white ? 1.12 : 1;
    if (t < L.td) {
      drawButterfly(sub, cam, b, landingPose(b, t, L, fcam), LIGHT, b.index + 1, { fogNear: 4, fogFar: 10.5, bright: br });
    } else {
      const m = morphAt(L, t), d = Math.hypot(L.spot[0] - cam.pos[0], L.spot[1] - cam.pos[1], L.spot[2] - cam.pos[2]);
      let glowW = 1;
      if (b.white) {
        const tb = whiteBloom(L);
        glowW = 1 + 0.5 * Math.sin(Math.PI * m) + (t >= tb ? 0.6 * Math.exp(-(t - tb) / 0.3) : 0);
      }
      drawTulip(sub, cam, L.tulip, m, LIGHT, b.index + 1, {
        t, sway: smooth(0.5, 1, m), dim: b.white ? 1 : others, bright: b.white ? br * glowW : br * boost(L.spot),
        fogB: br * (1 - 0.7 * clamp01((d - 4) / 6.5)),
      });
    }
  }
  resolve(sub, grid, { ax: view.ax, ay: view.ay, gain: 1.3, dither: 0.04, bright: 1.3 });
  for (const b of flock) {
    const L = S.plan[b.index];
    if (t < L.td + 1.4) {
      drawSparks(grid, view, cam, trail(tt => landingPath(b, Math.min(tt, L.td), L, fcam), t, b.index + 11,
        { from: b.birth + 0.15, to: L.td, rate: 14, life: 1.4, spread: 0.05, fall: 0.1 }));
    }
    if (t >= L.td) drawSparks(grid, view, cam, morphBurst(L, t), b.white ? [1, 0.97, 0.86] : [1, 0.6, 0.48]);
    if (b.white && t >= L.td) {
      drawSparks(grid, view, cam, gather(L, t), [1, 0.95, 0.8]);
      drawSparks(grid, view, cam, ringSparks(L, t), [1, 0.9, 0.75]);
    }
  }
  const gA = smooth(52.5, 57, t);
  if (gA > 0) {
    const o = [0, 0, 0];
    for (const [x, z, gi, k, y] of S.ground) {
      if (!project(cam, [x, y, z], o)) continue;
      const c = Math.floor(o[0] / view.SX), r = Math.floor(o[1] / view.SY);
      if (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows) continue;
      const f = gA * k * (1 - 0.75 * clamp01((o[2] - 4) / 26)) * (0.85 + 0.15 * Math.sin(1.25 * t - 0.7 * x));
      if (y > GROUND) gridAdd(grid, r * grid.cols + c, gi, 0.42 * f, 0.07 * f, 0.08 * f);
      else gridAdd(grid, r * grid.cols + c, gi, 0.1 * f, 0.24 * f, 0.13 * f);
    }
  }
  if (fx) halo(fx, view, cam, S.plan[flock.find(b => b.white).index], t);
  return { shake: [0, 0], glow: 0.9 };
}
