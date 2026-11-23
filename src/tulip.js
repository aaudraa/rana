import { clamp01, lerp, smooth, smoothU, hash } from './util.js';
import { eulerMat, mulMV, project } from './v3.js';
import { tri, seg } from './raster.js';
import { wingMeshes, wingLocal, shadeVertex, drawBody } from './butterfly.js';

const RAD = Math.PI / 180;
export const CUP_H = 1.05, CUP_R = 0.36, CUP_Z = -0.2;
const CLOSED = [88 * RAD, 85 * RAD];

export const PETALS = [
  { phi: 30 * RAD, outer: 1, wing: 0, sgn: 1 },
  { phi: 330 * RAD, outer: 0, wing: 1, sgn: 1 },
  { phi: 150 * RAD, outer: 1, wing: 0, sgn: -1 },
  { phi: 210 * RAD, outer: 0, wing: 1, sgn: -1 },
  { phi: 270 * RAD, outer: 1, wing: -1, sgn: 1 },
  { phi: 90 * RAD, outer: 0, wing: -1, sgn: 1 },
];

const PROF = [[0, 0.2], [0.12, 0.56], [0.3, 0.88], [0.5, 1], [0.7, 0.97], [0.86, 0.86], [1, 0.72]];
function profile(u) {
  let k = 0;
  while (k < PROF.length - 2 && u > PROF[k + 1][0]) k++;
  const [u0, r0] = PROF[k], [u1, r1] = PROF[k + 1];
  return lerp(r0, r1, smoothU(clamp01((u - u0) / (u1 - u0))));
}

function halfWidth(u, outer) {
  const W = outer ? 1.14 : 1.02;
  return W * (0.55 + 0.45 * Math.sin((Math.min(u / 0.55, 1) * Math.PI) / 2)) * (1 - 0.94 * Math.pow(smooth(0.58, 1, u), 1.2));
}

export function petalPoint(u, v, pet, flip, out) {
  const s = flip * (2 * v - 1);
  const a = pet.phi + s * halfWidth(u, pet.outer);
  const rr = CUP_R * profile(u) * (pet.outer ? 1 : 0.84) * (1 + 0.07 * (1 - s * s));
  out[0] = rr * Math.cos(a);
  out[1] = CUP_H * u * (pet.outer ? 1 : 0.97);
  out[2] = CUP_Z + rr * Math.sin(a);
  return out;
}

function petalGrid(nu, nv) {
  const n = (nu + 1) * (nv + 1), uv = new Float32Array(n * 2), tris = [];
  for (let i = 0; i <= nu; i++) for (let k = 0; k <= nv; k++) {
    const q = i * (nv + 1) + k;
    uv[q * 2] = 0.04 + 0.96 * (i / nu); uv[q * 2 + 1] = k / nv;
  }
  for (let i = 0; i < nu; i++) for (let k = 0; k < nv; k++) {
    const a = i * (nv + 1) + k, b = a + 1, c = a + nv + 1, d = c + 1;
    tris.push(a, c, b, b, c, d);
  }
  return { nu, nv, uv, tris: new Uint16Array(tris) };
}

const flipOf = pet => (pet.wing >= 0 ? -pet.sgn : 1);
const P_TMP = [0, 0, 0];

function buildMorph(lod) {
  const wm = wingMeshes(lod), src = [wm.fore, wm.hind];
  return PETALS.map(pet => {
    const g = pet.wing >= 0 ? src[pet.wing] : src[0];
    const n = (g.nu + 1) * (g.nv + 1);
    const P0 = new Float32Array(n * 3), P1 = new Float32Array(n * 3), E = new Float32Array(n);
    for (let q = 0; q < n; q++) {
      const u = g.uv[q * 2], v = g.uv[q * 2 + 1];
      petalPoint(u, v, pet, flipOf(pet), P_TMP);
      P1[q * 3] = P_TMP[0]; P1[q * 3 + 1] = P_TMP[1]; P1[q * 3 + 2] = P_TMP[2];
      if (pet.wing >= 0) {
        wingLocal(g, q, CLOSED[pet.wing], 0, pet.sgn, P_TMP);
        P0[q * 3] = P_TMP[0]; P0[q * 3 + 1] = P_TMP[1]; P0[q * 3 + 2] = P_TMP[2];
      } else {
        P0[q * 3] = 0; P0[q * 3 + 1] = 0; P0[q * 3 + 2] = CUP_Z;
      }
      E[q] = 1 - 0.8 * Math.min(v, 1 - v);
    }
    return { pet, g, n, P0, P1, E, P: new Float32Array(n * 3), W: new Float32Array(n * 3), S3: new Float32Array(n * 3), sh: new Float32Array(n * 4) };
  });
}

