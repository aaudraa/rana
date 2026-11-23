import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from onsets_dump import pcm, env
from grid_scan import flux, peak

SHATTER = 37.0
DOWN = [0.82, 2.66, 4.51, 6.36, 8.22, 10.06, 11.90, 13.72, 15.56, 17.39, 19.22, 21.04, 22.87, 24.70, 26.52, 28.36, 30.20, 32.03, 33.86, 35.69]
SLOT = {0: 0.85, 3: 0.55, 4: 0.75, 6: 1.0}


def main():
    path = sys.argv[1]
    lo = flux(env(pcm(path, 'lowpass=f=120,lowpass=f=120')))
    hi = flux(env(pcm(path, 'highpass=f=1500')))
    raw = []
    for b, d in enumerate(DOWN):
        bar = (DOWN[b + 1] if b + 1 < len(DOWN) else d + 1.835) - d
        for q in SLOT:
            g = d + q * bar / 8
            if g >= SHATTER - 0.08:
                continue
            l, tl = peak(lo, g, 0.035)
            h, th = peak(hi, g, 0.035)
            t = tl if l >= h * 0.5 and l > 2.5 else th if h > 3 else g
            raw.append((q, t, l + h))
    avg = {q: sum(s for qq, _, s in raw if qq == q) / sum(1 for qq, _, _ in raw if qq == q) for q in SLOT}
    hits = []
    for q, t, s in raw:
        f = min(1.25, max(0.8, s / avg[q]))
        w = SLOT[q] * f if q != 6 else 1.0
        hits.append((t, min(0.95, max(0.3, w)) if q != 6 else 1.0))
    print('// %d hits on the drum pattern (1, 2&, 3, 4)' % len(hits))
    print('export const HITS = [%s];' % ', '.join('[%.2f, %.2f]' % h for h in hits))


if __name__ == '__main__':
    main()
