export function makeSub(cols, rows, SX, SY) {
  const w = cols * SX, h = rows * SY, n = w * h;
  const s = {
    cols, rows, SX, SY, w, h,
    z: new Float32Array(n), lum: new Float32Array(n), rgb: new Float32Array(n * 3),
    id: new Int16Array(n), mark: new Uint8Array(n),
  };
  subClear(s);
  return s;
}

export function subClear(s) {
  s.z.fill(Infinity);
  s.id.fill(-1);
  s.mark.fill(0);
}

export function tri(s, A, B, C, id, mode = 0) {
  const ax = A[0], ay = A[1], bx = B[0], by = B[1], cx = C[0], cy = C[1];
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (!(Math.abs(area) > 1e-9)) return;
  const inv = 1 / area;
  let x0 = Math.floor(Math.min(ax, bx, cx)), x1 = Math.ceil(Math.max(ax, bx, cx));
  let y0 = Math.floor(Math.min(ay, by, cy)), y1 = Math.ceil(Math.max(ay, by, cy));
  if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0;
  if (x1 > s.w) x1 = s.w; if (y1 > s.h) y1 = s.h;
  if (x0 >= x1 || y0 >= y1) return;
  const { w, z, lum, rgb, mark } = s;
  const ids = s.id;
  const dax = -(cy - by) * inv, dbx = -(ay - cy) * inv;
  const Az = A[2], Bz = B[2], Cz = C[2], dzx = dax * Az + dbx * Bz - (dax + dbx) * Cz;
  for (let y = y0; y < y1; y++) {
    const py = y + 0.5, px0 = x0 + 0.5;
    let wa = ((bx - px0) * (cy - py) - (by - py) * (cx - px0)) * inv;
    let wb = ((cx - px0) * (ay - py) - (cy - py) * (ax - px0)) * inv;
    let d = wa * Az + wb * Bz + (1 - wa - wb) * Cz;
    let i = y * w + x0;
    for (let x = x0; x < x1; x++, i++, wa += dax, wb += dbx, d += dzx) {
      const wc = 1 - wa - wb;
      if (wa < -1e-9 || wb < -1e-9 || wc < -1e-9) continue;
      if (d >= z[i]) continue;
      z[i] = d;
      ids[i] = id;
      lum[i] = wa * A[3] + wb * B[3] + wc * C[3];
      const o = i * 3;
      rgb[o] = wa * A[4] + wb * B[4] + wc * C[4];
      rgb[o + 1] = wa * A[5] + wb * B[5] + wc * C[5];
      rgb[o + 2] = wa * A[6] + wb * B[6] + wc * C[6];
      const m7 = wa * A[7] + wb * B[7] + wc * C[7];
      if (mode === 1) {
        const u = wa * A[8] + wb * B[8] + wc * C[8];
        const k = Math.round(m7);
        mark[i] = u > 0.965 ? 1 : 0;
        if (u > 0.14 && u < 0.86 && k >= 1 && k <= 5 && Math.abs(m7 - k) < 0.07) {
          lum[i] *= 0.72; rgb[o] *= 0.8; rgb[o + 1] *= 0.8; rgb[o + 2] *= 0.85;
        }
      } else mark[i] = m7 > 0.5 ? 1 : 0;
    }
  }
}

export function seg(s, x0, y0, z0, x1, y1, z1, l, r, g, b, id) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 1.5));
  const { w, h, z, lum, rgb, mark } = s;
  for (let k = 0; k <= steps; k++) {
    const u = k / steps;
    const x = Math.floor(x0 + (x1 - x0) * u), y = Math.floor(y0 + (y1 - y0) * u);
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const i = y * w + x, d = z0 + (z1 - z0) * u;
    if (d >= z[i]) continue;
    z[i] = d; s.id[i] = id; lum[i] = l; mark[i] = 1;
    const o = i * 3;
    rgb[o] = r; rgb[o + 1] = g; rgb[o + 2] = b;
  }
}
