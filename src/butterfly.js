import { TAU, clamp, clamp01, lerp, smooth, mulberry } from './util.js';
import { eulerMat, mulMV, project } from './v3.js';
import { tri, seg } from './raster.js';

const DEG = Math.PI / 180;

export const FORE = {
  origin: [0.03, 0.0],
  pts: [[0.06, 0.09], [0.32, 0.27], [0.72, 0.4], [1.04, 0.42], [1.12, 0.32], [1.04, 0.08], [0.92, -0.12], [0.8, -0.26], [0.52, -0.26], [0.24, -0.18], [0.06, -0.09]],
  veins: [0.2, 0.33, 0.46, 0.6, 0.74],
  outer: [0.3, 0.72],
};
export const HIND = {
  origin: [0.03, -0.12],
  pts: [[0.06, -0.04], [0.36, -0.07], [0.7, -0.17], [0.88, -0.36], [0.86, -0.58], [0.68, -0.78], [0.43, -0.87], [0.22, -0.76], [0.1, -0.5], [0.05, -0.2]],
  veins: [0.18, 0.32, 0.46, 0.6, 0.74],
  outer: [0.12, 0.82],
  scallop: 7,
  eyes: [[0.68, 0.36, 0.1], [0.7, 0.62, 0.08]],
};

function catmull(p0, p1, p2, p3, u) {
  const u2 = u * u, u3 = u2 * u;
  return 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
}

