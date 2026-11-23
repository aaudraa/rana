import { GLYPHS } from './glyphs.js';

const FONT = "Consolas, 'Cascadia Mono', 'SF Mono', Menlo, 'DejaVu Sans Mono', 'Liberation Mono', 'Courier New', monospace";
const R = {
  W: 1, H: 1, CW: 4, CH: 6, cols: 1, rows: 1, offX: 0, offY: 0, fontPx: 10, dpr: 1, cssW: 1, cssH: 1,
  gl: null, glBuf: null, glTex: null, glU: null, glData: new Float32Array(6),
  slotsX: 1, slotMax: 1, slotUsed: 0, slotMap: new Map(), noGL: false,
};
let bgc, bg, cv, ctx, glc, fxc, fx, lyc, ly, atlas, actx, glowA, gA, glowB, gB;

export function initRender(opts) {
  bgc = document.getElementById('bg'); bg = bgc.getContext('2d', { alpha: false });
  cv = document.getElementById('c'); ctx = cv.getContext('2d', { alpha: true });
  glc = document.getElementById('gl');
  fxc = document.getElementById('fx'); fx = fxc.getContext('2d');
  lyc = document.getElementById('ly'); ly = lyc.getContext('2d');
  atlas = document.createElement('canvas'); actx = atlas.getContext('2d');
  glowA = document.createElement('canvas'); gA = glowA.getContext('2d');
  glowB = document.createElement('canvas'); gB = glowB.getContext('2d');
  R.noGL = !!(opts && opts.noGL);
  R.gl = R.noGL ? null : glInit();
}

export const layers = () => ({ bg, fx, ly, W: R.W, H: R.H, dpr: R.dpr });
export const dims = () => R;

export function resizeRender(cssW, cssH, dpr, fontOverride) {
  R.dpr = dpr; R.cssW = cssW; R.cssH = cssH;
  R.W = Math.round(cssW * dpr); R.H = Math.round(cssH * dpr);
  for (const c of [cv, bgc, fxc, lyc]) { c.width = R.W; c.height = R.H; }
  const f = fontOverride || Math.max(6, Math.min(11, Math.sqrt(cssW * cssH / 9500)));
  R.fontPx = f * dpr;
  actx.font = `${R.fontPx}px ${FONT}`;
  R.CW = Math.max(3, Math.round(actx.measureText('M').width));
  R.CH = Math.max(5, Math.round(R.fontPx * 1.18));
  R.cols = Math.max(10, Math.floor(R.W / R.CW)); R.rows = Math.max(10, Math.floor(R.H / R.CH));
  R.offX = Math.floor((R.W - R.cols * R.CW) / 2); R.offY = Math.floor((R.H - R.rows * R.CH) / 2);
  if (R.gl && !glSetup()) R.gl = null;
  if (!R.gl) {
    R.slotsX = Math.max(1, Math.floor(2048 / R.CW));
    const slotsY = Math.max(1, Math.floor(2048 / R.CH));
    atlas.width = R.slotsX * R.CW; atlas.height = slotsY * R.CH;
    R.slotMax = R.slotsX * slotsY;
    resetAtlas();
  }
  glc.style.display = R.gl ? '' : 'none';
  cv.style.display = R.gl ? 'none' : '';
  document.documentElement.setAttribute('data-renderer', R.gl ? 'webgl' : '2d');
  glowA.width = Math.max(1, Math.round(R.W / 4)); glowA.height = Math.max(1, Math.round(R.H / 4));
  glowB.width = Math.max(1, Math.round(R.W / 16)); glowB.height = Math.max(1, Math.round(R.H / 16));
  gA.imageSmoothingQuality = 'high'; gB.imageSmoothingQuality = 'high';
  return R;
}

function resetAtlas() {
  actx.setTransform(1, 0, 0, 1, 0, 0);
  actx.clearRect(0, 0, atlas.width, atlas.height);
  actx.font = `${R.fontPx}px ${FONT}`;
  actx.textAlign = 'center';
  actx.textBaseline = 'middle';
  R.slotMap.clear();
  R.slotUsed = 0;
}

