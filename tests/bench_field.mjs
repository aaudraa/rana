import { makeFlock } from '../src/flock.js';
import { renderField, fieldState } from '../src/field.js';
import { makeView } from '../src/scene.js';
import { makeGrid, gridClear } from '../src/grid.js';
const flock = makeFlock(3);
for (const R of [{ cols: 111, rows: 120, CW: 7, CH: 14, W: 777, H: 1680 }, { cols: 290, rows: 81, CW: 6.62, CH: 13.33, W: 1920, H: 1080 }]) {
  const v = makeView(R), g = makeGrid(R.cols, R.rows);
  const S = fieldState(v, flock);
  for (const t0 of [57, 70]) {
    for (let i = 0; i < 10; i++) { gridClear(g); renderField(t0 + i / 30, v, g, null, flock); }
    const n = 60, a = performance.now();
    for (let i = 0; i < n; i++) { gridClear(g); renderField(t0 + i / 30, v, g, null, flock); }
    console.log(`${R.cols}x${R.rows} t=${t0}: ${((performance.now() - a) / n).toFixed(1)} ms/frame, ${S.field.back.length + 22} tulips`);
  }
}
