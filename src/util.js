export const TAU = Math.PI * 2;
export const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, u) => a + (b - a) * u;
export const smoothU = u => u * u * (3 - 2 * u);
export const smooth = (a, b, x) => smoothU(clamp01((x - a) / (b - a)));
export const easeOut = u => 1 - (1 - u) * (1 - u) * (1 - u);
export const easeInOut = u => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);

export function hash(a, b, c) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul((c | 0) + 0x3c6ef372, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function mulberry(a) {
  a = a >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function spline(keys) {
  const n = keys.length;
  const tan = keys.map((k, i) => {
    const a = keys[Math.max(0, i - 1)], b = keys[Math.min(n - 1, i + 1)];
    const dt = b[0] - a[0] || 1;
    return [(b[1] - a[1]) / dt, (b[2] - a[2]) / dt, (b[3] - a[3]) / dt];
  });
  return t => {
    if (t <= keys[0][0]) return keys[0].slice(1);
    if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
    let i = 0;
    while (keys[i + 1][0] < t) i++;
    const a = keys[i], b = keys[i + 1], h = b[0] - a[0], u = (t - a[0]) / h;
    const u2 = u * u, u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = -2 * u3 + 3 * u2, h11 = u3 - u2;
    return [1, 2, 3].map(j => h00 * a[j] + h10 * h * tan[i][j - 1] + h01 * b[j] + h11 * h * tan[i + 1][j - 1]);
  };
}

export function sines(seed, n, fMin, fMax) {
  const r = mulberry(seed * 7919 + 17);
  const f = [], p = [], a = [];
  let sum = 0;
  for (let i = 0; i < n; i++) {
    f.push(TAU * (fMin + (fMax - fMin) * r()));
    p.push(TAU * r());
    const ai = 0.5 + 0.5 * r();
    a.push(ai);
    sum += ai;
  }
  for (let i = 0; i < n; i++) a[i] /= sum;
  return t => {
    let v = 0;
    for (let i = 0; i < n; i++) v += a[i] * Math.sin(f[i] * t + p[i]);
    return v;
  };
}