const q5 = v => (v <= 0 ? 0 : v >= 1 ? 31 : Math.round(v * 31));
function slotFor(gi, r, g, b) {
  const key = gi * 32768 + ((q5(r) << 10) | (q5(g) << 5) | q5(b));
  let s = R.slotMap.get(key);
  if (s === undefined) {
    if (R.slotUsed >= R.slotMax) resetAtlas();
    s = R.slotUsed++;
    const sx = (s % R.slotsX) * R.CW, sy = ((s / R.slotsX) | 0) * R.CH;
    actx.save();
    actx.beginPath(); actx.rect(sx, sy, R.CW, R.CH); actx.clip();
    actx.fillStyle = `rgb(${q5(r) * 8.226 | 0},${q5(g) * 8.226 | 0},${q5(b) * 8.226 | 0})`;
    actx.fillText(GLYPHS[gi], sx + R.CW / 2, sy + R.CH * 0.54);
    actx.restore();
    R.slotMap.set(key, s);
  }
  return s;
}

function flush2d(grid, sx, sy) {
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, R.W, R.H);
  const { G, RGB, cols, N } = grid;
  for (let i = 0; i < N; i++) {
    const gi = G[i];
    if (gi < 0) continue;
    const o = i * 3;
    const s = slotFor(gi, RGB[o], RGB[o + 1], RGB[o + 2]);
    const r = (i / cols) | 0, c = i - r * cols;
    ctx.drawImage(atlas, (s % R.slotsX) * R.CW, ((s / R.slotsX) | 0) * R.CH, R.CW, R.CH,
      R.offX + sx + c * R.CW, R.offY + sy + r * R.CH, R.CW, R.CH);
  }
}

