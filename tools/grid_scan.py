import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from onsets_dump import pcm, env, HOP, SR

BEAT = 1.831 / 4


def flux(e):
    d = [0.0] + [max(0.0, e[i] - e[i - 1]) for i in range(1, len(e))]
    d = [d[i] + d[i - 1] if i else d[i] for i in range(len(d))]
    m = sum(d) / len(d)
    return [v / m for v in d]


def peak(d, t, w=0.04):
    a, b = int((t - w) * SR / HOP), int((t + w) * SR / HOP) + 1
    seg = d[max(0, a):b]
    if not seg:
        return 0.0, t
    i = max(range(len(seg)), key=lambda j: seg[j])
    return seg[i], (max(0, a) + i) * HOP / SR


def main():
    path, end = sys.argv[1], float(sys.argv[2])
    lo = flux(env(pcm(path, 'lowpass=f=120,lowpass=f=120')))
    hi = flux(env(pcm(path, 'highpass=f=1500')))
    bar, rows = 0.82, []
    while bar < end:
        best = max((sum(peak(lo, bar + s + k * 0.01, 0.015)[0] for k in [0] for s in (0, 2 * BEAT)), bar + k * 0.01) for k in range(-6, 7))
        bar = best[1]
        cells = []
        for q in range(8):
            t = bar + q * BEAT / 2
            if t >= end:
                break
            l, tl = peak(lo, t)
            h, th = peak(hi, t)
            cells.append((q, t, l, h, tl, th))
        rows.append((bar, cells))
        bar += 4 * BEAT
    print('bar     ' + ''.join('   %-9s' % s for s in ['1', '1&', '2', '2&', '3', '3&', '4', '4&']))
    for bar, cells in rows:
        print('%6.2f  ' % bar + ''.join(' L%4.1f H%4.1f' % (l, h) for _, _, l, h, _, _ in cells))


if __name__ == '__main__':
    main()
