import { test } from 'node:test';
import assert from 'node:assert/strict';
import { timeSource, qualityStep, QUALITY, AUDIO_WAIT } from '../src/clock.js';

const A = (currentTime, paused = false, extra = {}) => ({ currentTime, paused, ended: false, error: null, ...extra });
const tOf = (s, now) => now - s.t0;

test('the picture holds at 0 until the music really starts, then runs with it', () => {
  let s = { t0: 100, wait: 100 + AUDIO_WAIT };
  s = timeSource(s, 101, A(0, true));
  assert.equal(tOf(s, 101), 0);
  let prev = 0, back = 0;
  for (let n = 101.5; n < 106; n += 1 / 60) {
    s = timeSource(s, n, A(Math.max(0, n - 101.5), n < 101.5));
    const t = tOf(s, n);
    back = Math.min(back, t - prev);
    prev = t;
  }
  assert.ok(back > -0.02, 'never jumps backwards');
  assert.ok(Math.abs(tOf(s, 106) - 4.5) < 0.03);
  assert.equal(s.wait, null);
});

test('paused audio freezes the picture at the audio position', () => {
  const s = timeSource({ t0: 100, wait: null }, 150, A(41.3, true));
  assert.equal(tOf(s, 150), 41.3);
  assert.equal(tOf(timeSource(s, 155, A(41.3, true)), 155), 41.3);
});

test('if the audio fails, the clock falls back to wall time from the start', () => {
  const err = { code: 4 };
  let s = { t0: 200, wait: 200 + AUDIO_WAIT };
  s = timeSource(s, 200.5, A(0, true, { error: err }));
  assert.equal(s.wait, null);
  assert.ok(Math.abs(tOf(s, 210) - 10) < 0.6);
  assert.equal(tOf(timeSource(s, 230, A(0, true, { error: err })), 230), tOf(s, 230));
});

test('if the music never starts (autoplay blocked) the picture runs silently after the wait', () => {
  let s = { t0: 0, wait: AUDIO_WAIT };
  s = timeSource(s, AUDIO_WAIT + 0.01, A(0, true));
  assert.equal(s.wait, null);
  assert.ok(tOf(timeSource(s, 20, A(0, true)), 20) > 16);
});

test('small drift is absorbed gently, a big jump is followed at once', () => {
  let s = timeSource({ t0: 100, wait: null }, 110, A(10.04));
  const t1 = tOf(s, 110);
  assert.ok(t1 > 10 && t1 < 10.04, 'small drift is not snapped');
  for (let k = 1; k <= 60; k++) s = timeSource(s, 110 + k / 60, A(10.04 + k / 60));
  assert.ok(Math.abs(tOf(s, 111) - 11.04) < 0.005, 'converges on the audio clock');
  s = timeSource(s, 111, A(30));
  assert.equal(tOf(s, 111), 30);
});

test('slow frames lower the quality step by step, fast frames leave it alone', () => {
  assert.equal(qualityStep(0, Array(60).fill(16)), 0);
  const l1 = qualityStep(0, Array(60).fill(40));
  assert.equal(l1, 1);
  assert.ok(QUALITY[l1].SX * QUALITY[l1].SY < QUALITY[0].SX * QUALITY[0].SY);
  assert.ok(QUALITY[l1].back < QUALITY[0].back);
  assert.equal(qualityStep(QUALITY.length - 1, Array(60).fill(60)), QUALITY.length - 1);
  assert.equal(qualityStep(0, Array(10).fill(60)), 0, 'needs enough frames to judge');
});
