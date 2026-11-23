import { makeGrid, gridClear, gridPut } from './grid.js';
import { RAMP, gid, orientId } from './glyphs.js';
import { smooth } from './util.js';
import { initRender, resizeRender, present, clearLayers, glow, dims, layers } from './render.js';
import { makeView, demoButterfly, demoHover, renderStory } from './scene.js';
import { loadLyricFonts, drawLyrics, prewarmLyrics, lyricsCacheInfo } from './lyrics.js';
import { timeSource, qualityStep, QUALITY, AUDIO_WAIT } from './clock.js';
import { T } from './timeline.js';

const qs = new URLSearchParams(location.search);
const STILL = qs.has('t') ? (parseFloat(qs.get('t')) || 0) : null;
const REC = qs.has('rec');
const TEST = qs.has('test');
const BENCH = qs.has('bench');
const DEMO = qs.get('demo') || '';
const FONT_PX = qs.has('f') ? parseFloat(qs.get('f')) : 0;
const BG = '#050608';

let grid = makeGrid(1, 1);
let view = null;
let RD = null;
let level = 0;
const shake = [0, 0];

function demoGrid(t) {
  const { cols, rows } = grid;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const u = c / (cols - 1), v = r / (rows - 1);
      const band = (r / 6) | 0;
      let gi;
      if (band % 3 === 2) gi = orientId((c / 3 + t) * Math.PI / 4);
      else gi = gid(RAMP[Math.floor(u * (RAMP.length - 1))]);
      gridPut(grid, r * cols + c, gi, 0.55 + 0.45 * u, 0.75 + 0.25 * (1 - v), 1);
    }
  }
}

function renderAt(t) {
  clearLayers(BG);
  gridClear(grid);
  shake[0] = 0; shake[1] = 0;
  const Ls = layers();
  if (!DEMO && t >= T.end) {
    present(grid, 0, 0);
    return;
  }
  let g = 0.9;
  if (DEMO === 'grid') demoGrid(t);
  else if (DEMO === 'butterfly') demoButterfly(t, view, grid);
  else if (DEMO === 'hover') demoHover(t, view, grid);
  else {
    const o = renderStory(t, view, grid, Ls.fx);
    shake[0] = o.shake[0]; shake[1] = o.shake[1]; g = o.glow;
  }
  present(grid, shake[0], shake[1]);
  glow(g);
  if (DEMO) return;
  prewarmLyrics(t, Ls.W, Ls.H);
  drawLyrics(Ls.ly, t, Ls.W, Ls.H);
  const k = smooth(T.fadeFrom, T.end, t);
  if (k > 0) {
    Ls.ly.fillStyle = `rgba(5,6,8,${k})`;
    Ls.ly.fillRect(0, 0, Ls.W, Ls.H);
  }
}

function buildView() {
  const q = QUALITY[level];
  view = makeView(RD, q.SX, q.SY);
  view.back = q.back;
}

function onResize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  RD = resizeRender(Math.max(1, window.innerWidth), Math.max(1, window.innerHeight), dpr, FONT_PX * dpr || 0);
  grid = makeGrid(RD.cols, RD.rows);
  buildView();
}

function selfTest() {
  const fails = [];
  const check = (name, ok) => { if (!ok) fails.push(name); };
  const TIMES = [0.3, 0.9, 12, 30.5, 36.95, 37.2, 38.5, 45, 52.5, 56, 61.5, 62.8, 70, 76.9, 86, 93, 97.5];
  const tryAll = label => {
    for (const t of TIMES) {
      try { renderAt(t); } catch (e) { fails.push(`${label}@${t}: ${e.message}`); }
    }
  };
  const inkAt = t => {
    renderAt(t);
    let n = 0;
    for (const v of grid.G) if (v >= 0) n++;
    return n;
  };
  const lyInk = (t, x, y, w, h) => {
    renderAt(t);
    const d = layers().ly.getImageData(x, y, w, h).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
    return n;
  };
  tryAll('render');
  const Ls = layers();
  check('blackBeforeFirstHit', inkAt(0.3) === 0);
  check('glassAt20', inkAt(20) > 100);
  check('butterfliesAt45', inkAt(45) > 100);
  check('fieldAt70', inkAt(70) > grid.N * 0.2);
  check('fontsLoaded', document.fonts.check('700 20px rblock') && document.fonts.check('600 20px rscript'));
  check('lyricsInSky@70', lyInk(70, 0, 0, Ls.W, Math.floor(Ls.H * 0.34)) > 50);
  check('noLyricsInField@70', lyInk(70, 0, Math.ceil(Ls.H * 0.36), Ls.W, Math.floor(Ls.H * 0.6)) === 0);
  check('noLyricsBefore@67', lyInk(67.5, 0, 0, Ls.W, Ls.H) === 0);
  check('blackAtEnd', inkAt(97.2) === 0);
  {
    for (let i = 0; i < 40; i++) prewarmLyrics(66 + i / 30, Ls.W, Ls.H);
    const before = lyricsCacheInfo().built;
    drawLyrics(Ls.ly, 69.3, Ls.W, Ls.H);
    check('lyricsBuiltBeforeTheyPop', before > 0 && lyricsCacheInfo().built === before);
    for (let i = 0; i < 40; i++) prewarmLyrics(80 + i / 30, Ls.W, Ls.H);
    drawLyrics(Ls.ly, 81, Ls.W, Ls.H);
    check('oldLyricsFreed', lyricsCacheInfo().phrases.every(k => k >= 5));
  }
  {
    renderAt(96.99);
    const d = layers().ly.getImageData(Ls.W >> 1, Ls.H >> 1, 1, 1).data;
    check('fadedAt97', d[3] >= 250);
  }
  {
    const keep = [window.innerWidth, window.innerHeight];
    for (const [w, h] of [[360, 640], [1920, 1080], [640, 360]]) {
      RD = resizeRender(w, h, 1, 0);
      grid = makeGrid(RD.cols, RD.rows);
      buildView();
      tryAll(`resize${w}x${h}`);
    }
    RD = resizeRender(keep[0], keep[1], Math.min(window.devicePixelRatio || 1, 2), 0);
    grid = makeGrid(RD.cols, RD.rows);
    buildView();
  }
  {
    const l0 = level;
    level = qualityStep(level, Array(60).fill(45));
    buildView();
    check('qualityStepsDown', level === l0 + 1 && view.SX * view.SY < 12);
    tryAll('lowQuality');
    check('lowQualityField', inkAt(70) > grid.N * 0.15);
    level = l0;
    buildView();
  }
  return fails;
}

