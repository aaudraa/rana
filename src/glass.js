import { TAU, clamp01, smooth, easeOut, hash, mulberry } from './util.js';
import { HITS, HIT_T, hitIndex, T } from './timeline.js';
import { orientId, rampId, gid } from './glyphs.js';
import { gridAdd } from './grid.js';

const NH = HITS.length;
const VIS = HITS.map(([, w]) => 0.45 + 0.55 * w);
export const RING_R = [0.045, 0.085, 0.14, 0.21, 0.3, 0.41, 0.54];
const RING_HIT = [3, 8, 14, 22, 32, 45, 60];
const DASH = gid('-'), LOW = gid('_');
const CRUSH = ['%', '8', 'B', '$', '&', '#', 'Q', '@'].map(gid);
const DUST = ['.', "'", ',', '`'].map(gid);
const ICE = [0.8, 0.9, 1.0];

function walk(r, x0, y0, ang, len, step, wiggle) {
  let a = ang, x = x0, y = y0, d = 0;
  const pts = [[x, y]], acc = [0];
  while (d < len - 1e-9) {
    a += (r() - 0.5) * wiggle + (ang - a) * 0.3;
    const s = Math.min(step, len - d);
    x += Math.cos(a) * s; y += Math.sin(a) * s; d += s;
    pts.push([x, y]); acc.push(d);
  }
  return { pts, acc, len };
}

export function pointAt(p, d) {
  const { pts, acc } = p;
  let m = 0;
  while (m < acc.length - 2 && acc[m + 1] < d) m++;
  const f = clamp01((d - acc[m]) / Math.max(1e-9, acc[m + 1] - acc[m]));
  return [pts[m][0] + (pts[m + 1][0] - pts[m][0]) * f, pts[m][1] + (pts[m + 1][1] - pts[m][1]) * f];
}

export function buildCracks(seed) {
  const r = mulberry(seed * 977 + 3);
  const order = [0, 6, 1, 7, 3, 9, 2, 10, 4, 8, 5, 11];
  const radials = order.map((j, idx) => {
    const angle = Math.PI + (j * TAU) / 12 + (idx < 2 ? (r() - 0.5) * 0.1 : (r() - 0.5) * 0.24);
    const c = Math.cos(angle);
    const Lmax = c < -0.3 ? 0.75 + 0.25 * r() : c > 0.3 ? 0.35 + 0.15 * r() : 0.6 + 0.25 * r();
    const s = idx < 2 ? 0 : Math.min(NH - 1, idx - 1 + (idx > 6 ? (idx - 6) * 2 : 0));
    const w = walk(r, Math.cos(angle) * 0.008, Math.sin(angle) * 0.008, angle, Lmax, 0.022, 0.32);
    return { angle, Lmax, s, cum: new Float32Array(NH), final: Lmax, ...w, sel: r() };
  });
  const raw = radials.map(() => 0);
  for (let j = 0; j < NH; j++) {
    const live = radials.map((p, i) => i).filter(i => radials[i].s <= j);
    const fresh = live.filter(i => radials[i].s === j);
    const n = Math.max(fresh.length, 1 + Math.round(2.5 * HITS[j][1]));
    const rest = live.filter(i => radials[i].s !== j)
      .sort((a, b) => (raw[a] / radials[a].Lmax + 0.6 * hash(a, j, 5)) - (raw[b] / radials[b].Lmax + 0.6 * hash(b, j, 5)));
    const pick = fresh.concat(rest).slice(0, n);
    for (const i of pick) raw[i] += VIS[j] * (radials[i].s === j ? 1.4 : 1);
    radials.forEach((p, i) => { p.cum[j] = raw[i]; });
  }
  radials.forEach(p => {
    const tot = p.cum[NH - 1] || 1;
    for (let j = 0; j < NH; j++) p.cum[j] = (p.cum[j] / tot) * p.Lmax;
  });
  const branches = [];
  radials.forEach((p, i) => {
    if (r() > 0.85) return;
    const start = p.Lmax * (0.3 + 0.35 * r());
    const [x, y] = pointAt(p, start);
    const a = p.angle + (r() < 0.5 ? -1 : 1) * (0.35 + 0.3 * r());
    branches.push({ parent: i, start, ...walk(r, x, y, a, p.Lmax * (0.15 + 0.2 * r()), 0.02, 0.4) });
  });
  const byAngle = radials.map((p, i) => [((p.angle % TAU) + TAU) % TAU, i]).sort((a, b) => a[0] - b[0]).map(v => v[1]);
  const rings = [], perHit = new Map();
  RING_R.forEach((rho, jr) => {
    for (let q = 0; q < byAngle.length; q++) {
      if (r() > 0.78) continue;
      const a = byAngle[q], b = byAngle[(q + 1) % byAngle.length];
      let k = Math.min(NH - 1, RING_HIT[jr] + Math.floor(r() * 4));
      while (k < NH && !(radials[a].cum[k] >= rho && radials[b].cum[k] >= rho && VIS[k] >= 0.6 && (perHit.get(k) || 0) < 2)) k++;
      if (k >= NH) continue;
      perHit.set(k, (perHit.get(k) || 0) + 1);
      const pa = pointAt(radials[a], rho), pb = pointAt(radials[b], rho);
      const aa = Math.atan2(pa[1], pa[0]);
      let ab = Math.atan2(pb[1], pb[0]);
      while (ab < aa) ab += TAU;
      if (ab - aa > Math.PI) continue;
      const pts = [pa], acc = [0];
      const n = 5;
      for (let m = 1; m < n; m++) {
        const u = m / n, ang = aa + (ab - aa) * u, rr = rho * (0.93 + 0.04 * Math.abs(u - 0.5) * 2 + (r() - 0.5) * 0.03);
        pts.push([Math.cos(ang) * rr, Math.sin(ang) * rr]);
      }
      pts.push(pb);
      for (let m = 1; m < pts.length; m++) acc.push(acc[m - 1] + Math.hypot(pts[m][0] - pts[m - 1][0], pts[m][1] - pts[m - 1][1]));
      rings.push({ a, b, rho, k, pts, acc, len: acc[acc.length - 1] });
    }
  });
  const cumW = new Float32Array(NH);
  for (let j = 0; j < NH; j++) cumW[j] = (j ? cumW[j - 1] : 0) + VIS[j];
  return { radials, branches, rings, cumW };
}

