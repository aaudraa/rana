import { T } from './timeline.js';

export const AUDIO_WAIT = 3;
const SNAP = 0.25, SLEW = 0.12;

export function timeSource(s, nowS, a) {
  let t0 = s.t0, wait = s.wait;
  if (wait !== null) {
    if (a.error || (a.currentTime > 0 && !a.paused)) wait = null;
    else if (nowS < wait) return { t0: nowS, wait };
    else wait = null;
  }
  const t = nowS - t0;
  if (a.error || a.ended || a.currentTime <= 0 || t > T.end - 0.5) return { t0, wait };
  if (a.paused) return { t0: nowS - a.currentTime, wait };
  const d = a.currentTime - t;
  t0 -= Math.abs(d) > SNAP ? d : d * SLEW;
  return { t0, wait };
}

export const QUALITY = [{ SX: 3, SY: 4, back: 1 }, { SX: 2, SY: 3, back: 0.7 }, { SX: 2, SY: 2, back: 0.45 }];

export function qualityStep(level, hist) {
  if (hist.length < 40 || level >= QUALITY.length - 1) return level;
  const med = [...hist].sort((x, y) => x - y)[hist.length >> 1];
  return med > 33 ? level + 1 : level;
}