function buildCup(nu, nv) {
  const g = petalGrid(nu, nv), n = (nu + 1) * (nv + 1);
  return PETALS.map(pet => {
    const P = new Float32Array(n * 3), E = new Float32Array(n);
    for (let q = 0; q < n; q++) {
      const u = g.uv[q * 2], v = g.uv[q * 2 + 1];
      petalPoint(u, v, pet, 1, P_TMP);
      P[q * 3] = P_TMP[0]; P[q * 3 + 1] = P_TMP[1]; P[q * 3 + 2] = P_TMP[2];
      E[q] = 1 - 0.8 * Math.min(v, 1 - v);
    }
    return { pet, g, n, P, E, W: new Float32Array(n * 3), S3: new Float32Array(n * 3), sh: new Float32Array(n * 4) };
  });
}

const MORPHS = {}, CUPS = {};
const morphParts = lod => (MORPHS[lod] ||= buildMorph(lod));
const CUP_RES = [[8, 12], [5, 7], [3, 4], [2, 3]];
const cupParts = lod => (CUPS[lod] ||= buildCup(...CUP_RES[lod]));

const easeM = (m, u) => smoothU(clamp01((m - 0.15 * u) / 0.85));
const growNew = m => smoothU(clamp01((m - 0.5) / 0.5));

function morphInto(part, m) {
  const { n, P0, P1, P, g, pet } = part;
  const k = pet.wing < 0 ? growNew(m) : 0;
  for (let q = 0; q < n; q++) {
    const e = pet.wing < 0 ? k : easeM(m, g.uv[q * 2]);
    P[q * 3] = lerp(P0[q * 3], P1[q * 3], e);
    P[q * 3 + 1] = lerp(P0[q * 3 + 1], P1[q * 3 + 1], e);
    P[q * 3 + 2] = lerp(P0[q * 3 + 2], P1[q * 3 + 2], e);
  }
  return P;
}

export function morphMesh(m, lod = 0) {
  return { parts: morphParts(lod).map(p => ({ phi: p.pet.phi, outer: p.pet.outer, nu: p.g.nu, nv: p.g.nv, P: Float32Array.from(morphInto(p, m)) })) };
}

export function wind(x, z, t) {
  return 0.045 * Math.sin(1.25 * t - 0.7 * x + 0.25 * z) + 0.02 * Math.sin(2.3 * t - 1.9 * x + 0.8 * z + 1.3);
}

const RED_DEEP = [0.36, 0.03, 0.06], RED = [0.95, 0.17, 0.14], RED_HI = [1, 0.5, 0.36], RED_IN = [0.42, 0.04, 0.07];
const CREAM = [1, 0.96, 0.82], CREAM_DEEP = [0.82, 0.76, 0.58];
const STEM = [0.16, 0.36, 0.2], LEAF = [0.12, 0.3, 0.16];

function shadeTulip(P, N, cam, L, u, ax, az, white, fog, out, o) {
  let vx = cam.pos[0] - P[0], vy = cam.pos[1] - P[1], vz = cam.pos[2] - P[2];
  const vl = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
  vx /= vl; vy /= vl; vz /= vl;
  let nx = N[0], ny = N[1], nz = N[2];
  let ndv = nx * vx + ny * vy + nz * vz;
  if (ndv < 0) { nx = -nx; ny = -ny; nz = -nz; ndv = -ndv; }
  const inside = nx * (P[0] - ax) + nz * (P[2] - az) < 0;
  const key = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]);
  let hx = L[0] + vx, hy = L[1] + vy, hz = L[2] + vz;
  const hl = Math.sqrt(hx * hx + hy * hy + hz * hz) || 1;
  const sp = Math.pow(Math.max(0, (nx * hx + ny * hy + nz * hz) / hl), 18);
  const om = 1 - ndv, rim = om * om;
  let lum, r, g, b;
  if (white) {
    lum = 0.4 + 0.3 * key + 0.25 * sp + 0.1 * rim;
    const k = 1.0 + 0.25 * Math.min(1, lum), c = clamp01(0.35 + 0.65 * key);
    r = lerp(CREAM_DEEP[0], CREAM[0], c) * k; g = lerp(CREAM_DEEP[1], CREAM[1], c) * k; b = lerp(CREAM_DEEP[2], CREAM[2], c) * k;
    if (inside) { lum *= 0.75; r *= 0.85; g *= 0.85; b *= 0.8; }
  } else {
    lum = 0.26 + 0.55 * key + 0.4 * sp + 0.15 * rim;
    const base = smooth(0, 0.6, u), hi = clamp01(0.8 * sp + 0.22 * key * u);
    const k = 0.5 + 0.7 * Math.min(1, lum);
    r = lerp(lerp(RED_DEEP[0], RED[0], base), RED_HI[0], hi) * k;
    g = lerp(lerp(RED_DEEP[1], RED[1], base), RED_HI[1], hi) * k;
    b = lerp(lerp(RED_DEEP[2], RED[2], base), RED_HI[2], hi) * k;
    if (inside) { lum *= 0.55; r = RED_IN[0] * k; g = RED_IN[1] * k; b = RED_IN[2] * k; }
  }
  out[o] = Math.min(1.3, lum) * fog;
  out[o + 1] = r * fog; out[o + 2] = g * fog; out[o + 3] = b * fog;
}

