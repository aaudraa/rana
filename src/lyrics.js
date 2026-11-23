import { clamp01, smooth, mulberry } from './util.js';
import { FONTS } from './fonts.js';

export const SKY = 0.34;
const LY_TOP = 0.055, LY_FPS = 9;
const C_CREAM = '#fff2e6', C_ROSE = '#f08098', C_RED = '#e8525c', C_LILAC = '#c693e6', C_INK = '#3a1820';
const C_BLOB = 'rgba(244,128,160,0.9)', C_BLOB_SOFT = 'rgba(248,176,198,0.82)', C_HEART = '#f27e9f';

const w = (text, t, font, size, line, more = {}) => ({ text, t, font, size, line, color: C_CREAM, ...more });

export const LYRICS = [
  { words: [w('OH', 67.87, 'block', 1.3, 0, { color: C_ROSE }), w('since', 68.4, 'script', 0.8, 0), w('the', 68.7, 'script', 0.95, 1), w('DAY', 69.0, 'block', 1.45, 2, { color: C_RED })] },
  { words: [w('I', 69.44, 'block', 1.0, 0), w('SAW', 69.84, 'block', 1.4, 1, { color: C_LILAC }), w('U', 70.21, 'block', 1.05, 2, { hl: 'heart', ink: true })] },
  { words: [w('I', 71.67, 'block', 1.5, 0, { bold: true }), w('have', 72.17, 'block', 1.5, 0, { bold: true }), w('been', 72.61, 'block', 1.5, 1, { bold: true, hl: 'blob', ink: true })], hearts: [72.61, 8] },
  { words: [w('WAITING', 73.01, 'block', 1.2, 0), w('FOR', 73.54, 'block', 0.95, 1), w('YOU', 73.97, 'block', 1.25, 2, { hl: 'blob', ink: true })] },
  { words: [w('You', 75.41, 'block', 1.0, 0), w('Know', 75.41, 'block', 1.0, 0), w('I', 75.41, 'block', 1.0, 0), w('will', 75.41, 'block', 1.0, 1, { hl: 'soft', ink: true }), w('ADORE', 76.71, 'block', 1.2, 2, { fade: 0.5 }), w('U', 76.71, 'block', 1.2, 2, { fade: 0.5, hl: 'heart', ink: true })] },
  { words: [w('Till', 78.51, 'script', 1.55, 0), w('ETERNITY', 79.08, 'block', 1.15, 1, { hl: 'blob', ink: true })] },
  { words: [w('So', 80.57, 'block', 0.9, 0), w('WONT', 80.57, 'block', 0.9, 0), w('YOU', 80.57, 'block', 1.75, 1, { bold: true, hl: 'shadow' }), w('Please', 81.67, 'block', 0.95, 2, { fade: 0.35 })], hearts: [81.67, 10] },
  { words: [w('Be', 82.67, 'script', 1.25, 0), w('MY', 82.67, 'block', 1.3, 0, { hl: 'blob', ink: true }), w('be', 84.01, 'script', 1.05, 1, { hl: 'box', ink: true }), w('my', 84.01, 'script', 1.05, 1, { hl: 'box', ink: true })], hearts: [84.01, 4] },
  { words: [w('BE', 85.14, 'block', 1.55, 0, { bold: true }), w('MY', 85.14, 'block', 1.55, 0, { bold: true }), w('lil', 85.67, 'script', 1.15, 1), w('baby', 85.67, 'script', 1.25, 1)], hearts: [85.67, 6] },
];
LYRICS.forEach(p => { p.from = p.words[0].t; });

export function phraseAt(t) {
  let cur = null;
  for (const p of LYRICS) if (t >= p.from) cur = p;
  return cur;
}

export const wordAlpha = (wd, t) => (t < wd.t ? 0 : wd.fade ? clamp01((t - wd.t) / wd.fade) : 1);
export const variantAt = t => Math.floor(t * LY_FPS) % 3;
export const lyricsAlpha = t => 1 - smooth(92, 97, t);

const approxMeasure = (text, font, px) => text.length * px * (font === 'script' ? 0.46 : 0.58);
const LINE_H = 1.18, GAP = 0.3, PAD = 0.22;

