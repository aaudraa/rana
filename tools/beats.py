import math
import struct
import subprocess
import sys

SR = 4000
HOP = 40
SHATTER = 37.0


def pcm(path, filt):
    out = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-af', filt, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'],
                         capture_output=True, check=True).stdout
    return struct.unpack('<%dh' % (len(out) // 2), out)


def envelope(x):
    e = []
    for i in range(0, len(x) - HOP, HOP):
        s = 0
        for v in x[i:i + HOP]:
            s += v * v
        e.append(math.log(1 + math.sqrt(s / HOP)))
    return e


def onsets(e):
    d = [0.0] + [max(0.0, e[i] - e[i - 1]) for i in range(1, len(e))]
    d = [d[i] + d[i - 1] if i else d[i] for i in range(len(d))]
    mean = sum(d) / len(d)
    res = []
    for i in range(6, len(d) - 6):
        if d[i] > 2.2 * mean and d[i] == max(d[i - 6:i + 7]):
            res.append((i * HOP / SR, d[i]))
    return res


def main():
    path = sys.argv[1]
    low = onsets(envelope(pcm(path, 'lowpass=f=120,lowpass=f=120')))
    early = [(t, s) for t, s in low if t < SHATTER - 0.05]
    best = None
    for p100 in range(160, 200):
        P = p100 / 100
        for ph100 in range(0, int(P * 100)):
            ph = ph100 / 100
            score = 0
            for t, s in early:
                k = round((t - ph) / P)
                if abs(t - (ph + k * P)) < 0.06:
                    score += s
            if best is None or score > best[0]:
                best = (score, P, ph)
    _, P, ph = best
    big = []
    k = 0
    while ph + k * P < SHATTER - 0.3:
        g = ph + k * P
        near = [(t, s) for t, s in early if abs(t - g) < 0.12]
        if near and g > 0.5:
            big.append(max(near, key=lambda x: x[1])[0])
        k += 1
    cand = sorted([(s, t) for t, s in early if all(abs(t - b) > 0.12 for b in big)], reverse=True)
    small = []
    for s, t in cand:
        if all(abs(t - u) > 0.12 for u in small):
            small.append(t)
        if len(small) >= 3 * len(big):
            break
    small.sort()
    print('// bar period %.3f s, phase %.3f s, %d big, %d small' % (P, ph, len(big), len(small)))
    print('export const BIG_HITS = [%s];' % ', '.join('%.2f' % t for t in big))
    print('export const SMALL_HITS = [%s];' % ', '.join('%.2f' % t for t in small))


if __name__ == '__main__':
    main()