function glInit() {
  let g = null;
  try { g = glc.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: true }); } catch (e) { return null; }
  if (!g) return null;
  const VS = `
    attribute vec2 aCell; attribute float aGlyph; attribute vec3 aColor;
    uniform vec2 uRes, uCell, uOff; uniform float uPt;
    varying float vGlyph; varying vec3 vColor;
    void main() {
      vec2 p = uOff + aCell * uCell + uPt * 0.5;
      vec2 c = p / uRes * 2.0 - 1.0;
      gl_Position = vec4(c.x, -c.y, 0.0, 1.0);
      gl_PointSize = uPt;
      vGlyph = aGlyph; vColor = aColor;
    }`;
  const FS = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform sampler2D uAtlas; uniform vec2 uCell, uAtlasSize; uniform float uPt, uAtlasCols;
    varying float vGlyph; varying vec3 vColor;
    void main() {
      vec2 q = gl_PointCoord * uPt;
      if (q.x >= uCell.x || q.y >= uCell.y) discard;
      float gy = floor((vGlyph + 0.5) / uAtlasCols);
      float gx = vGlyph - gy * uAtlasCols;
      float a = texture2D(uAtlas, (vec2(gx, gy) * uCell + q) / uAtlasSize).a;
      if (a < 0.01) discard;
      gl_FragColor = vec4(vColor * a, a);
    }`;
  try {
    const sh = (type, src) => {
      const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s);
      if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s));
      return s;
    };
    const p = g.createProgram();
    g.attachShader(p, sh(g.VERTEX_SHADER, VS)); g.attachShader(p, sh(g.FRAGMENT_SHADER, FS));
    g.linkProgram(p);
    if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
    g.useProgram(p);
    const U = {};
    for (const n of ['uRes', 'uCell', 'uOff', 'uPt', 'uAtlas', 'uAtlasSize', 'uAtlasCols']) U[n] = g.getUniformLocation(p, n);
    U.aCell = g.getAttribLocation(p, 'aCell'); U.aGlyph = g.getAttribLocation(p, 'aGlyph'); U.aColor = g.getAttribLocation(p, 'aColor');
    R.glU = U;
  } catch (e) { return null; }
  R.glBuf = g.createBuffer();
  R.glTex = g.createTexture();
  g.enable(g.BLEND);
  g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
  glc.addEventListener('webglcontextlost', ev => { ev.preventDefault(); R.gl = null; resizeRender(R.cssW, R.cssH, R.dpr); });
  return g;
}

function glSetup() {
  const gl = R.gl, U = R.glU;
  const pt = Math.max(R.CW, R.CH) + (Math.max(R.CW, R.CH) & 1);
  const range = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
  if (!range || range[1] < pt) return false;
  glc.width = R.W; glc.height = R.H;
  gl.viewport(0, 0, R.W, R.H);
  const ac = Math.max(1, Math.floor(2048 / R.CW));
  atlas.width = ac * R.CW; atlas.height = Math.ceil(GLYPHS.length / ac) * R.CH;
  actx.font = `${R.fontPx}px ${FONT}`; actx.textAlign = 'center'; actx.textBaseline = 'middle'; actx.fillStyle = '#fff';
  GLYPHS.forEach((ch, i) => {
    const sx = (i % ac) * R.CW, sy = Math.floor(i / ac) * R.CH;
    actx.save(); actx.beginPath(); actx.rect(sx, sy, R.CW, R.CH); actx.clip();
    actx.fillText(ch, sx + R.CW / 2, sy + R.CH * 0.54);
    actx.restore();
  });
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, R.glTex);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform2f(U.uRes, R.W, R.H); gl.uniform2f(U.uCell, R.CW, R.CH); gl.uniform2f(U.uOff, R.offX, R.offY);
  gl.uniform1f(U.uPt, pt); gl.uniform1i(U.uAtlas, 0);
  gl.uniform2f(U.uAtlasSize, atlas.width, atlas.height); gl.uniform1f(U.uAtlasCols, ac);
  R.glData = new Float32Array(R.cols * R.rows * 6);
  gl.bindBuffer(gl.ARRAY_BUFFER, R.glBuf);
  gl.bufferData(gl.ARRAY_BUFFER, R.glData.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(U.aCell); gl.vertexAttribPointer(U.aCell, 2, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(U.aGlyph); gl.vertexAttribPointer(U.aGlyph, 1, gl.FLOAT, false, 24, 8);
  gl.enableVertexAttribArray(U.aColor); gl.vertexAttribPointer(U.aColor, 3, gl.FLOAT, false, 24, 12);
  return true;
}

function flushGL(grid, sx, sy) {
  const gl = R.gl, d = R.glData;
  const { G, RGB, cols, N } = grid;
  let n = 0;
  for (let i = 0; i < N; i++) {
    const gi = G[i];
    if (gi < 0) continue;
    const r = (i / cols) | 0, o = n * 6, ci = i * 3;
    d[o] = i - r * cols; d[o + 1] = r; d[o + 2] = gi;
    d[o + 3] = RGB[ci]; d[o + 4] = RGB[ci + 1]; d[o + 5] = RGB[ci + 2];
    n++;
  }
  gl.uniform2f(R.glU.uOff, R.offX + sx, R.offY + sy);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  if (n) { gl.bufferSubData(gl.ARRAY_BUFFER, 0, d.subarray(0, n * 6)); gl.drawArrays(gl.POINTS, 0, n); }
}

export function present(grid, shakeX = 0, shakeY = 0) {
  if (R.gl) flushGL(grid, shakeX, shakeY); else flush2d(grid, shakeX, shakeY);
}

export function clearLayers(bgColor) {
  bg.globalAlpha = 1; bg.globalCompositeOperation = 'source-over';
  bg.fillStyle = bgColor; bg.fillRect(0, 0, R.W, R.H);
  fx.globalAlpha = 1; fx.globalCompositeOperation = 'source-over'; fx.clearRect(0, 0, R.W, R.H);
  ly.globalAlpha = 1; ly.globalCompositeOperation = 'source-over'; ly.clearRect(0, 0, R.W, R.H);
}

export function glow(amount) {
  if (amount <= 0) return;
  gA.globalCompositeOperation = 'copy'; gA.drawImage(R.gl ? glc : cv, 0, 0, glowA.width, glowA.height);
  gB.globalCompositeOperation = 'copy'; gB.drawImage(glowA, 0, 0, glowB.width, glowB.height);
  fx.save();
  fx.globalCompositeOperation = 'lighter';
  fx.globalAlpha = Math.min(1, amount * 0.55); fx.drawImage(glowA, 0, 0, R.W, R.H);
  fx.globalAlpha = Math.min(1, amount * 0.85); fx.drawImage(glowB, 0, 0, R.W, R.H);
  fx.restore();
}