const TV = [0, 0, 0], TV2 = [0, 0, 0], TP = [0, 0, 0], TN = [0, 0, 0], TB = [0, 0, 0, 0];
const TA = new Array(9).fill(0), TBv = new Array(9).fill(0), TC = new Array(9).fill(0), FACE = new Uint8Array(4096);

function rasterPart(sub, cam, part, M, X, opt) {
  const { g, n, W, S3, sh, E } = part;
  const nv1 = g.nv + 1, wingPart = part.pet.wing >= 0 && opt.m < 1;
  for (let q = 0; q < n; q++) {
    TV[0] = X.src[q * 3] * X.s; TV[1] = X.src[q * 3 + 1] * X.s; TV[2] = X.src[q * 3 + 2] * X.s;
    mulMV(M, TV, TV2);
    const lx = X.o[0] + TV2[0] - X.g[0], ly = X.o[1] + TV2[1] - X.g[1];
    W[q * 3] = X.g[0] + lx * X.ca - ly * X.sa;
    W[q * 3 + 1] = X.g[1] + lx * X.sa + ly * X.ca;
    W[q * 3 + 2] = X.o[2] + TV2[2];
  }
  for (let i = 0; i <= g.nu; i++) for (let k = 0; k <= g.nv; k++) {
    const q = i * nv1 + k;
    const qa = Math.min(g.nu, i + 1) * nv1 + k, qb = Math.max(0, i - 1) * nv1 + k;
    const ka = i * nv1 + Math.min(g.nv, k + 1), kb = i * nv1 + Math.max(0, k - 1);
    const dux = W[qa * 3] - W[qb * 3], duy = W[qa * 3 + 1] - W[qb * 3 + 1], duz = W[qa * 3 + 2] - W[qb * 3 + 2];
    const dvx = W[ka * 3] - W[kb * 3], dvy = W[ka * 3 + 1] - W[kb * 3 + 1], dvz = W[ka * 3 + 2] - W[kb * 3 + 2];
    const nx = duy * dvz - duz * dvy, ny = duz * dvx - dux * dvz, nz = dux * dvy - duy * dvx;
    const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    TP[0] = W[q * 3]; TP[1] = W[q * 3 + 1]; TP[2] = W[q * 3 + 2];
    TN[0] = nx / nl; TN[1] = ny / nl; TN[2] = nz / nl;
    if (opt.cull) {
      const rx = TP[0] - X.axis[0], rz = TP[2] - X.axis[1];
      const outw = TN[0] * rx + TN[2] * rz >= 0 ? 1 : -1;
      const vdot = (TN[0] * (cam.pos[0] - TP[0]) + TN[1] * (cam.pos[1] - TP[1]) + TN[2] * (cam.pos[2] - TP[2])) * outw;
      FACE[q] = vdot > 0 ? 1 : 0;
    }
    const u = g.uv[q * 2];
    shadeTulip(TP, TN, cam, opt.light, u, X.axis[0], X.axis[1], opt.white, opt.fog, sh, q * 4);
    if (wingPart && opt.cm < 1) {
      TN[0] *= part.pet.sgn; TN[1] *= part.pet.sgn; TN[2] *= part.pet.sgn;
      shadeVertex(TP, TN, cam, opt.light, g.albedo[q], 0, g.spots[q], g.under[q], opt.fogB, TB, 0);
      for (let j = 0; j < 4; j++) sh[q * 4 + j] = lerp(TB[j], sh[q * 4 + j], opt.cm);
    }
    if (opt.flat < 1) {
      const L0 = sh[q * 4];
      sh[q * 4] = 0.4 * opt.fog + (L0 - 0.4 * opt.fog) * opt.flat;
    }
    if (!project(cam, TP, TV)) { S3[q * 3 + 2] = -1; continue; }
    S3[q * 3] = TV[0]; S3[q * 3 + 1] = TV[1]; S3[q * 3 + 2] = TV[2];
  }
  const marks = opt.marks, vein = wingPart && opt.cm < 0.3;
  const fill = (A, q) => {
    A[0] = S3[q * 3]; A[1] = S3[q * 3 + 1]; A[2] = S3[q * 3 + 2];
    A[3] = sh[q * 4]; A[4] = sh[q * 4 + 1]; A[5] = sh[q * 4 + 2]; A[6] = sh[q * 4 + 3];
    A[7] = vein ? g.vp[q] : 0;
    A[8] = !marks ? 0 : wingPart ? lerp(g.uv[q * 2], part.pet.outer ? E[q] : 0, opt.cm) : part.pet.outer ? E[q] : 0;
  };
  const T3 = g.tris;
  for (let k = 0; k < T3.length; k += 3) {
    const a = T3[k], b = T3[k + 1], c = T3[k + 2];
    if (S3[a * 3 + 2] < 0 || S3[b * 3 + 2] < 0 || S3[c * 3 + 2] < 0) continue;
    if (opt.cull && !(FACE[a] | FACE[b] | FACE[c]) && g.uv[a * 2] < 0.8) continue;
    fill(TA, a); fill(TBv, b); fill(TC, c);
    tri(sub, TA, TBv, TC, opt.id, 1);
  }
}

