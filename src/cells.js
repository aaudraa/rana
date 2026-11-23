import { rampId, orientId, gid } from './glyphs.js';
import { hash } from './util.js';

const DOT_ID = gid('.'), TICK_ID = gid("'"), DASH_ID = gid('-'), LOW_ID = gid('_');

export function resolve(s, grid, opt = {}) {
  const { SX, SY, w, cols, rows } = s;
  const ax = opt.ax || 1, ay = opt.ay || 1;
  const minCov = opt.minCov ?? 0.15, gamma = opt.gamma ?? 0.85, gain = opt.gain ?? 1, dither = opt.dither ?? 0, bright = opt.bright ?? 1;
  const total = SX * SY;
  const cxm = (SX - 1) / 2, cym = (SY - 1) / 2;
  const { id, lum, rgb, mark } = s;
  const G = grid.G, RGB = grid.RGB;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let n = 0, L = 0, R_ = 0, Gc = 0, B = 0, sx = 0, sy = 0;
      let m = 0, mx = 0, my = 0, mxx = 0, myy = 0, mxy = 0;
      const base = r * SY * w + c * SX;
      for (let j = 0; j < SY; j++) {
        let i = base + j * w;
        for (let k = 0; k < SX; k++, i++) {
          if (id[i] < 0) continue;
          n++;
          L += lum[i];
          const o = i * 3;
          R_ += rgb[o]; Gc += rgb[o + 1]; B += rgb[o + 2];
          const dx = (k - cxm) * ax, dy = (j - cym) * ay;
          sx += dx; sy += dy;
          if (mark[i]) { m++; mx += dx; my += dy; mxx += dx * dx; myy += dy * dy; mxy += dx * dy; }
        }
      }
      const gi = grid.cols * r + c;
      if (gi >= G.length) continue;
      if (n === 0) { G[gi] = -1; continue; }
      const cov = n / total;
      L /= n; R_ /= n; Gc /= n; B /= n;
      let glyph;
      if (m >= 2 && m >= 0.12 * total) {
        mx /= m; my /= m;
        const vxx = mxx / m - mx * mx, vyy = myy / m - my * my, vxy = mxy / m - mx * my;
        glyph = orientId(0.5 * Math.atan2(2 * vxy, vxx - vyy));
      } else if (cov < minCov) {
        if (L * gain < 0.05) { G[gi] = -1; continue; }
        glyph = L > 0.5 ? TICK_ID : DOT_ID;
      } else if (cov < 0.9) {
        glyph = orientId(Math.atan2(sy / n, sx / n) + Math.PI / 2);
        if (glyph === DASH_ID && ((sy > 0 && cov < 0.45) || (sy < 0 && cov > 0.55))) glyph = LOW_ID;
      } else {
        const d = Math.pow(Math.min(1, L * gain), gamma) + (dither ? (hash(c, r, 5) - 0.5) * 2 * dither : 0);
        glyph = rampId(d);
      }
      const k = (0.35 + 0.65 * Math.min(1, cov)) * gain * bright;
      G[gi] = glyph;
      RGB[gi * 3] = R_ * k; RGB[gi * 3 + 1] = Gc * k; RGB[gi * 3 + 2] = B * k;
    }
  }
}
