import math
import struct
import subprocess
import sys

SR, HOP = 4000, 40


def pcm(path, filt):
    out = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-af', filt, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'],
                         capture_output=True, check=True).stdout
    return struct.unpack('<%dh' % (len(out) // 2), out)


def env(x):
    e = []
    for i in range(0, len(x) - HOP, HOP):
        s = 0
        for v in x[i:i + HOP]:
            s += v * v
        e.append(math.log(1 + math.sqrt(s / HOP)))
    return e


def onsets(e, k):
    d = [0.0] + [max(0.0, e[i] - e[i - 1]) for i in range(1, len(e))]
    d = [d[i] + d[i - 1] if i else d[i] for i in range(len(d))]
    m = sum(d) / len(d)
    out = []
    for i in range(6, len(d) - 6):
        if d[i] > k * m and d[i] == max(d[i - 6:i + 7]):
            out.append((i * HOP / SR, d[i] / m))
    return out


if __name__ == '__main__':
    low = onsets(env(pcm(sys.argv[1], 'lowpass=f=120,lowpass=f=120')), 2.0)
    mid = onsets(env(pcm(sys.argv[1], 'highpass=f=1500')), 2.0)
    lo, hi = float(sys.argv[2]), float(sys.argv[3])
    print('LOW (<120Hz) onsets: time  strength  phase-in-bar(0.87 + k*1.83)')
    for t, s in low:
        if lo <= t < hi:
            print('  %6.2f  %5.1f  %4.2f' % (t, s, ((t - 0.87) / 1.83) % 1 * 4))
    print('HIGH (>1.5kHz, snare/clap) onsets:')
    print('  ' + ' '.join('%.2f(%.0f)' % (t, s) for t, s in mid if lo <= t < hi and s > 3))
