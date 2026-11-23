import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCamera, project, unproject } from '../src/v3.js';
import { makeFlock, flightPath, inFrame, storyCamera, holeWorld } from '../src/flock.js';
import { buildShards, shardAt } from '../src/shards.js';
import { buildCracks } from '../src/glass.js';
import { T, BIRTHS } from '../src/timeline.js';

const views = [
  { w: 333, h: 480, px: 0.67 },
  { w: 864, h: 324, px: 0.67 },
];

test('unproject inverts project', () => {
  const cam = makeCamera({ pos: [0.3, 0.2, 6], target: [0, 0, 0], fovY: 0.75, w: 300, h: 500, px: 0.7 });
  const o = [0, 0, 0];
  project(cam, [0.7, -0.4, 1.2], o);
  const p = unproject(cam, o[0], o[1], o[2]);
  assert.ok(Math.hypot(p[0] - 0.7, p[1] + 0.4, p[2] - 1.2) < 1e-6);
});

test('the hole projects to the glass centre on screen', () => {
  for (const v of views) {
    const cam = storyCamera(v);
    const o = [0, 0, 0];
    project(cam, holeWorld(cam), o);
    assert.ok(Math.abs(o[0] / v.w - 0.8) < 0.01 && Math.abs(o[1] / v.h - 0.42) < 0.01);
  }
});

test('butterflies stay in frame during free flight', () => {
  for (const v of views) {
    const cam = storyCamera(v);
    const flock = makeFlock(3);
    for (const b of flock) {
      let inside = 0, total = 0;
      for (let t = 41; t < 52; t += 0.1) { total++; if (inFrame(cam, flightPath(b, t, cam), 0.02)) inside++; }
      assert.ok(inside / total >= 0.9, `butterfly ${b.index} in frame ${(100 * inside / total).toFixed(0)}% on ${v.w}x${v.h}`);
    }
  }
});

test('births follow the timeline and the first one is the white one', () => {
  const flock = makeFlock(3);
  assert.equal(flock.length, 22);
  assert.deepEqual(flock.map(b => b.birth), BIRTHS);
  assert.equal(flock[0].white, true);
  assert.equal(flock.filter(b => b.white).length, 1);
});

test('butterflies keep their distance', () => {
  const cam = storyCamera(views[0]);
  const flock = makeFlock(3);
  let sum = 0, n = 0;
  for (let t = 42; t < 52; t += 0.5) {
    const ps = flock.map(b => flightPath(b, t, cam));
    ps.forEach((p, i) => {
      let m = Infinity;
      ps.forEach((q, j) => { if (i !== j) m = Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); });
      sum += m / flock[i].size; n++;
    });
  }
  assert.ok(sum / n > 1.5, `mean nearest distance ${(sum / n).toFixed(2)} sizes`);
});

test('emergence path is continuous through birth', () => {
  const cam = storyCamera(views[0]);
  const b = makeFlock(3)[4];
  for (let t = b.birth - 0.2; t < b.birth + 3; t += 1 / 60) {
    const a = flightPath(b, t, cam), c = flightPath(b, t + 1 / 60, cam);
    assert.ok(Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]) < 0.08, `jump at ${t.toFixed(2)}`);
  }
});

test('one butterfly makes a close pass to the camera between 44 and 47 s', () => {
  const cam = storyCamera(views[0]);
  const flock = makeFlock(3);
  const minDist = b => { let m = Infinity; for (let t = 44; t < 47; t += 0.05) { const p = flightPath(b, t, cam); m = Math.min(m, Math.hypot(p[0] - cam.pos[0], p[1] - cam.pos[1], p[2] - cam.pos[2])); } return m; };
  const d = flock.map(minDist);
  assert.ok(Math.min(...d) < 2.6);
  assert.equal(d.filter(x => x < 2.6).length, 1);
});

test('shards fly out after the shatter and are gone by 39.6 s', () => {
  const cam = storyCamera(views[0]);
  const shards = buildShards(buildCracks(7), cam);
  assert.ok(shards.length >= 20);
  assert.equal(shardAt(shards[0], 36.9).visible, false);
  assert.equal(shardAt(shards[0], 37.3).visible, true);
  assert.ok(shards.every(s => !shardAt(s, 39.6).visible));
  const a = shardAt(shards[3], 37.2).pos, b = shardAt(shards[3], 38.2).pos;
  assert.ok(b[2] > a[2], 'shards move toward the camera');
});
