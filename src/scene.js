import { spline, clamp01 } from './util.js';
import { makeCamera, project } from './v3.js';
import { makeSub, subClear } from './raster.js';
import { resolve } from './cells.js';
import { gid } from './glyphs.js';
import { gridAdd } from './grid.js';
import { makeButterfly, poseAt, drawButterfly } from './butterfly.js';
import { trail, LIGHT, drawSparks } from './sparkle.js';
import { buildCracks, crackAt, drawGlass, glassLayout } from './glass.js';
import { makeFlock, flightPath, storyCamera, holeWorld } from './flock.js';
import { buildShards, drawShards } from './shards.js';
import { hash } from './util.js';
import { T } from './timeline.js';
import { renderField } from './field.js';

export function makeView(R, SX = 3, SY = 4) {
  return { R, sub: makeSub(R.cols, R.rows, SX, SY), SX, SY, px: (R.CW / SX) / (R.CH / SY), ax: R.CW / SX, ay: R.CH / SY };
}

export function viewCamera(view, pos, target, fovY) {
  return makeCamera({ pos, target, fovY, w: view.sub.w, h: view.sub.h, px: view.px });
}

const DEMO_PATH = spline([
  [0, 1.1, -1.0, 0.4], [2, 0.3, -0.15, 1.0], [4, -0.5, 0.3, 0.8], [6, -0.2, 0.8, -0.2], [8, 0.6, 0.45, 0.5],
  [10, 0.3, -0.1, 1.5], [11.6, -0.05, 0.05, 2.2], [13.2, -0.9, 0.4, 1.4], [15, -0.6, 0.9, -0.3],
]);
const DEMO_B = makeButterfly(4, { size: 0.5, freq: 2.6, glides: [[4.4, 5.4], [8.6, 9.4], [12.1, 12.7]] });

export function demoButterfly(t, view, grid) {
  const cam = viewCamera(view, [0, 0.15, 4.6], [0, 0.1, 0], 0.72);
  subClear(view.sub);
  const pose = poseAt(DEMO_B, t, DEMO_PATH);
  drawButterfly(view.sub, cam, DEMO_B, pose, LIGHT, 1);
  resolve(view.sub, grid, { ax: view.ax, ay: view.ay, gain: 1.3, dither: 0.1, bright: 1.3 });
  drawSparks(grid, view, cam, trail(DEMO_PATH, t, 4, { rate: 26, life: 1.8, spread: 0.12 }));
}

const HOVER_B = makeButterfly(9, { size: 0.5, freq: 2.4, glides: [[3.2, 4.2]] });
const HOVER_PATH = t => [0.12 * Math.sin(t * 0.9), 0.08 * Math.sin(t * 1.3), 0.25 * Math.sin(t * 0.5 + 1) + 0.6 * Math.cos(t * 0.45)];

export function demoHover(t, view, grid) {
  const cam = viewCamera(view, [0, 0.9, 3.4], [0, 0, 0], 0.72);
  subClear(view.sub);
  const pose = poseAt(HOVER_B, t, HOVER_PATH);
  pose.yaw = t * 0.55;
  pose.roll = 0;
  drawButterfly(view.sub, cam, HOVER_B, pose, LIGHT, 1);
  resolve(view.sub, grid, { ax: view.ax, ay: view.ay, gain: 1.3, dither: 0.1, bright: 1.3 });
}

const CRACKS = buildCracks(7);

function drawLeak(fx, L, amount, flash) {
  const a = Math.min(1, amount * 0.55 + flash * 0.12);
  if (a <= 0.01) return;
  const g = fx.createRadialGradient(L.cx, L.cy, 0, L.cx, L.cy, L.U * (0.12 + 0.2 * amount));
  g.addColorStop(0, `rgba(200,230,255,${a})`);
  g.addColorStop(0.35, `rgba(120,180,255,${a * 0.35})`);
  g.addColorStop(1, 'rgba(60,110,200,0)');
  fx.fillStyle = g;
  fx.fillRect(0, 0, L.W, L.H);
}

const FLOCK = makeFlock(3);
const SHARDS = { key: '', list: null };
const BURST = ['.', "'", '`', '*', '·'].map(gid);

function burst(grid, view, cam, t) {
  const age = t - T.shatter;
  if (age < 0 || age > 1.6) return;
  const o = [0, 0, 0], h = holeWorld(cam);
  if (!project(cam, h, o)) return;
  const cx = o[0] / view.SX, cy = o[1] / view.SY;
  const rad = (6 + 55 * (1 - Math.pow(1 - age / 1.6, 2))) ;
  for (let k = 0; k < 90; k++) {
    const a = hash(k, 3, 3) * 6.2832, rr = rad * (0.55 + 0.45 * hash(k, 4, 4));
    const c = Math.floor(cx + Math.cos(a) * rr), r = Math.floor(cy + Math.sin(a) * rr * view.ax / view.ay * view.SY / view.SX * 0.5 + 9 * age * age);
    if (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows) continue;
    const b = (1 - age / 1.6) * (0.5 + 0.5 * hash(k, 5, 5));
    gridAdd(grid, r * grid.cols + c, BURST[k % BURST.length], 0.8 * b, 0.9 * b, b);
  }
}

export function renderStory(t, view, grid, fx) {
  const out = { shake: [0, 0], glow: 0.9 };
  if (t >= T.morph) return renderField(t, view, grid, fx, FLOCK);
  const L = glassLayout(view.R);
  const cam = storyCamera({ w: view.sub.w, h: view.sub.h, px: view.px });
  if (t >= T.shatter) {
    subClear(view.sub);
    for (const b of FLOCK) {
      if (t <= b.birth) continue;
      const path = tt => flightPath(b, tt, cam);
      drawButterfly(view.sub, cam, b, poseAt(b, t, path), LIGHT, b.index + 1, { fogNear: 4, fogFar: 10.5, bright: b.white ? 1.12 : 1 });
    }
    resolve(view.sub, grid, { ax: view.ax, ay: view.ay, gain: 1.3, dither: 0.1, bright: 1.3 });
    for (const b of FLOCK) {
      if (t <= b.birth + 0.15) continue;
      drawSparks(grid, view, cam, trail(tt => flightPath(b, tt, cam), t, b.index + 11, { from: b.birth + 0.15, rate: 14, life: 1.4, spread: 0.05, fall: 0.1 }));
    }
    const key = view.sub.w + 'x' + view.sub.h;
    if (SHARDS.key !== key) { SHARDS.key = key; SHARDS.list = buildShards(CRACKS, cam); }
    if (t < 39.6) drawShards(grid, view, cam, SHARDS.list, t, LIGHT);
    burst(grid, view, cam, t);
    const fl = 1 - (t - T.shatter) / 0.45;
    if (fl > 0) { fx.fillStyle = `rgba(215,235,255,${0.7 * fl * fl})`; fx.fillRect(0, 0, L.W + 64, L.H + 64); }
  }
  if (t < 40) {
    const st = crackAt(CRACKS, t);
    drawGlass(grid, CRACKS, st, L, t);
    drawLeak(fx, L, st.leak, st.flash);
    out.shake = st.shake;
  }
  return out;
}
