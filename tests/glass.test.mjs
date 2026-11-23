import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildCracks, crackAt, drawGlass, glassLayout } from '../src/glass.js';
import { makeGrid, gridClear } from '../src/grid.js';
import { HITS, HIT_T, T } from '../src/timeline.js';

const R = { cols: 111, rows: 120, CW: 7, CH: 14, W: 777, H: 1680 };
const cr = buildCracks(7);
const L = glassLayout(R);

function gridAt(t) {
  const g = makeGrid(R.cols, R.rows);
  gridClear(g);
  drawGlass(g, cr, crackAt(cr, t), L, t);
  return g;
}
function cellsAt(t) {
  let n = 0;
  for (const v of gridAt(t).G) if (v >= 0) n++;
  return n;
}
function energyAt(t) {
  const g = gridAt(t);
  let e = 0;
  for (let i = 0; i < g.N; i++) if (g.G[i] >= 0) e += g.RGB[i * 3] + g.RGB[i * 3 + 1] + g.RGB[i * 3 + 2];
  return e;
}
const totalReach = t => Array.from(crackAt(cr, t).reach).reduce((a, b) => a + b, 0);

test('crack reach never shrinks before the shatter', () => {
  let prev = crackAt(cr, 0).reach;
  for (let t = 0.01; t < T.shatter; t += 0.01) {
    const cur = crackAt(cr, t).reach;
    for (let i = 0; i < cur.length; i++) assert.ok(cur[i] >= prev[i] - 1e-9, `radial ${i} shrank at ${t.toFixed(2)}`);
    prev = cur;
  }
});

test('no cracks before the first hit', () => {
  assert.equal(cellsAt(0.5), 0);
});

test('every hit grows the crack', () => {
  for (const h of HIT_T) assert.ok(totalReach(h + 0.15) > totalReach(h - 0.005) + 1e-4, `hit ${h}`);
});

test('every hit gives a clearly visible pulse', () => {
  for (const [h, w] of HITS) {
    const before = energyAt(h - 0.005), after = energyAt(h + 0.06);
    assert.ok(after > before * 1.15, `hit ${h} (w ${w}): ${before.toFixed(0)} -> ${after.toFixed(0)}`);
  }
});

test('the strong drum intro already builds a visible crack', () => {
  assert.ok(cellsAt(4.7) > 60, `cells at 4.7 s: ${cellsAt(4.7)}`);
});

test('the first hit is a short, mostly horizontal crack', () => {
  const st = crackAt(cr, HIT_T[0] + 0.3);
  const live = Array.from(st.reach).map((r, i) => [r, i]).filter(([r]) => r > 0);
  assert.ok(live.length >= 1 && live.length <= 3);
  for (const [, i] of live) assert.ok(Math.abs(Math.sin(cr.radials[i].angle)) < 0.35);
});

test('shake peaks on a big hit and settles', () => {
  const a = crackAt(cr, HIT_T[4]).shake, b = crackAt(cr, HIT_T[4] + 0.45).shake;
  assert.ok(Math.hypot(a[0], a[1]) > 1.5);
  assert.ok(Math.hypot(b[0], b[1]) < 0.5);
});

test('cracks fade out after the shatter', () => {
  assert.ok(cellsAt(36.9) > 200);
  assert.equal(cellsAt(40.2), 0);
});
