import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCamera, project, eulerMat, mulMV } from '../src/v3.js';
import { makeSub, subClear, tri, seg } from '../src/raster.js';
import { resolve } from '../src/cells.js';
import { makeGrid } from '../src/grid.js';
import { GLYPHS } from '../src/glyphs.js';

const V = (x, y, z = 1, lum = 1, mark = 0) => [x, y, z, lum, 1, 1, 1, mark];
const near = (a, b, e = 1e-4) => Math.abs(a - b) < e;

test('project puts the look-at point at screen centre', () => {
  const cam = makeCamera({ pos: [0, 0, 5], target: [0, 0, 0], fovY: 0.8, w: 200, h: 100 });
  const out = [0, 0, 0];
  assert.equal(project(cam, [0, 0, 0], out), true);
  assert.ok(near(out[0], 100) && near(out[1], 50) && near(out[2], 5));
});

test('project maps +y up to smaller screen y and rejects points behind', () => {
  const cam = makeCamera({ pos: [0, 0, 5], target: [0, 0, 0], fovY: 0.8, w: 200, h: 100 });
  const out = [0, 0, 0];
  project(cam, [0, 1, 0], out);
  assert.ok(out[1] < 50);
  assert.equal(project(cam, [0, 0, 6], out), false);
});

test('eulerMat: yaw turns forward (+z) toward +x, pitch lifts the nose', () => {
  const o = [0, 0, 0];
  mulMV(eulerMat(Math.PI / 2, 0, 0), [0, 0, 1], o);
  assert.ok(near(o[0], 1) && near(o[2], 0));
  mulMV(eulerMat(0, Math.PI / 2, 0), [0, 0, 1], o);
  assert.ok(near(o[1], 1));
});

test('two triangles covering the buffer give full coverage', () => {
  const s = makeSub(10, 10, 2, 2);
  tri(s, V(0, 0), V(20, 0), V(20, 20), 1);
  tri(s, V(0, 0), V(20, 20), V(0, 20), 1);
  assert.equal(Array.from(s.id).filter(v => v >= 0).length, 400);
});

test('nearer triangle wins regardless of draw order', () => {
  const s = makeSub(4, 4, 2, 2);
  tri(s, V(0, 0, 3), V(8, 0, 3), V(0, 8, 3), 2);
  tri(s, V(0, 0, 5), V(8, 0, 5), V(0, 8, 5), 1);
  assert.equal(s.id[0], 2);
  subClear(s);
  assert.equal(s.id[0], -1);
});

test('diagonal half-covered cell resolves to a backslash', () => {
  const s = makeSub(1, 1, 8, 8);
  tri(s, V(0, 0), V(0, 8), V(8, 8), 1);
  const g = makeGrid(1, 1);
  resolve(s, g);
  assert.equal(GLYPHS[g.G[0]], '\\');
});

test('a horizontal marked segment resolves to a dash', () => {
  const s = makeSub(1, 1, 8, 8);
  seg(s, 0, 4.5, 1, 8, 4.5, 1, 1, 1, 1, 1, 3);
  const g = makeGrid(1, 1);
  resolve(s, g);
  assert.equal(GLYPHS[g.G[0]], '-');
});

test('wing mode darkens a thin vein line instead of marking it', () => {
  const s = makeSub(1, 1, 16, 16);
  const W = (x, y, p, u) => [x, y, 1, 1, 1, 1, 1, p, u];
  tri(s, W(0, 0, 0.5, 0.5), W(16, 0, 1.5, 0.5), W(16, 16, 1.5, 0.5), 1, 1);
  tri(s, W(0, 0, 0.5, 0.5), W(16, 16, 1.5, 0.5), W(0, 16, 0.5, 0.5), 1, 1);
  assert.equal(Array.from(s.mark).filter(Boolean).length, 0);
  const dark = Array.from(s.lum).filter(v => v < 0.9).length;
  assert.ok(dark >= 16 && dark <= 64, `dark ${dark}`);
});

test('wing mode marks the outer margin', () => {
  const s = makeSub(1, 1, 16, 16);
  const W = (x, y, p, u) => [x, y, 1, 1, 1, 1, 1, p, u];
  tri(s, W(0, 0, 0.3, 0.9), W(16, 0, 0.3, 0.9), W(16, 16, 0.3, 1.0), 1, 1);
  tri(s, W(0, 0, 0.3, 0.9), W(16, 16, 0.3, 1.0), W(0, 16, 0.3, 1.0), 1, 1);
  const rows = [];
  for (let y = 0; y < 16; y++) rows.push(s.mark[y * 16 + 8]);
  assert.equal(rows[0], 0);
  assert.equal(rows[15], 1);
});

test('a shape covering only the bottom of a cell gets an underscore', () => {
  const s = makeSub(1, 1, 8, 8);
  tri(s, V(0, 6), V(8, 6), V(8, 8), 1);
  tri(s, V(0, 6), V(8, 8), V(0, 8), 1);
  const g = makeGrid(1, 1);
  resolve(s, g);
  assert.equal(GLYPHS[g.G[0]], '_');
});

test('dither mixes glyphs across a flat area but is stable for a cell', () => {
  const s = makeSub(12, 1, 2, 2);
  tri(s, V(0, 0, 1, 0.55), V(24, 0, 1, 0.55), V(24, 2, 1, 0.55), 1);
  tri(s, V(0, 0, 1, 0.55), V(24, 2, 1, 0.55), V(0, 2, 1, 0.55), 1);
  const g1 = makeGrid(12, 1), g2 = makeGrid(12, 1);
  resolve(s, g1, { dither: 0.12 });
  resolve(s, g2, { dither: 0.12 });
  assert.deepEqual(Array.from(g1.G), Array.from(g2.G));
  assert.ok(new Set(g1.G).size >= 3, 'flat area uses several glyphs');
});

test('bright scales colour without changing the glyph', () => {
  const s = makeSub(1, 1, 4, 4);
  tri(s, V(0, 0, 1, 0.5), V(4, 0, 1, 0.5), V(4, 4, 1, 0.5), 1);
  tri(s, V(0, 0, 1, 0.5), V(4, 4, 1, 0.5), V(0, 4, 1, 0.5), 1);
  const a = makeGrid(1, 1), b = makeGrid(1, 1);
  resolve(s, a);
  resolve(s, b, { bright: 1.4 });
  assert.equal(a.G[0], b.G[0]);
  assert.ok(Math.abs(b.RGB[0] - a.RGB[0] * 1.4) < 1e-5);
});

test('empty buffer resolves to empty grid', () => {
  const s = makeSub(3, 3, 2, 2);
  const g = makeGrid(3, 3);
  resolve(s, g);
  assert.ok(Array.from(g.G).every(v => v === -1));
});

test('fully covered bright cell gets a dense glyph, dim cell a lighter one', () => {
  const s = makeSub(2, 1, 4, 4);
  tri(s, V(0, 0, 1, 1), V(4, 0, 1, 1), V(4, 4, 1, 1), 1);
  tri(s, V(0, 0, 1, 1), V(4, 4, 1, 1), V(0, 4, 1, 1), 1);
  tri(s, V(4, 0, 1, 0.15), V(8, 0, 1, 0.15), V(8, 4, 1, 0.15), 1);
  tri(s, V(4, 0, 1, 0.15), V(8, 4, 1, 0.15), V(4, 4, 1, 0.15), 1);
  const g = makeGrid(2, 1);
  resolve(s, g);
  assert.ok(g.G[0] > g.G[1], `${GLYPHS[g.G[0]]} vs ${GLYPHS[g.G[1]]}`);
});