function bench() {
  const out = [];
  for (const t0 of [20, 38.5, 45, 57, 63, 75]) {
    for (let i = 0; i < 5; i++) renderAt(t0 + i / 30);
    const a = performance.now();
    for (let i = 0; i < 30; i++) renderAt(t0 + i / 30);
    out.push(`${t0}:${((performance.now() - a) / 30).toFixed(1)}`);
  }
  return out.join(' ');
}

async function boot() {
  const html = document.documentElement;
  window.addEventListener('error', e => html.setAttribute('data-err', String(e.message || e)));
  initRender({ noGL: qs.has('nogl') });
  onResize();
  const start = document.getElementById('start');
  const replayBtn = document.getElementById('replay');
  const audio = document.getElementById('music');
  if (window.matchMedia && matchMedia('(pointer: coarse)').matches) start.querySelector('.label').textContent = 'dokun';
  await loadLyricFonts();
  window.__renderAt = t => { renderAt(t); return dims().cols + 'x' + dims().rows; };
  if (TEST || BENCH || REC || STILL !== null || DEMO) {
    start.classList.add('hide');
    start.style.display = 'none';
    window.addEventListener('resize', () => { onResize(); if (STILL !== null) renderAt(STILL); });
    if (TEST) {
      let fails;
      try { fails = selfTest(); } catch (e) { fails = ['selfTest: ' + e.message]; }
      html.setAttribute('data-test', fails.length ? fails.join('; ') : 'ok');
      return;
    }
    if (BENCH) { html.setAttribute('data-bench', bench()); return; }
    if (REC) return;
    if (STILL !== null) { renderAt(STILL); return; }
    const t0 = performance.now();
    const loop = () => { renderAt((performance.now() - t0) / 1000); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
    return;
  }

  const now = () => performance.now() / 1000;
  let started = false, clock = { t0: 0, wait: null }, replayShown = false, lastT = 0;
  let hist = [], lastFrame = 0;
  const play = from => {
    try { audio.currentTime = from; } catch (e) { }
    try { const p = audio.play(); if (p && p.catch) p.catch(() => { }); } catch (e) { }
  };
  const begin = () => {
    clock = { t0: now(), wait: now() + AUDIO_WAIT };
    replayShown = false;
    replayBtn.classList.remove('show');
    play(0);
  };
  const resume = () => {
    if (!started || !audio.paused || audio.ended || lastT > T.end - 0.5) return;
    play(Math.max(0, lastT));
  };
  start.addEventListener('click', () => {
    if (started) return;
    started = true;
    start.classList.add('hide');
    const el = document.documentElement;
    try {
      const fs = el.requestFullscreen || el.webkitRequestFullscreen;
      if (fs) { const p = fs.call(el); if (p && p.catch) p.catch(() => { }); }
    } catch (e) { }
    begin();
  });
  replayBtn.addEventListener('click', ev => { ev.stopPropagation(); begin(); });
  window.addEventListener('pointerdown', ev => { if (!(ev.target && ev.target.closest && ev.target.closest('button'))) resume(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') resume(); });
  let resizeQueued = false;
  window.addEventListener('resize', () => {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => { resizeQueued = false; onResize(); renderAt(started ? lastT : 0); });
  });
  renderAt(0);
  const loop = () => {
    if (started) {
      const n = now();
      clock = timeSource(clock, n, audio);
      lastT = n - clock.t0;
      renderAt(lastT);
      if (lastFrame && lastT > 0.5 && lastT < T.end) {
        hist.push((n - lastFrame) * 1000);
        if (hist.length > 90) hist.shift();
        const next = qualityStep(level, hist);
        if (next !== level) { level = next; hist = []; buildView(); }
      }
      lastFrame = n;
      if (lastT > T.end && !replayShown) { replayShown = true; replayBtn.classList.add('show'); }
    }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

boot();