function stemLine(sub, cam, x0, y0, z0, x1, y1, z1, bend, lum, col, id, thick) {
  const o0 = [0, 0, 0], o1 = [0, 0, 0];
  const N = 5;
  let ok0 = false;
  for (let k = 0; k <= N; k++) {
    const u = k / N;
    const x = lerp(x0, x1, u) + bend * Math.sin(Math.PI * u), y = lerp(y0, y1, u), z = lerp(z0, z1, u);
    const ok = project(cam, [x, y, z], o1);
    if (ok && ok0) {
      seg(sub, o0[0], o0[1], o0[2] + 0.01, o1[0], o1[1], o1[2] + 0.01, lum, col[0] * lum * 2, col[1] * lum * 2, col[2] * lum * 2, id);
      if (thick) seg(sub, o0[0] + 1, o0[1], o0[2] + 0.01, o1[0] + 1, o1[1], o1[2] + 0.01, lum, col[0] * lum * 2, col[1] * lum * 2, col[2] * lum * 2, id);
    }
    o0[0] = o1[0]; o0[1] = o1[1]; o0[2] = o1[2]; ok0 = ok;
  }
}

function leaf(sub, cam, gx, gy, gz, ang, len, wid, grow, fog, id, marks) {
  if (grow <= 0.02) return;
  const NU = 6, pts = [];
  const ca = Math.cos(ang), sa = Math.sin(ang);
  for (let i = 0; i <= NU; i++) {
    const s = i / NU, h = len * grow * s;
    const out = len * grow * 0.32 * s * s;
    const w = wid * Math.sin(Math.PI * Math.min(1, 0.15 + 0.85 * s)) * (1 - 0.85 * s);
    for (const side of [-1, 1]) {
      const px = gx + ca * out - sa * w * side, pz = gz + sa * out + ca * w * side, py = gy + h;
      const o = [0, 0, 0];
      if (!project(cam, [px, py, pz], o)) return;
      const lum = (0.22 + 0.25 * s) * fog;
      pts.push([o[0], o[1], o[2], lum, LEAF[0] * (0.7 + s) * fog, LEAF[1] * (0.7 + s) * fog, LEAF[2] * (0.7 + s) * fog, 0, marks ? 1 : 0]);
    }
  }
  for (let i = 0; i < NU; i++) {
    const a = pts[i * 2], b = pts[i * 2 + 1], c = pts[i * 2 + 2], d = pts[i * 2 + 3];
    tri(sub, a, c, b, id, 1);
    tri(sub, b, c, d, id, 1);
  }
}

