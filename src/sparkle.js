import { hash, clamp01 } from './util.js';
import { project } from './v3.js';
import { gid } from './glyphs.js';
import { gridAdd } from './grid.js';

export const LIGHT = (() => { const v = [-0.45, 0.75, 0.5], l = Math.hypot(...v); return v.map(x => x / l); })();
const SPARK = ['.', '·', '+', '*', '✦'].map(gid);

export function drawSparks(grid, view, cam, parts, tint = [0.8, 0.92, 1]) {
  const o = [0, 0, 0];
  for (const p of parts) {
    if (!project(cam, [p.x, p.y, p.z], o)) continue;
    const c = Math.floor(o[0] / view.SX), r = Math.floor(o[1] / view.SY);
    if (c < 0 || r < 0 || c >= grid.cols || r >= grid.rows) continue;
    const a = clamp01(p.a * (0.6 + 0.6 * p.s));
    const gi = SPARK[Math.min(4, Math.floor(a * 4.6))];
    gridAdd(grid, r * grid.cols + c, gi, tint[0] * a, tint[1] * a, tint[2] * a);
  }
}

export function trail(path, t, seed, opt = {}) {
  const rate = opt.rate ?? 30, life = opt.life ?? 1.6, from = opt.from ?? -Infinity, to = opt.to ?? Infinity;
  const spread = opt.spread ?? 0.06, fall = opt.fall ?? 0.14;
  const out = [];
  const k0 = Math.ceil((t - life) * rate), k1 = Math.floor(t * rate);
  for (let k = k0; k <= k1; k++) {
    const tb = k / rate;
    if (tb < from || tb > to) continue;
    const age = t - tb;
    if (age < 0 || age > life) continue;
    const h1 = hash(k, seed, 1), h2 = hash(k, seed, 2), h3 = hash(k, seed, 3), h4 = hash(k, seed, 4);
    const p = path(tb);
    const vx = (h1 - 0.5) * 0.12, vy = -fall * (0.5 + h2), vz = (h3 - 0.5) * 0.12;
    const tw = Math.sin(age * 9 + h4 * 6.283);
    const a = Math.pow(1 - age / life, 1.4) * (0.55 + 0.45 * tw * tw);
    out.push({
      k,
      x: p[0] + (h1 - 0.5) * spread + vx * age,
      y: p[1] + (h2 - 0.5) * spread + vy * age,
      z: p[2] + (h3 - 0.5) * spread + vz * age,
      a,
      s: h4,
    });
  }
  return out;
}