export function layoutLyrics(ph, W, H, measure = approxMeasure) {
  const top = LY_TOP * H, bottom = SKY * H, nl = Math.max(...ph.words.map(x => x.line)) + 1;
  const base = 100, lines = [];
  for (let l = 0; l < nl; l++) {
    const ws = ph.words.filter(x => x.line === l);
    const widths = ws.map(x => measure(x.text, x.font, base * x.size) + 2 * PAD * base * x.size);
    const width = widths.reduce((a, b) => a + b, 0) + GAP * base * (ws.length - 1);
    const height = Math.max(...ws.map(x => x.size)) * base * LINE_H;
    lines.push({ ws, widths, width, height });
  }
  const tw = Math.max(...lines.map(l => l.width)), th = lines.reduce((a, l) => a + l.height, 0);
  const extra = ph.hearts ? 1.25 : 1;
  const k = Math.min((0.88 * W) / (tw * extra), (0.92 * (bottom - top)) / (th * (ph.hearts ? 1.12 : 1)), (Math.min(W, H * 1.1) * 0.12) / base);
  const fs = base * k;
  let y = top + (bottom - top - th * k) / 2;
  const out = [];
  for (const l of lines) {
    let x = (W - l.width * k) / 2;
    l.ws.forEach((wd, i) => {
      const bw = l.widths[i] * k, bh = wd.size * fs * LINE_H;
      out.push({ word: wd, x, y: y + (l.height * k - bh) / 2, w: bw, h: bh, fs: wd.size * fs });
      x += bw + GAP * base * k;
    });
    y += l.height * k;
  }
  const hearts = [];
  if (ph.hearts) {
    const r = mulberry(Math.round(ph.from * 100));
    const x0 = Math.min(...out.map(b => b.x)), x1 = Math.max(...out.map(b => b.x + b.w));
    const y0 = Math.min(...out.map(b => b.y)), y1 = Math.max(...out.map(b => b.y + b.h));
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, n = ph.hearts[1];
    const hit = (x, y, sz) => out.some(b => x < b.x + b.w && x + sz > b.x && y < b.y + b.h && y + sz > b.y)
      || hearts.some(h => x < h.x + h.w + 2 && x + sz + 2 > h.x && y < h.y + h.h + 2 && y + sz + 2 > h.y);
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2 + r() * 0.5, s = fs * (0.32 + 0.16 * r()), d0 = 0.15 + 0.3 * r();
      let placed = null;
      for (let tryA = 0; tryA < 7 && !placed; tryA++) {
        const a = a0 + (tryA % 2 ? 1 : -1) * Math.ceil(tryA / 2) * 0.35;
        for (let step = 0; step < 14 && !placed; step++) {
          const d = fs * (d0 + 0.18 * step);
          const hx = Math.max(2, Math.min(W - s - 2, cx + Math.cos(a) * ((x1 - x0) / 2 + d) - s / 2));
          const hy = Math.max(top * 0.5, Math.min(bottom - s - 2, cy + Math.sin(a) * ((y1 - y0) / 2 + d * 0.6) - s / 2));
          if (!hit(hx, hy, s)) placed = { x: hx, y: hy, w: s, h: s, i };
        }
      }
      if (placed) hearts.push(placed);
    }
  }
  return { words: out, hearts, fs, from: ph.hearts ? ph.hearts[0] : Infinity };
}

const LY = { ready: false, cache: new Map(), layoutKey: '', layouts: null, mctx: null };

export async function loadLyricFonts() {
  if (typeof document === 'undefined' || !window.FontFace) return;
  for (const k of Object.keys(FONTS)) {
    const f = FONTS[k], bin = atob(f.data), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const face = new FontFace(f.family, buf.buffer, { weight: String(f.weight) });
    try { await face.load(); document.fonts.add(face); } catch (e) { }
  }
  LY.ready = true;
}

const fontCss = (font, px) => `${FONTS[font].weight} ${px}px ${FONTS[font].family}, ${font === 'script' ? 'cursive' : 'sans-serif'}`;

function lyMeasure(text, font, px) {
  if (!LY.mctx) LY.mctx = document.createElement('canvas').getContext('2d');
  LY.mctx.font = fontCss(font, px);
  return LY.mctx.measureText(text).width;
}

function lyCanvas(wd, ht) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(wd)); c.height = Math.max(1, Math.ceil(ht));
  return c;
}

