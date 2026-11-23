import { test } from 'node:test';
import assert from 'node:assert/strict';
import { smooth, sines, clamp01, mulberry } from '../src/util.js';
import { orientGlyph, gid, GLYPHS, RAMP } from '../src/glyphs.js';

test('smooth is the smoothstep midpoint at 0.5', () => {
  assert.equal(smooth(0, 1, 0.5), 0.5);
  assert.equal(smooth(0, 1, -1), 0);
  assert.equal(smooth(0, 1, 2), 1);
});

test('clamp01 clamps', () => {
  assert.equal(clamp01(-0.2), 0);
  assert.equal(clamp01(1.7), 1);
  assert.equal(clamp01(0.3), 0.3);
});

test('sines is deterministic for a seed and stays in [-1,1]', () => {
  const a = sines(7, 4, 0.05, 0.4), b = sines(7, 4, 0.05, 0.4), c = sines(8, 4, 0.05, 0.4);
  for (let t = 0; t < 30; t += 0.37) {
    assert.equal(a(t), b(t));
    assert.ok(a(t) >= -1 && a(t) <= 1);
  }
  assert.notEqual(a(3.3), c(3.3));
});

test('sines is smooth at 60 fps', () => {
  const f = sines(3, 5, 0.05, 0.5);
  for (let t = 0; t < 20; t += 1 / 60) assert.ok(Math.abs(f(t + 1 / 60) - f(t)) < 0.05);
});

test('mulberry is deterministic', () => {
  const r1 = mulberry(42), r2 = mulberry(42);
  for (let i = 0; i < 5; i++) assert.equal(r1(), r2());
});

test('orientGlyph maps screen angles (y down) to line glyphs', () => {
  assert.equal(orientGlyph(0), '-');
  assert.equal(orientGlyph(Math.PI / 2), '|');
  assert.equal(orientGlyph(Math.PI / 4), '\\');
  assert.equal(orientGlyph(3 * Math.PI / 4), '/');
  assert.equal(orientGlyph(Math.PI), '-');
  assert.equal(orientGlyph(-Math.PI / 4), '/');
});

test('every glyph used by the ramp and orientations has an id', () => {
  for (const ch of RAMP + '-|/\\_') assert.ok(gid(ch) >= 0, ch);
  assert.equal(GLYPHS[gid('/')], '/');
});
