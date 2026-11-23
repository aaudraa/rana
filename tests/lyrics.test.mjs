import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LYRICS, phraseAt, wordAlpha, variantAt, lyricsAlpha, layoutLyrics, SKY } from '../src/lyrics.js';
import { T } from '../src/timeline.js';

const words = LYRICS.flatMap(p => p.words);

test('word times never go backwards and stay inside the lyric window', () => {
  for (let i = 1; i < words.length; i++) assert.ok(words[i].t >= words[i - 1].t, `${words[i].text} at ${words[i].t}`);
  assert.ok(words[0].t >= T.lyricsFrom - 0.2);
  assert.ok(words.every(w => w.t <= 88.5));
});

test('each phrase starts with its first word and ends where the next begins', () => {
  LYRICS.forEach((p, i) => {
    assert.equal(p.from, p.words[0].t);
    const next = LYRICS[i + 1];
    if (next) assert.ok(p.words.every(w => w.t < next.from));
  });
});

test('the measured key moments land where the song sings them', () => {
  const at = txt => words.find(w => w.text === txt).t;
  assert.ok(Math.abs(at('OH') - 67.87) < 0.05);
  assert.ok(Math.abs(at('WAITING') - 73.01) < 0.05);
  assert.ok(Math.abs(at('Till') - 78.51) < 0.05);
  assert.ok(Math.abs(LYRICS.at(-1).from - 85.14) < 0.05);
});

test('one phrase at a time, with hard cuts', () => {
  assert.equal(phraseAt(67.8), null);
  assert.equal(phraseAt(70), LYRICS[1]);
  assert.equal(phraseAt(LYRICS[3].from - 1e-6), LYRICS[2]);
  assert.equal(phraseAt(LYRICS[3].from), LYRICS[3]);
  assert.equal(phraseAt(91.9), LYRICS.at(-1));
});

test('words pop in, except the ones that fade in', () => {
  const pop = words.find(w => w.text === 'DAY');
  assert.equal(wordAlpha(pop, pop.t - 0.01), 0);
  assert.equal(wordAlpha(pop, pop.t), 1);
  const adore = words.find(w => w.text === 'ADORE');
  assert.ok(adore.fade >= 0.4 && adore.fade <= 0.6);
  assert.ok(wordAlpha(adore, adore.t + adore.fade / 2) > 0.2 && wordAlpha(adore, adore.t + adore.fade / 2) < 0.8);
  assert.equal(wordAlpha(adore, adore.t + adore.fade), 1);
  assert.ok(words.find(w => w.text === 'Please').fade > 0);
});

test('lines boil at about 9 frames per second over 3 drawings', () => {
  const seen = new Set();
  for (let k = 0; k < 9; k++) seen.add(variantAt(80 + k / 9 + 0.01));
  assert.equal(seen.size, 3);
  assert.equal(variantAt(80.01), variantAt(80.1));
});

test('lyrics fade out with the picture from 92 to 97', () => {
  assert.equal(lyricsAlpha(91.9), 1);
  assert.ok(lyricsAlpha(94.5) > 0.2 && lyricsAlpha(94.5) < 0.8);
  assert.equal(lyricsAlpha(97), 0);
});

for (const [W, H] of [[360, 640], [390, 844], [1440, 900], [1920, 1080]]) {
  test(`every phrase fits in the sky above the tulips at ${W}x${H}`, () => {
    for (const p of LYRICS) {
      const L = layoutLyrics(p, W, H);
      for (const b of [...L.words, ...L.hearts]) {
        assert.ok(b.x >= 0 && b.x + b.w <= W, `${p.from}: x ${b.x.toFixed(0)}..${(b.x + b.w).toFixed(0)}`);
        assert.ok(b.y >= 0 && b.y + b.h <= SKY * H, `${p.from}: y ${b.y.toFixed(0)}..${(b.y + b.h).toFixed(0)} > ${(SKY * H).toFixed(0)}`);
      }
      assert.ok(L.fs >= Math.min(W, H) * 0.045, `${p.from}: font ${L.fs.toFixed(1)} px is too small`);
    }
  });
}

test('hearts never sit on top of a word', () => {
  for (const [W, H] of [[360, 640], [390, 844], [1920, 1080]]) {
    for (const p of LYRICS) {
      const L = layoutLyrics(p, W, H);
      for (const h of L.hearts) for (const b of L.words) {
        const hit = h.x < b.x + b.w && h.x + h.w > b.x && h.y < b.y + b.h && h.y + h.h > b.y;
        assert.ok(!hit, `${W}x${H} ${p.from}: heart ${h.i} covers "${b.word.text}"`);
      }
    }
  }
});