function boil(src, amp, seed) {
  const r = mulberry(seed), ph = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28];
  const a = lyCanvas(src.width, src.height), b = lyCanvas(src.width, src.height);
  const ga = a.getContext('2d'), gb = b.getContext('2d');
  for (let y = 0; y < src.height; y += 2) {
    const dx = amp * (Math.sin(y * 0.11 + ph[0]) * 0.6 + Math.sin(y * 0.37 + ph[1]) * 0.4);
    ga.drawImage(src, 0, y, src.width, 2, dx, y, src.width, 2);
  }
  for (let x = 0; x < src.width; x += 2) {
    const dy = amp * (Math.sin(x * 0.09 + ph[2]) * 0.6 + Math.sin(x * 0.31 + ph[3]) * 0.4);
    gb.drawImage(a, x, 0, 2, src.height, x, dy, 2, src.height);
  }
  return b;
}

function blobPath(g, x, y, bw, bh, seed, round) {
  const r = mulberry(seed), n = 36, ph = [r() * 6.28, r() * 6.28];
  g.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const p = round ? 2.2 : 5, sx = Math.sign(ca) * Math.pow(Math.abs(ca), 2 / p), sy = Math.sign(sa) * Math.pow(Math.abs(sa), 2 / p);
    const k = 1 + 0.05 * Math.sin(a * 5 + ph[0]) + 0.035 * Math.sin(a * 11 + ph[1]) + (r() - 0.5) * 0.03;
    const px = x + bw / 2 + (sx * bw * k) / 2, py = y + bh / 2 + (sy * bh * k) / 2;
    if (i) g.lineTo(px, py); else g.moveTo(px, py);
  }
  g.closePath();
}

function heartPath(g, cx, cy, s, seed) {
  const r = mulberry(seed);
  g.beginPath();
  for (let i = 0; i <= 48; i++) {
    const a = (i / 48) * Math.PI * 2, k = 1 + (r() - 0.5) * 0.06;
    const hx = 16 * Math.pow(Math.sin(a), 3), hy = -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a));
    const px = cx + (hx / 34) * s * k, py = cy + (hy / 34) * s * k + s * 0.04;
    if (i) g.lineTo(px, py); else g.moveTo(px, py);
  }
  g.closePath();
}

function wordVariant(box, v) {
  const wd = box.word, fs = box.fs;
  const pad = fs * 0.6, cw = box.w + 2 * pad, ch = box.h + 2 * pad;
  {
    const seed = Math.round(wd.t * 100) * 7 + wd.text.length * 13 + v * 101;
    const r = mulberry(seed);
    const base = lyCanvas(cw, ch), g = base.getContext('2d');
    if (wd.hl === 'blob' || wd.hl === 'soft' || wd.hl === 'box') {
      g.fillStyle = wd.hl === 'soft' ? C_BLOB_SOFT : C_BLOB;
      const ex = wd.hl === 'box' ? 0.08 : 0.16;
      blobPath(g, pad - fs * ex, pad + box.h * 0.12, box.w + 2 * fs * ex, box.h * 0.82, seed + 1, wd.hl !== 'box');
      g.fill();
    } else if (wd.hl === 'heart') {
      g.fillStyle = C_BLOB;
      heartPath(g, pad + box.w / 2, pad + box.h * 0.52, box.h * 1.05, seed + 2);
      g.fill();
    }
    const ink = lyCanvas(cw, ch), gi = ink.getContext('2d');
    gi.font = fontCss(wd.font, fs);
    gi.textBaseline = 'middle';
    gi.lineJoin = 'round';
    const tx0 = pad + PAD * fs, ty = pad + box.h * 0.53;
    const color = wd.ink ? C_INK : wd.color;
    const draw = (dx, dy, col) => {
      let x = tx0;
      for (let i = 0; i < wd.text.length; i++) {
        const chh = wd.text[i];
        const adv = gi.measureText(wd.text.slice(0, i + 1)).width - gi.measureText(wd.text.slice(0, i)).width;
        gi.save();
        gi.translate(x + adv / 2 + dx + (r() - 0.5) * fs * 0.05, ty + dy + (r() - 0.5) * fs * 0.06);
        gi.rotate((r() - 0.5) * 0.09);
        gi.scale(1 + (r() - 0.5) * 0.06, 1 + (r() - 0.5) * 0.06);
        gi.fillStyle = col; gi.strokeStyle = col;
        gi.lineWidth = fs * (wd.bold ? 0.085 : wd.font === 'block' ? 0.04 : 0.015);
        gi.fillText(chh, -adv / 2, 0);
        gi.strokeText(chh, -adv / 2, 0);
        gi.restore();
        x += adv;
      }
    };
    if (wd.hl === 'shadow') draw(fs * 0.07, fs * 0.08, C_ROSE);
    draw(0, 0, color);
    g.drawImage(ink, 0, 0);
    const boiled = boil(base, Math.max(0.6, fs * 0.022), seed + 3);
    const fin = lyCanvas(cw, ch), gf = fin.getContext('2d');
    if (!wd.ink) { gf.shadowColor = 'rgba(255,226,214,0.45)'; gf.shadowBlur = fs * 0.22; }
    gf.drawImage(boiled, 0, 0);
    return fin;
  }
}

