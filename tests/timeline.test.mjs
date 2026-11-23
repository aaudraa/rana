import { test } from 'node:test';
import assert from 'node:assert/strict';
import { T, HITS, HIT_T, impulse, hitIndex, BIRTHS } from '../src/timeline.js';

const increasing = a => a.every((v, i) => i === 0 || v > a[i - 1]);

test('hit list is increasing, weighted and ends before the shatter', () => {
  assert.ok(increasing(HIT_T));
  assert.ok(HITS.length >= 60 && HITS.length <= 130);
  assert.ok(HIT_T.every(h => h < T.shatter));
  assert.ok(HITS.every(([, w]) => w >= 0.3 && w <= 1));
  assert.equal(HIT_T[0], T.firstHit);
});

test('the drum intro hits (boom, ba-boom, crack) are all in the list', () => {
  for (const t of [0.82, 1.51, 1.75, 2.19, 2.66, 3.36, 3.6, 4.01, 4.51]) {
    assert.ok(HIT_T.some(h => Math.abs(h - t) < 0.03), `missing ${t}`);
  }
});

const DOWN = [0.82, 2.66, 4.51, 6.36, 8.22, 10.06, 11.90, 13.72, 15.56, 17.39, 19.22, 21.04, 22.87, 24.70, 26.52, 28.36, 30.20, 32.03, 33.86, 35.69];
const SLOTS = DOWN.flatMap((d, b) => {
  const bar = (DOWN[b + 1] ?? d + 1.835) - d;
  return [0, 3, 4, 6].map(q => d + (q * bar) / 8);
}).filter(t => t < T.shatter - 0.08);

test('every drum-pattern beat (1, 2&, 3, 4) before the shatter has a hit', () => {
  const missed = SLOTS.filter(g => !HIT_T.some(h => Math.abs(h - g) < 0.05));
  assert.deepEqual(missed.map(g => g.toFixed(2)), []);
});

test('no hit falls off the drum pattern', () => {
  const off = HIT_T.filter(h => !SLOTS.some(g => Math.abs(h - g) < 0.05));
  assert.deepEqual(off.map(h => h.toFixed(2)), []);
});

test('the snare crack on beat 4 is the strongest hit of its bar', () => {
  for (let b = 0; b < DOWN.length; b++) {
    const inBar = HITS.filter(([t]) => t >= DOWN[b] - 0.05 && t < (DOWN[b + 1] ?? 99) - 0.05);
    if (inBar.length < 4) continue;
    assert.equal(Math.max(...inBar.map(h => h[1])), inBar[3][1], `bar at ${DOWN[b]}`);
  }
});

test('impulse is 1 on a hit and decays', () => {
  assert.equal(impulse(HIT_T[3], HIT_T, 0.2), 1);
  assert.ok(impulse(HIT_T[3] + 0.2, HIT_T, 0.2) < 0.37);
  assert.equal(impulse(0.1, HIT_T, 0.2), 0);
});

test('hitIndex counts hits so far', () => {
  assert.equal(hitIndex(0, HIT_T), 0);
  assert.equal(hitIndex(HIT_T[0], HIT_T), 1);
  assert.equal(hitIndex(36.9, HIT_T), HIT_T.length);
});

test('22 butterfly births are increasing and inside the emergence window', () => {
  assert.equal(BIRTHS.length, 22);
  assert.ok(increasing(BIRTHS));
  assert.ok(BIRTHS[0] >= T.emergeFrom && BIRTHS[21] <= T.emergeTo);
});

test('key times match the spec', () => {
  assert.equal(T.shatter, 37.0);
  assert.equal(T.morph, 52.0);
  assert.equal(T.lyricsFrom, 68);
  assert.equal(T.fadeFrom, 92);
  assert.equal(T.end, 97);
});
