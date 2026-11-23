import { test } from 'node:test';
import assert from 'node:assert/strict';
import { morphMesh, drawTulip, PETALS, CUP_Z } from '../src/tulip.js';
import { makeButterfly, drawButterfly } from '../src/butterfly.js';
import { makeSub, subClear } from '../src/raster.js';
import { makeCamera } from '../src/v3.js';
import { LIGHT } from '../src/sparkle.js';
import { makeField, landingPlan, landingPath, renderField, morphAt, whiteBloom, ringBoost } from '../src/field.js';
import { BAR } from '../src/timeline.js';
import { makeFlock, flightPath, storyCamera } from '../src/flock.js';
import { makeView } from '../src/scene.js';
import { makeGrid, gridClear } from '../src/grid.js';
import { T } from '../src/timeline.js';

const DEG = Math.PI / 180;
const cover = sub => sub.id.reduce((n, v) => n + (v >= 0 ? 1 : 0), 0);

test('at m = 0 the tulip has the silhouette of the closed, resting butterfly', () => {
  const sub = makeSub(90, 60, 3, 4);
  const cam = makeCamera({ pos: [0, 0.25, 3], target: [0, 0.2, 0], fovY: 0.7, w: sub.w, h: sub.h });
  const b = makeButterfly(5, { size: 0.5 });
  subClear(sub);
  drawButterfly(sub, cam, b, { pos: [0, 0, 0], yaw: Math.PI / 2, pitch: 0, roll: 0, fore: 88 * DEG, hind: 85 * DEG, flex: 0 }, LIGHT, 1);
  const a = cover(sub);
  subClear(sub);
  drawTulip(sub, cam, { pos: [0, 0, 0], yaw: Math.PI / 2, size: 0.5, ground: -3, seed: 1 }, 0, LIGHT, 1, { t: 52 });
  const c = cover(sub);
  assert.ok(a > 500);
  assert.ok(Math.abs(c - a) / a < 0.1, `butterfly ${a} px, tulip at m=0 ${c} px`);
});

test('at m = 1 the cup has 6 evenly spaced petals around one axis', () => {
  const { parts } = morphMesh(1);
  assert.equal(parts.length, 6);
  let sx = 0, sz = 0, n = 0;
  const ang = parts.map(p => {
    let cx = 0, cz = 0;
    const k = p.P.length / 3;
    for (let q = 0; q < k; q++) { cx += p.P[q * 3]; cz += p.P[q * 3 + 2] - CUP_Z; sx += p.P[q * 3]; sz += p.P[q * 3 + 2] - CUP_Z; n++; }
    return ((Math.atan2(cz, cx) / DEG) + 360) % 360;
  }).sort((x, y) => x - y);
  for (let i = 0; i < 6; i++) {
    const d = ((ang[(i + 1) % 6] - ang[i]) + 360) % 360;
    assert.ok(Math.abs(d - 60) < 3, `gap ${d.toFixed(1)}° between petals`);
  }
  assert.ok(Math.hypot(sx / n, sz / n) < 0.02);
});

test('the two new petals only grow in the second half of the morph', () => {
  const extent = (m, i) => {
    const P = morphMesh(m).parts[i].P;
    let e = 0;
    for (let q = 0; q < P.length / 3; q++) e = Math.max(e, Math.hypot(P[q * 3], P[q * 3 + 1], P[q * 3 + 2] - CUP_Z));
    return e;
  };
  for (const i of [4, 5]) {
    assert.ok(extent(0.5, i) < 1e-6);
    assert.ok(extent(1, i) > 0.9);
  }
  assert.equal(PETALS.filter(p => p.outer).length, 3);
});

const view = { w: 333, h: 480, px: 0.67 };
const flock = makeFlock(3);
const fcam = storyCamera(view);
const field = makeField(5, (view.w * view.px) / view.h);
const plan = landingPlan(flock, field, fcam);