function heartVariant(s, seed, v) {
  const pad = s * 0.3, c = lyCanvas(s + 2 * pad, s + 2 * pad), g = c.getContext('2d');
  g.fillStyle = C_HEART;
  heartPath(g, pad + s / 2, pad + s / 2, s * 0.95, seed * 7 + v * 31);
  g.fill();
  return boil(c, Math.max(0.5, s * 0.03), seed * 13 + v);
}

function entryFor(key, ph, pad, make) {
  let e = LY.cache.get(key);
  if (!e) { e = { sprites: [], pad, ph, make }; LY.cache.set(key, e); }
  return e;
}

function grow(e, budget) {
  while (e.sprites.length < 3 && budget.n > 0) { e.sprites.push(e.make(e.sprites.length)); budget.n--; }
  return e;
}

function entriesOf(pi, L) {
  const out = [];
  for (const b of L.words) {
    const wd = b.word;
    out.push([b, entryFor(`w|${pi}|${wd.text}|${wd.t}`, pi, b.fs * 0.6, v => wordVariant(b, v))]);
  }
  for (const hb of L.hearts) out.push([hb, entryFor(`h|${pi}|${hb.i}`, pi, hb.w * 0.3, v => heartVariant(hb.w, hb.i + 1, v))]);
  return out;
}

function syncLayout(W, H) {
  const key = `${W}x${H}`;
  if (LY.layoutKey !== key) { LY.layoutKey = key; LY.layouts = new Map(); LY.cache.clear(); }
}

function layoutOf(pi, W, H) {
  const ph = LYRICS[pi];
  if (!LY.layouts.has(ph)) LY.layouts.set(ph, layoutLyrics(ph, W, H, lyMeasure));
  return LY.layouts.get(ph);
}

const phraseIndex = t => { let k = -1; LYRICS.forEach((p, i) => { if (t >= p.from) k = i; }); return k; };

export function prewarmLyrics(t, W, H, n = 1) {
  if (!LY.ready || typeof document === 'undefined') return;
  syncLayout(W, H);
  const ci = phraseIndex(t);
  for (const [k, e] of LY.cache) if (e.ph < ci) LY.cache.delete(k);
  const budget = { n };
  for (let pi = Math.max(0, ci); pi < LYRICS.length && LYRICS[pi].from <= t + 4 && budget.n > 0; pi++) {
    for (const [, e] of entriesOf(pi, layoutOf(pi, W, H))) { grow(e, budget); if (budget.n <= 0) break; }
  }
}

export function lyricsCacheInfo() {
  let built = 0;
  const phs = new Set();
  for (const e of LY.cache.values()) { built += e.sprites.length; phs.add(e.ph); }
  return { built, phrases: [...phs] };
}



export function drawLyrics(g, t, W, H) {
  if (!LY.ready || !g) return;
  const pi = phraseIndex(t), A = lyricsAlpha(t);
  if (pi < 0 || A <= 0) return;
  syncLayout(W, H);
  const L = layoutOf(pi, W, H), v = variantAt(t), all = { n: Infinity };
  g.save();
  for (const [b, e] of entriesOf(pi, L)) {
    const isWord = !!b.word;
    const a = isWord ? wordAlpha(b.word, t) * A : t >= L.from ? A * clamp01((t - L.from) / 0.15) : 0;
    if (a <= 0) continue;
    grow(e, all);
    g.globalAlpha = a;
    g.drawImage(e.sprites[(v + (isWord ? b.word.text.length : b.i)) % 3], b.x - e.pad, b.y - e.pad);
  }
  g.restore();
}