export function drawTulip(sub, cam, tl, m, light, id, opt = {}) {
  const S = tl.size, grow = opt.grow ?? 1;
  const ca0 = Math.cos(tl.yaw), sa0 = Math.sin(tl.yaw);
  const cupX = tl.pos[0] + sa0 * CUP_Z * S, cupZ = tl.pos[2] + ca0 * CUP_Z * S;
  const gx = cupX, gy = tl.ground, gz = cupZ;
  const dist = Math.hypot(tl.pos[0] - cam.pos[0], tl.pos[1] - cam.pos[1], tl.pos[2] - cam.pos[2]);
  const o = [0, 0, 0];
  if (!project(cam, [cupX, tl.pos[1], cupZ], o)) return;
  const span = (cam.focal * S * 1.4) / Math.max(0.1, dist);
  if (o[0] < -span * 2 || o[0] > cam.w + span * 2 || o[1] < -span * 2) return;
  const sway = (opt.sway ?? 1) * (opt.t !== undefined ? wind(gx, gz, opt.t) : 0);
  const headY = gy + (tl.pos[1] - gy) * Math.min(1, grow * 1.15);
  const bloom = 1 + ((tl.bloom ?? 1) - 1) * smooth(0.08, 0.7, m);
  const sc = S * bloom * (grow >= 1 ? 1 : Math.max(0, smoothU(clamp01(grow)) * (1 + 0.12 * Math.sin(Math.PI * clamp01(grow)))));
  if (sc <= 1e-4 && m >= 1) return;
  const fogK = 1 - 0.74 * clamp01((dist - 5) / 20);
  const dim = opt.dim ?? 1;
  const fog = fogK * dim * (opt.bright ?? 1);
  const M = eulerMat(tl.yaw, 0, 0);
  const X = {
    s: sc, g: [gx, gy, gz], o: [tl.pos[0], headY, tl.pos[2]],
    ca: Math.cos(sway), sa: Math.sin(sway), axis: [cupX, cupZ], src: null,
  };
  const cm = smooth(0.08, 0.7, m);
  const flat = opt.flat ?? (1 - 0.55 * clamp01((dist - 6) / 16));
  const common = { light, white: !!tl.white, fog, fogB: opt.fogB ?? fog, id, m, cm, flat, marks: span > 26 };
  if (m < 1) {
    const spanB = (cam.focal * S * 2.4) / Math.max(0.1, dist);
    const lod = spanB > 90 ? 0 : spanB > 38 ? 1 : 2;
    for (const part of morphParts(lod)) {
      if (part.pet.wing < 0 && m <= 0.5) continue;
      X.src = morphInto(part, m);
      rasterPart(sub, cam, part, M, X, common);
    }
    const bodyK = 1 - smooth(0, 0.45, m);
    if (bodyK > 0.02) {
      const P = [X.o[0], X.o[1], X.o[2]];
      drawBody(sub, cam, M, P, S, light, fog, id, bodyK);
    }
  } else {
    const lod = span > 70 ? 0 : span > 30 ? 1 : span > 14 ? 2 : 3;
    common.cull = true;
    for (const part of cupParts(lod)) {
      if (lod >= 1 && !part.pet.outer && !tl.white) continue;
      X.src = part.P;
      rasterPart(sub, cam, part, M, X, common);
    }
  }
  const stemK = m < 1 ? smooth(0.15, 1, m) : 1;
  if (stemK > 0.01) {
    const hy = headY - gy, topX = gx - hy * X.sa, topY = gy + hy * X.ca;
    const botX = topX + (gx - topX) * stemK, botY = topY + (gy - topY) * stemK;
    const lum = (tl.white ? 0.5 : 0.26) * fog;
    const col = tl.white ? [0.55, 0.62, 0.42] : STEM;
    stemLine(sub, cam, topX, topY, gz, botX, botY, gz, 0.02 * (hash(tl.seed || 0, 1, 1) - 0.5) * stemK, lum, col, id, span > 60);
  }
  const leafK = m < 1 ? smooth(0.6, 1, m) : Math.min(1, grow * 1.3);
  if (span > 18 && leafK > 0.02) {
    const h = hash(tl.seed || 0, 2, 3);
    const L = (headY - gy) * (0.45 + 0.2 * h);
    leaf(sub, cam, gx, gy, gz, tl.yaw + 1.2 + h, L, 0.05 * (S / 0.24), leafK, fog * 0.75, id, false);
    if (h > 0.4) leaf(sub, cam, gx, gy, gz, tl.yaw - 2.2 + h, L * 0.8, 0.045 * (S / 0.24), leafK, fog * 0.65, id, false);
  }
}