test('every landing and its morph happen between 52 and 63 s', () => {
  for (const L of plan) {
    assert.ok(L.ts >= T.morph - 1e-9, `starts at ${L.ts}`);
    assert.ok(L.td + 1.5 <= 63 + 1e-9, `ends at ${L.td + 1.5}`);
    assert.ok(L.td - L.ts >= 1.2);
  }
});

test('the first-born butterfly lands last, front and centre, and becomes the white tulip', () => {
  const last = Math.max(...plan.map(L => L.td));
  assert.equal(plan[0].td, last);
  assert.ok(plan[0].td >= 61 && plan[0].td + 1.5 <= 63);
  assert.ok(plan[0].tulip.white);
  assert.ok(Math.abs(plan[0].spot[0]) < 0.05);
  assert.ok(plan.every(L => L.spot[2] <= plan[0].spot[2]));
});

test('the landing path leaves the flight path smoothly and ends on its spot', () => {
  for (const b of flock) {
    const L = plan[b.index];
    const a = landingPath(b, L.ts, L, fcam), f = flightPath(b, L.ts, fcam);
    assert.ok(Math.hypot(a[0] - f[0], a[1] - f[1], a[2] - f[2]) < 1e-6);
    const e = landingPath(b, L.td, L, fcam);
    assert.ok(Math.hypot(e[0] - L.spot[0], e[1] - L.spot[1], e[2] - L.spot[2]) < 1e-6);
  }
});

for (const [name, R] of [
  ['portrait', { cols: 111, rows: 120, CW: 7, CH: 14, W: 777, H: 1680 }],
  ['landscape', { cols: 290, rows: 81, CW: 6.62, CH: 13.33, W: 1920, H: 1080 }],
]) {
  test(`after 64 s the top 35% stays empty sky (${name})`, () => {
    const v = makeView(R), g = makeGrid(R.cols, R.rows);
    for (const t of [64, 80, 96.5]) {
      gridClear(g);
      renderField(t, v, g, null, flock);
      let tulipCells = 0, skyCells = 0;
      const top = Math.floor(R.rows * 0.35);
      for (let i = 0; i < g.N; i++) if (g.G[i] >= 0) { if (Math.floor(i / R.cols) < top) skyCells++; else tulipCells++; }
      assert.equal(skyCells, 0, `t=${t}: ${skyCells} cells in the sky`);
      assert.ok(tulipCells > R.cols * R.rows * 0.2, `t=${t}: field too sparse (${tulipCells})`);
    }
  });
}

test('the white tulip finishes its morph exactly on a beat, before 63 s', () => {
  const W = plan[0], tb = whiteBloom(W);
  assert.ok(tb > W.td + 1.0 && tb <= 63);
  const beat = BAR / 4, k = (tb - 35.69) / beat;
  assert.ok(Math.abs(k - Math.round(k)) < 1e-6, `bloom at ${tb.toFixed(3)} is not on a beat`);
  assert.equal(morphAt(W, tb), 1);
  assert.ok(morphAt(W, tb - 0.2) < 1);
});

test('the light ring from the white tulip sweeps over the field once and is gone', () => {
  const W = plan[0], tb = whiteBloom(W);
  assert.equal(ringBoost(W, 1.0, tb - 0.1), 1);
  const peakT = [...Array(400)].map((_, i) => tb + i * 0.01).reduce((a, t) => (ringBoost(W, 1.5, t) > ringBoost(W, 1.5, a) ? t : a), tb);
  const peakT3 = [...Array(400)].map((_, i) => tb + i * 0.01).reduce((a, t) => (ringBoost(W, 3, t) > ringBoost(W, 3, a) ? t : a), tb);
  assert.ok(ringBoost(W, 1.5, peakT) > 1.4);
  assert.ok(peakT3 > peakT, 'the ring travels outward');
  assert.ok(Math.abs(ringBoost(W, 1.5, tb + 4) - 1) < 1e-3);
});
