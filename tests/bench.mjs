import { makeSub, subClear } from '../src/raster.js';
import { resolve } from '../src/cells.js';
import { makeGrid } from '../src/grid.js';
import { makeFlock, flightPath, storyCamera } from '../src/flock.js';
import { poseAt, drawButterfly } from '../src/butterfly.js';
const [cols, rows] = (process.argv[2] || '111x120').split('x').map(Number);
const sub = makeSub(cols, rows, 3, 4), grid = makeGrid(cols, rows);
const cam = storyCamera({ w: sub.w, h: sub.h, px: 0.67 });
const flock = makeFlock(3), L = [-0.45, 0.75, 0.5];
const frame = t => {
  subClear(sub);
  for (const b of flock) { if (t <= b.birth) continue; const p = tt => flightPath(b, tt, cam); drawButterfly(sub, cam, b, poseAt(b, t, p), L, b.index + 1, {}); }
  resolve(sub, grid, { ax: 2.3, ay: 3.5, dither: 0.1 });
};
for (let i = 0; i < 20; i++) frame(42 + i / 30);
const n = 120, t0 = performance.now();
for (let i = 0; i < n; i++) frame(42 + i / 30);
console.log(`${cols}x${rows}: ${((performance.now() - t0) / n).toFixed(2)} ms/frame (22 butterflies + resolve)`);
