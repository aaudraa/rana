import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spline } from '../src/util.js';
import { trail } from '../src/sparkle.js';

test('spline passes through its keys', () => {
  const f = spline([[0, 0, 0, 0], [1, 1, 2, 3], [2, 0, 0, 1]]);
  assert.deepEqual(f(1).map(v => +v.toFixed(6)), [1, 2, 3]);
  assert.deepEqual(f(-5).map(v => +v.toFixed(6)), [0, 0, 0]);
  assert.deepEqual(f(9).map(v => +v.toFixed(6)), [0, 0, 1]);
});

test('spline is continuous', () => {
  const f = spline([[0, 0, 0, 0], [1, 1, 2, 3], [2, 0, 0, 1], [3, 2, 1, 0]]);
  for (let t = 0; t < 3; t += 0.01) {
    const a = f(t), b = f(t + 0.01);
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.1);
  }
});

const path = t => [t * 0.5, Math.sin(t), 0];

test('trail is deterministic and bounded', () => {
  const a = trail(path, 6.2, 3, { rate: 30, life: 1.6 });
  const b = trail(path, 6.2, 3, { rate: 30, life: 1.6 });
  assert.deepEqual(a, b);
  assert.ok(a.length > 0 && a.length <= 30 * 1.6 + 2);
  for (const p of a) assert.ok(p.a >= 0 && p.a <= 1);
});

test('trail particles keep their identity between frames', () => {
  const a = trail(path, 6.2, 3, { rate: 30, life: 1.6 });
  const b = trail(path, 6.2 + 1 / 60, 3, { rate: 30, life: 1.6 });
  const ida = new Set(a.map(p => p.k));
  const shared = b.filter(p => ida.has(p.k));
  assert.ok(shared.length >= a.length - 2);
});

test('no trail before the start time', () => {
  assert.equal(trail(path, 1.0, 3, { rate: 30, life: 1.6, from: 2 }).length, 0);
});
