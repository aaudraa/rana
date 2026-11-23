import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeGrid, gridClear, gridPut, gridAdd } from '../src/grid.js';

test('makeGrid sizes buffers', () => {
  const g = makeGrid(4, 3);
  assert.equal(g.N, 12);
  assert.equal(g.G.length, 12);
  assert.equal(g.RGB.length, 36);
});

test('gridClear empties every cell', () => {
  const g = makeGrid(4, 3);
  gridPut(g, 5, 2, 1, 1, 1);
  gridClear(g);
  assert.ok(Array.from(g.G).every(v => v === -1));
});

test('gridPut writes glyph and colour', () => {
  const g = makeGrid(2, 2);
  gridPut(g, 3, 7, 0.1, 0.2, 0.3);
  assert.equal(g.G[3], 7);
  assert.deepEqual(Array.from(g.RGB.subarray(9, 12)).map(v => +v.toFixed(3)), [0.1, 0.2, 0.3]);
});

test('gridAdd keeps the brighter cell', () => {
  const g = makeGrid(2, 2);
  gridAdd(g, 0, 4, 0.9, 0.9, 0.9);
  gridAdd(g, 0, 5, 0.1, 0.1, 0.1);
  assert.equal(g.G[0], 4);
  gridAdd(g, 1, 5, 0.1, 0.1, 0.1);
  assert.equal(g.G[1], 5);
  gridAdd(g, 1, 6, 0.5, 0.5, 0.5);
  assert.equal(g.G[1], 6);
});
