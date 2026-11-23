import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FORE, HIND, buildWing, flapAngle, makeButterfly, poseAt, drawButterfly } from '../src/butterfly.js';
import { makeCamera } from '../src/v3.js';
import { makeSub } from '../src/raster.js';

const DEG = Math.PI / 180;

test('flapAngle: top +70deg at phase 0, bottom -25deg at 0.4', () => {
  assert.ok(Math.abs(flapAngle(0) - 70 * DEG) < 1e-6);
  assert.ok(Math.abs(flapAngle(0.4) - -25 * DEG) < 1e-6);
  let minP = 0, min = Infinity;
  for (let p = 0; p < 1; p += 0.001) { const a = flapAngle(p); if (a < min) { min = a; minP = p; } }
  assert.ok(Math.abs(minP - 0.4) < 0.01, 'downstroke takes 40% of the cycle, upstroke 60%');
});

test('flapAngle is continuous across the cycle seam', () => {
  assert.ok(Math.abs(flapAngle(0.9999) - flapAngle(0)) < 1e-3);
  for (let p = 0; p < 1; p += 0.002) assert.ok(Math.abs(flapAngle(p + 0.002) - flapAngle(p)) < 0.02);
});

test('wing meshes have only non-degenerate triangles and plausible area', () => {
  for (const shape of [FORE, HIND]) {
    const m = buildWing(shape, 14, 8);
    let total = 0;
    for (let k = 0; k < m.tris.length; k += 3) {
      const [a, b, c] = [m.tris[k], m.tris[k + 1], m.tris[k + 2]];
      const ax = m.pos[a * 2], az = m.pos[a * 2 + 1], bx = m.pos[b * 2], bz = m.pos[b * 2 + 1], cx = m.pos[c * 2], cz = m.pos[c * 2 + 1];
      const area = Math.abs((bx - ax) * (cz - az) - (bz - az) * (cx - ax)) / 2;
      assert.ok(area > 1e-6);
      total += area;
    }
    assert.ok(total > 0.15 && total < 1.2, `area ${total}`);
  }
});

const path = t => [Math.sin(t * 0.7) * 1.5, Math.sin(t * 0.43) * 0.8, Math.cos(t * 0.31) * 1.2];

test('poseAt is deterministic', () => {
  const b = makeButterfly(5, {});
  assert.deepEqual(poseAt(b, 7.3, path), poseAt(b, 7.3, path));
});

test('poseAt orientation changes smoothly at 60 fps', () => {
  const b = makeButterfly(5, {});
  let prev = poseAt(b, 0, path);
  for (let t = 1 / 60; t < 20; t += 1 / 60) {
    const p = poseAt(b, t, path);
    let dy = Math.abs(p.yaw - prev.yaw); if (dy > Math.PI) dy = 2 * Math.PI - dy;
    assert.ok(dy < 0.15, `yaw jump ${dy} at ${t}`);
    assert.ok(Math.abs(p.roll - prev.roll) < 0.15, `roll jump at ${t}`);
    assert.ok(Math.abs(p.fore - prev.fore) < 0.6, `flap jump at ${t}`);
    prev = p;
  }
});

test('hindwing lags the forewing', () => {
  const b = makeButterfly(5, { glides: [] });
  const t = (0.05 - b.phase0) / b.freq + 3 / b.freq;
  const p = poseAt(b, t, path);
  assert.ok(p.hind > p.fore, 'just after the top the forewing is already lower than the hindwing');
});

test('a flat butterfly seen from above covers left and right equally', () => {
  const s = makeSub(60, 40, 2, 2);
  const cam = makeCamera({ pos: [0, 6, 0.001], target: [0, 0, 0], fovY: 0.7, w: s.w, h: s.h });
  const b = makeButterfly(1, { size: 1 });
  const pose = { pos: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, fore: 0, hind: 0, flex: 0, open: 1 };
  drawButterfly(s, cam, b, pose, [0, 1, 0], 1);
  let L = 0, R = 0;
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.id[y * s.w + x] >= 0) (x < s.w / 2 ? L++ : R++);
  assert.ok(L > 200, `coverage ${L}`);
  assert.ok(Math.abs(L - R) / (L + R) < 0.05, `L ${L} R ${R}`);
});