function pulseAt(t) {
  let k = hitIndex(t, HIT_T) - 1, p = 0;
  while (k >= 0 && t - HIT_T[k] < 0.8) { p += VIS[k] * Math.exp(-(t - HIT_T[k]) / 0.16); k--; }
  return Math.min(1.4, p);
}

export function crackAt(cr, t) {
  const n = cr.radials.length;
  const tt = Math.min(t, T.shatter - 1e-6);
  const k = hitIndex(tt, HIT_T), j = k - 1;
  const reach = new Float32Array(n), base = new Float32Array(n);
  let grow = 0;
  if (k > 0) {
    grow = easeOut(clamp01((tt - HIT_T[j]) / 0.1));
    cr.radials.forEach((p, i) => {
      const prev = j > 0 ? p.cum[j - 1] : 0;
      base[i] = prev;
      reach[i] = prev + (p.cum[j] - prev) * grow;
    });
  }
  const breach = cr.branches.map(br => clamp01(((reach[br.parent] - br.start) * 1.2) / br.len) * br.len);
  const ringP = cr.rings.map(g => (g.k <= j ? easeOut(clamp01((tt - HIT_T[g.k] - 0.02) / 0.18)) : 0));
  const holeAt = jj => (jj < 0 ? 0 : 0.012 + 0.05 * Math.pow(cr.cumW[jj] / cr.cumW[NH - 1], 0.8));
  const hole = k ? holeAt(j - 1) + (holeAt(j) - holeAt(j - 1)) * grow : 0;
  const live = t < T.shatter && k > 0;
  const imp = live ? 4.5 * HITS[j][1] * HITS[j][1] * Math.exp(-(t - HIT_T[j]) / 0.1) : 0;
  const a = hash(k, 9, 1) * TAU;
  const trem = t < T.shatter ? 1.3 * smooth(30, T.shatter, t) : 0;
  const shake = [Math.cos(a) * imp + trem * Math.sin(t * 73), Math.sin(a) * imp + trem * Math.cos(t * 61)];
  return {
    k, reach, base, breach, ringP, hole, shake,
    flash: live ? pulseAt(t) : 0,
    leak: t < T.shatter ? Math.pow(smooth(29, T.shatter, t), 1.5) : 0,
    fade: 1 - smooth(T.shatter, T.shatter + 0.8, t),
  };
}

export function glassLayout(R) {
  const W = R.cols * R.CW, H = R.rows * R.CH;
  return { cols: R.cols, rows: R.rows, CW: R.CW, CH: R.CH, W, H, cx: 0.8 * W, cy: 0.42 * H, U: Math.min(W, H) };
}

