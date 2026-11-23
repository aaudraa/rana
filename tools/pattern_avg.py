import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from onsets_dump import pcm, env
from grid_scan import flux, peak

DOWN = [0.82, 2.66, 4.51, 6.36, 8.22, 10.06, 11.90, 13.72, 15.56, 17.39, 19.22, 21.04, 22.87, 24.70, 26.52, 28.36, 30.20, 32.03, 33.86, 35.69]


def main():
    path = sys.argv[1]
    lo = flux(env(pcm(path, 'lowpass=f=120,lowpass=f=120')))
    hi = flux(env(pcm(path, 'highpass=f=1500')))
    names = ['1', '1&', '2', '2&', '3', '3&', '4', '4&']
    for label, bars in [('intro 0-2', range(0, 3)), ('verse 3-10', range(3, 11)), ('verse 11-19', range(11, 20))]:
        L = [0.0] * 8
        H = [0.0] * 8
        J = [0.0] * 8
        n = 0
        for b in bars:
            d = DOWN[b]
            nxt = DOWN[b + 1] if b + 1 < len(DOWN) else d + 1.835
            step = (nxt - d) / 8
            for q in range(8):
                l, tl = peak(lo, d + q * step, 0.035)
                h, th = peak(hi, d + q * step, 0.035)
                L[q] += l
                H[q] += h
                J[q] += abs(tl - (d + q * step))
            n += 1
        print('%-12s' % label + ''.join('  %-3s L%4.1f H%4.1f' % (names[q], L[q] / n, H[q] / n) for q in range(8)))


if __name__ == '__main__':
    main()