function outline(shape, n) {
  const P = shape.pts, m = P.length, raw = [];
  for (let s = 0; s < m - 1; s++) {
    const a = P[Math.max(0, s - 1)], b = P[s], c = P[s + 1], d = P[Math.min(m - 1, s + 2)];
    for (let k = 0; k < 24; k++) {
      const u = k / 24;
      raw.push([catmull(a[0], b[0], c[0], d[0], u), catmull(a[1], b[1], c[1], d[1], u)]);
    }
  }
  raw.push(P[m - 1].slice());
  const acc = [0];
  for (let i = 1; i < raw.length; i++) acc.push(acc[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
  const L = acc[acc.length - 1], out = [];
  let j = 0;
  for (let k = 0; k <= n; k++) {
    const target = (k / n) * L;
    while (j < acc.length - 2 && acc[j + 1] < target) j++;
    const f = (target - acc[j]) / Math.max(1e-9, acc[j + 1] - acc[j]);
    out.push([lerp(raw[j][0], raw[j + 1][0], f), lerp(raw[j][1], raw[j + 1][1], f)]);
  }
  return out;
}

export function buildWing(shape, nu, nv) {
  const ring = outline(shape, nv);
  const [ox, oz] = shape.origin;
  const nVert = (nu + 1) * (nv + 1);
  const pos = new Float32Array(nVert * 2), uv = new Float32Array(nVert * 2), vp = new Float32Array(nVert);
  const albedo = new Float32Array(nVert), spots = new Float32Array(nVert), under = new Float32Array(nVert);
  const vk = [0, ...shape.veins, 1];
  for (let i = 0; i <= nu; i++) {
    const u = 0.04 + 0.96 * (i / nu);
    for (let k = 0; k <= nv; k++) {
      const v = k / nv;
      let rx = ring[k][0] - ox, rz = ring[k][1] - oz;
      if (shape.scallop) {
        const sc = 1 - 0.035 * Math.abs(Math.sin(v * Math.PI * shape.scallop)) * smooth(0.75, 1, u);
        rx *= sc; rz *= sc;
      }
      const q = i * (nv + 1) + k;
      pos[q * 2] = ox + rx * u; pos[q * 2 + 1] = oz + rz * u;
      uv[q * 2] = u; uv[q * 2 + 1] = v;
      const isOuter = v > shape.outer[0] && v < shape.outer[1];
      let j = 0;
      while (j < vk.length - 2 && v > vk[j + 1]) j++;
      vp[q] = j + (v - vk[j]) / (vk[j + 1] - vk[j]);
      let a = 0.9 - 0.18 * u;
      let sp = 0;
      if (isOuter && u > 0.8) {
        a = 0.28;
        const spot = Math.abs(Math.sin(v * Math.PI * 9)) > 0.93 && u > 0.86 && u < 0.95;
        if (spot) { a = 1.15; sp = 1; }
      }
      if (v < 0.07 || v > 0.95) a *= 0.7;
      albedo[q] = a; spots[q] = sp;
      let un = 0;
      if (shape.eyes) for (const [eu, ev, er] of shape.eyes) {
        const d = Math.hypot((u - eu) * 1.2, v - ev);
        if (Math.abs(d - er) < 0.025) un = 1;
        else if (d < er * 0.45) un = Math.max(un, 0.6);
      }
      under[q] = un;
    }
  }
  const tris = [];
  for (let i = 0; i < nu; i++) {
    for (let k = 0; k < nv; k++) {
      const a = i * (nv + 1) + k, b = a + 1, c = a + nv + 1, d = c + 1;
      for (const t of [[a, c, b], [b, c, d]]) {
        const [p, q, r] = t;
        const ar = (pos[q * 2] - pos[p * 2]) * (pos[r * 2 + 1] - pos[p * 2 + 1]) - (pos[q * 2 + 1] - pos[p * 2 + 1]) * (pos[r * 2] - pos[p * 2]);
        if (Math.abs(ar) > 2e-6) tris.push(p, q, r);
      }
    }
  }
  return { nu, nv, pos, uv, vp, albedo, spots, under, tris: new Uint16Array(tris) };
}

export function flapAngle(phase) {
  let p = phase % 1;
  if (p < 0) p += 1;
  const psi = p < 0.4 ? 0.5 * p / 0.4 : 0.5 + 0.5 * (p - 0.4) / 0.6;
  return 22.5 * DEG + 47.5 * DEG * Math.cos(TAU * psi);
}

function flapSlope(phase) {
  let p = phase % 1;
  if (p < 0) p += 1;
  const down = p < 0.4;
  const psi = down ? 0.5 * p / 0.4 : 0.5 + 0.5 * (p - 0.4) / 0.6;
  return -Math.sin(TAU * psi) * (down ? 1 : 0.66);
}

export function makeButterfly(seed, opts = {}) {
  const r = mulberry(seed * 2654435761 + 11);
  const b = {
    seed,
    size: opts.size ?? 0.42 * (0.85 + 0.3 * r()),
    freq: opts.freq ?? 2.2 + r(),
    phase0: r(),
    tint: r(),
    glides: [],
  };
  if (opts.glides) b.glides = opts.glides;
  else {
    let t = 0.8 + r() * 3;
    while (t < 240) {
      const len = 0.45 + 0.75 * r();
      b.glides.push([t, t + len]);
      t += len + 2.2 + 3 * r();
    }
  }
  b.openAt = opts.openAt || null;
  return b;
}

function glideAt(b, t) {
  let g = 0;
  for (const [a, e] of b.glides) {
    if (t < a - 0.3) break;
    if (t <= e + 0.3) g = Math.max(g, Math.min(smooth(a - 0.25, a + 0.05, t), 1 - smooth(e - 0.05, e + 0.25, t)));
  }
  return g;
}

export function poseAt(b, t, path) {
  const h = 0.06;
  const p0 = path(t - h), p1 = path(t), p2 = path(t + h);
  const vx = (p2[0] - p0[0]) / (2 * h), vy = (p2[1] - p0[1]) / (2 * h), vz = (p2[2] - p0[2]) / (2 * h);
  const ax = (p2[0] - 2 * p1[0] + p0[0]) / (h * h), az = (p2[2] - 2 * p1[2] + p0[2]) / (h * h);
  const hs = Math.hypot(vx, vz);
  const yaw = Math.atan2(vx, vz);
  const latA = ax * Math.cos(yaw) - az * Math.sin(yaw);
  const roll = clamp(-latA * 0.22, -35 * DEG, 35 * DEG) * smooth(0.05, 0.4, hs);
  const phase = b.phase0 + b.freq * t;
  const g = glideAt(b, t);
  let fore = flapAngle(phase), hind = flapAngle(phase - 0.08);
  fore = lerp(fore, 24 * DEG, g);
  hind = lerp(hind, 19 * DEG, g);
  const flex = -0.2 * flapSlope(phase) * (1 - g);
  const bob = 0.16 * b.size * Math.cos(TAU * (phase - 0.5)) * (1 - g);
  const pitch = 0.6 * Math.atan2(vy, Math.max(0.05, hs)) + 0.22 + 0.07 * Math.sin(TAU * phase) * (1 - g);
  const open = b.openAt ? clamp01(b.openAt(t)) : 1;
  const closed = 88 * DEG;
  return {
    pos: [p1[0], p1[1] + bob, p1[2]],
    yaw, pitch, roll,
    fore: lerp(closed, fore, open), hind: lerp(closed - 3 * DEG, hind, open),
    flex: flex * open, open, phase, speed: Math.hypot(vx, vy, vz),
  };
}

const MESH = {};
export function wingMeshes(lod) {
  if (!MESH[lod]) {
    const [nu, nv] = [[12, 22], [8, 14], [5, 9]][lod];
    const mk = shape => {
      const m = buildWing(shape, nu, nv), n = (nu + 1) * (nv + 1);
      m.W = new Float32Array(n * 3); m.S3 = new Float32Array(n * 3); m.sh = new Float32Array(n * 4);
      return m;
    };
    MESH[lod] = { fore: mk(FORE), hind: mk(HIND) };
  }
  return MESH[lod];
}

function ellipsoid(cx, cy, cz, rx, ry, rz, nl, na) {
  const v = [];
  for (let i = 0; i <= nl; i++) {
    const th = (i / nl) * Math.PI;
    for (let k = 0; k <= na; k++) {
      const ph = (k / na) * TAU;
      v.push([cx + rx * Math.sin(th) * Math.cos(ph), cy + ry * Math.sin(th) * Math.sin(ph), cz + rz * Math.cos(th)]);
    }
  }
  const t = [];
  for (let i = 0; i < nl; i++) for (let k = 0; k < na; k++) {
    const a = i * (na + 1) + k, b = a + 1, c = a + na + 1, d = c + 1;
    t.push(a, c, b, b, c, d);
  }
  return { v, t, c: [cx, cy, cz] };
}
const BODY = [
  ellipsoid(0, 0, 0.0, 0.075, 0.075, 0.15, 6, 8),
  ellipsoid(0, -0.01, -0.41, 0.048, 0.048, 0.34, 6, 8),
  ellipsoid(0, 0.012, 0.18, 0.058, 0.058, 0.058, 5, 8),
];

const TOP_DEEP = [0.3, 0.58, 1.0], TOP_ICE = [0.86, 0.96, 1.0], UNDER = [0.6, 0.76, 1.0], BODY_C = [0.5, 0.6, 0.76];
const tmp = [0, 0, 0], tmp2 = [0, 0, 0], Pq = [0, 0, 0], Nq = [0, 0, 0];
const HINGE = 0.035;

export function wingLocal(m, q, theta, flex, sgn, out) {
  const x = m.pos[q * 2], z = m.pos[q * 2 + 1], u = m.uv[q * 2], v = m.uv[q * 2 + 1];
  const s = Math.max(0, x - HINGE);
  const th = theta + flex * (s / 1.1) * (s / 1.1);
  const camber = 0.045 * Math.sin(Math.PI * Math.min(1, u)) * Math.sin(Math.PI * v);
  out[0] = sgn * (HINGE + s * Math.cos(th) - camber * Math.sin(th));
  out[1] = s * Math.sin(th) + camber * Math.cos(th);
  out[2] = z;
  return out;
}

export function shadeVertex(P, N, cam, L, alb, kind, spot, eye, fog, out, o) {
  let vx = cam.pos[0] - P[0], vy = cam.pos[1] - P[1], vz = cam.pos[2] - P[2];
  const vl = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
  vx /= vl; vy /= vl; vz /= vl;
  let nx = N[0], ny = N[1], nz = N[2];
  let ndv = nx * vx + ny * vy + nz * vz;
  let side = kind;
  if (ndv < 0) { nx = -nx; ny = -ny; nz = -nz; ndv = -ndv; if (kind === 0) side = 1; }
  const ndl = nx * L[0] + ny * L[1] + nz * L[2];
  const key = Math.max(0, ndl), trans = Math.max(0, -ndl);
  let hx = L[0] + vx, hy = L[1] + vy, hz = L[2] + vz;
  const hl = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1;
  const ndh = Math.max(0, (nx * hx + ny * hy + nz * hz) / hl);
  const om = 1 - ndv, rim = om * om * om;
  let lum, c, mix = 0;
  if (side === 0) {
    const flash = Math.pow(ndh, 14);
    lum = alb * (0.3 + 0.6 * key + 0.32 * trans) + flash * 0.75 * Math.min(1, alb + 0.3) + rim * 0.22 + spot * 0.45;
    mix = clamp01(0.12 + 0.85 * flash + 0.25 * key * alb + 0.4 * spot);
    c = TOP_DEEP;
  } else if (side === 1) {
    const sp = Math.pow(ndh, 10);
    lum = (0.58 + 0.2 * alb) * (0.38 + 0.55 * key + 0.35 * trans) + sp * 0.3 + rim * 0.22 + eye * 0.3;
    c = UNDER;
  } else {
    const sp = Math.pow(ndh, 12);
    lum = 0.22 + 0.4 * key + sp * 0.3 + rim * 0.12;
    c = BODY_C;
  }
  lum = Math.min(1.3, lum) * fog;
  const br = (0.4 + 0.8 * Math.min(1, lum)) * fog;
  out[o] = lum;
  out[o + 1] = lerp(c[0], TOP_ICE[0], mix) * br;
  out[o + 2] = lerp(c[1], TOP_ICE[1], mix) * br;
  out[o + 3] = lerp(c[2], TOP_ICE[2], mix) * br;
}

export function drawButterfly(sub, cam, b, pose, light, id, opt = {}) {
  const M = eulerMat(pose.yaw, pose.pitch, pose.roll);
  const S = b.size, P = pose.pos;
  const fogNear = opt.fogNear ?? 3, fogFar = opt.fogFar ?? 14;
  const dist = Math.hypot(P[0] - cam.pos[0], P[1] - cam.pos[1], P[2] - cam.pos[2]);
  if (!project(cam, P, tmp)) return;
  const reachPx = (cam.focal * S * 1.6) / Math.max(0.1, dist);
  if (tmp[0] < -reachPx * 1.6 || tmp[0] > cam.w + reachPx * 1.6 || tmp[1] < -reachPx || tmp[1] > cam.h + reachPx) return;
  const fog = (opt.bright ?? 1) * (1 - 0.7 * clamp01((dist - fogNear) / (fogFar - fogNear)));
  const L = light;
  const span = (cam.focal * S * 2.4) / Math.max(0.1, dist);
  const { fore, hind } = wingMeshes(span > 90 ? 0 : span > 38 ? 1 : 2);
  const parts = [[fore, pose.fore, 1], [hind, pose.hind, 1], [fore, pose.fore, -1], [hind, pose.hind, -1]];
  for (const [m, theta, sgn] of parts) {
    const nV = (m.nu + 1) * (m.nv + 1);
    const W = m.W, S3 = m.S3, sh = m.sh;
    for (let q = 0; q < nV; q++) {
      wingLocal(m, q, theta, pose.flex, sgn, tmp);
      tmp[0] *= S; tmp[1] *= S; tmp[2] *= S;
      mulMV(M, tmp, tmp2);
      W[q * 3] = P[0] + tmp2[0]; W[q * 3 + 1] = P[1] + tmp2[1]; W[q * 3 + 2] = P[2] + tmp2[2];
    }
    const nv1 = m.nv + 1;
    for (let i = 0; i <= m.nu; i++) for (let k = 0; k <= m.nv; k++) {
      const q = i * nv1 + k;
      const qa = Math.min(m.nu, i + 1) * nv1 + k, qb = Math.max(0, i - 1) * nv1 + k;
      const ka = i * nv1 + Math.min(m.nv, k + 1), kb = i * nv1 + Math.max(0, k - 1);
      const dux = W[qa * 3] - W[qb * 3], duy = W[qa * 3 + 1] - W[qb * 3 + 1], duz = W[qa * 3 + 2] - W[qb * 3 + 2];
      const dvx = W[ka * 3] - W[kb * 3], dvy = W[ka * 3 + 1] - W[kb * 3 + 1], dvz = W[ka * 3 + 2] - W[kb * 3 + 2];
      let nx = duy * dvz - duz * dvy, ny = duz * dvx - dux * dvz, nz = dux * dvy - duy * dvx;
      const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      Pq[0] = W[q * 3]; Pq[1] = W[q * 3 + 1]; Pq[2] = W[q * 3 + 2];
      Nq[0] = (nx / nl) * sgn; Nq[1] = (ny / nl) * sgn; Nq[2] = (nz / nl) * sgn;
      shadeVertex(Pq, Nq, cam, L, m.albedo[q], 0, m.spots[q], m.under[q], fog, sh, q * 4);
      if (!project(cam, Pq, tmp)) { S3[q * 3 + 2] = -1; continue; }
      S3[q * 3] = tmp[0]; S3[q * 3 + 1] = tmp[1]; S3[q * 3 + 2] = tmp[2];
    }
    const A = new Array(9).fill(0), B = new Array(9).fill(0), C = new Array(9).fill(0);
    const fill = (X, q) => {
      X[0] = S3[q * 3]; X[1] = S3[q * 3 + 1]; X[2] = S3[q * 3 + 2];
      X[3] = sh[q * 4]; X[4] = sh[q * 4 + 1]; X[5] = sh[q * 4 + 2]; X[6] = sh[q * 4 + 3];
      X[7] = m.vp[q]; X[8] = m.uv[q * 2];
    };
    for (let k = 0; k < m.tris.length; k += 3) {
      const a = m.tris[k], bq = m.tris[k + 1], c = m.tris[k + 2];
      if (S3[a * 3 + 2] < 0 || S3[bq * 3 + 2] < 0 || S3[c * 3 + 2] < 0) continue;
      fill(A, a); fill(B, bq); fill(C, c);
      tri(sub, A, B, C, id, 1);
    }
  }
  drawBody(sub, cam, M, P, S, L, fog, id, 1);
}

export function drawBody(sub, cam, M, P, S0, L, fog, id, k) {
  if (k <= 0.02) return;
  const S = S0 * k;
  for (const e of BODY) {
    const n = e.v.length, Sx = new Float32Array(n * 3), sh = new Float32Array(n * 4);
    let ok = true;
    for (let q = 0; q < n; q++) {
      const lv = e.v[q];
      tmp[0] = lv[0] * S; tmp[1] = lv[1] * S; tmp[2] = lv[2] * S;
      mulMV(M, tmp, tmp2);
      const Pq = [P[0] + tmp2[0], P[1] + tmp2[1], P[2] + tmp2[2]];
      tmp[0] = lv[0] - e.c[0]; tmp[1] = lv[1] - e.c[1]; tmp[2] = lv[2] - e.c[2];
      const Nq = mulMV(M, tmp, [0, 0, 0]);
      const nl = Math.hypot(Nq[0], Nq[1], Nq[2]) || 1;
      Nq[0] /= nl; Nq[1] /= nl; Nq[2] /= nl;
      shadeVertex(Pq, Nq, cam, L, 1, 2, 0, 0, fog, sh, q * 4);
      if (!project(cam, Pq, tmp)) { ok = false; break; }
      Sx[q * 3] = tmp[0]; Sx[q * 3 + 1] = tmp[1]; Sx[q * 3 + 2] = tmp[2] - 0.002;
    }
    if (!ok) continue;
    const A = [0, 0, 0, 0, 0, 0, 0, 0], B = [0, 0, 0, 0, 0, 0, 0, 0], C = [0, 0, 0, 0, 0, 0, 0, 0];
    const fill = (X, q) => {
      X[0] = Sx[q * 3]; X[1] = Sx[q * 3 + 1]; X[2] = Sx[q * 3 + 2];
      X[3] = sh[q * 4]; X[4] = sh[q * 4 + 1]; X[5] = sh[q * 4 + 2]; X[6] = sh[q * 4 + 3]; X[7] = 0;
    };
    for (let k = 0; k < e.t.length; k += 3) {
      fill(A, e.t[k]); fill(B, e.t[k + 1]); fill(C, e.t[k + 2]);
      tri(sub, A, B, C, id);
    }
  }
  const ant = [];
  for (const sg of [1, -1]) {
    const pts = [];
    for (let k = 0; k <= 5; k++) {
      const s = k / 5;
      tmp[0] = sg * (0.03 + 0.2 * s) * S; tmp[1] = (0.03 + 0.13 * s - 0.03 * s * s) * S; tmp[2] = (0.21 + 0.4 * s) * S;
      mulMV(M, tmp, tmp2);
      const Pq = [P[0] + tmp2[0], P[1] + tmp2[1], P[2] + tmp2[2]];
      const o = [0, 0, 0];
      if (!project(cam, Pq, o)) { pts.length = 0; break; }
      pts.push(o);
    }
    ant.push(pts);
  }
  const al = 0.5 * fog;
  for (const pts of ant) for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k], c = pts[k + 1];
    const lum = k === pts.length - 2 ? al * 1.6 : al;
    seg(sub, a[0], a[1], a[2] - 0.003, c[0], c[1], c[2] - 0.003, lum, 0.7 * lum, 0.82 * lum, 0.95 * lum, id);
  }
}