function drawPoly(grid, L, p, reach, bright, fresh, freshB, glintAt) {
  const { pts, acc } = p;
  for (let m = 0; m + 1 < pts.length; m++) {
    if (acc[m] >= reach) break;
    const f = Math.min(1, (reach - acc[m]) / Math.max(1e-9, acc[m + 1] - acc[m]));
    const x0 = L.cx + pts[m][0] * L.U, y0 = L.cy + pts[m][1] * L.U;
    const x1 = x0 + (pts[m + 1][0] - pts[m][0]) * L.U * f, y1 = y0 + (pts[m + 1][1] - pts[m][1]) * L.U * f;
    const dx = x1 - x0, dy = y1 - y0;
    const g0 = orientId(Math.atan2(dy, dx));
    const steps = Math.ceil(Math.max(Math.abs(dx) / L.CW, Math.abs(dy) / L.CH) * 2) + 1;
    for (let s = 0; s <= steps; s++) {
      const u = s / steps, x = x0 + dx * u, y = y0 + dy * u;
      const c = Math.floor(x / L.CW), r = Math.floor(y / L.CH);
      if (c < 0 || r < 0 || c >= L.cols || r >= L.rows) continue;
      let gi = g0;
      if (gi === DASH && y / L.CH - r > 0.62) gi = LOW;
      const arc = acc[m] + (acc[m + 1] - acc[m]) * f * u;
      let b = bright;
      if (arc > fresh) b += freshB;
      if (glintAt >= 0 && Math.abs(arc - glintAt) < 0.03) b *= 1.9;
      b = Math.min(1.3, b);
      gridAdd(grid, r * L.cols + c, gi, ICE[0] * b, ICE[1] * b, ICE[2] * b);
    }
  }
}

export function drawGlass(grid, cr, st, L, t) {
  if (st.k === 0 || st.fade <= 0) return;
  const fade = st.fade, base = (0.42 + 0.55 * st.flash) * fade;
  cr.radials.forEach((p, i) => {
    if (st.reach[i] <= 0) return;
    const g = ((t * 0.28 + p.sel) % 1.5) * p.Lmax;
    drawPoly(grid, L, p, st.reach[i], base * (0.75 + 0.25 * p.sel), st.base[i], 0.6 * st.flash * fade, g < st.reach[i] ? g : -1);
  });
  cr.branches.forEach((br, j) => {
    if (st.breach[j] > 0) drawPoly(grid, L, br, st.breach[j], base * 0.7, Infinity, 0, -1);
  });
  cr.rings.forEach((g, j) => {
    if (st.ringP[j] > 0) drawPoly(grid, L, g, st.ringP[j] * g.len, base * 0.62, Infinity, 0, -1);
  });
  if (t < T.shatter && st.hole > 0) {
    const rx = st.hole * L.U, c0 = Math.floor((L.cx - 2 * rx) / L.CW), c1 = Math.ceil((L.cx + 2 * rx) / L.CW);
    const r0 = Math.floor((L.cy - 2 * rx) / L.CH), r1 = Math.ceil((L.cy + 2 * rx) / L.CH);
    const fl = Math.floor(t * 9);
    for (let r = Math.max(0, r0); r <= Math.min(L.rows - 1, r1); r++) {
      for (let c = Math.max(0, c0); c <= Math.min(L.cols - 1, c1); c++) {
        const d = Math.hypot((c + 0.5) * L.CW - L.cx, (r + 0.5) * L.CH - L.cy) / rx;
        if (d < 1) {
          const b = (0.75 + 0.25 * st.flash + 0.2 * st.leak) * (0.8 + 0.2 * hash(c, r, fl));
          gridAdd(grid, r * L.cols + c, rampId(0.72 + 0.28 * hash(c, r, fl + 1)), ICE[0] * b, ICE[1] * b, ICE[2] * b);
        } else if (d < 1.9 && hash(c, r, 7) < 0.55 - (d - 1) * 0.5) {
          const b = 0.42 * (1 + 0.5 * st.flash);
          gridAdd(grid, r * L.cols + c, CRUSH[Math.floor(hash(c, r, 8) * CRUSH.length)], ICE[0] * b, ICE[1] * b, ICE[2] * b);
        }
      }
    }
    for (let q = Math.max(0, st.k - 6); q < st.k; q++) {
      const age = t - HIT_T[q];
      if (age < 0 || age > 1.4 || HITS[q][1] < 0.6) continue;
      for (let p = 0; p < 9; p++) {
        const vx = (hash(q, p, 1) - 0.5) * 0.25, vy = -0.05 + hash(q, p, 2) * 0.12;
        const x = L.cx + (vx * age) * L.U, y = L.cy + (vy * age + 0.32 * age * age) * L.U;
        const c = Math.floor(x / L.CW), r = Math.floor(y / L.CH);
        if (c < 0 || r < 0 || c >= L.cols || r >= L.rows) continue;
        const b = 0.6 * (1 - age / 1.4);
        gridAdd(grid, r * L.cols + c, DUST[p % DUST.length], ICE[0] * b, ICE[1] * b, ICE[2] * b);
      }
    }
  }
}
