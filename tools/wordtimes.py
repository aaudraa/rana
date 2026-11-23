import subprocess
import sys

W, H, FPS, OFFSET = 180, 135, 30, 67.04
BG = (251, 208, 206)


def frames(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-vf', 'scale=%d:%d' % (W, H), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                         capture_output=True, check=True).stdout
    n = W * H * 3
    for i in range(0, len(raw) - n + 1, n):
        yield raw[i:i + n]


def ink(fr):
    m = bytearray(W * H)
    x0, x1, y0, y1 = int(W * 0.07), int(W * 0.93), int(H * 0.08), int(H * 0.92)
    for y in range(y0, y1):
        for x in range(x0, x1):
            i = (y * W + x) * 3
            d = abs(fr[i] - BG[0]) + abs(fr[i + 1] - BG[1]) + abs(fr[i + 2] - BG[2])
            if d > 120:
                m[y * W + x] = 1
    return m


def dilate(m):
    out = bytearray(m)
    for y in range(1, H - 1):
        for x in range(1, W - 1):
            if m[y * W + x]:
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        out[(y + dy) * W + x + dx] = 1
    return out


def main():
    prev = []
    rows = []
    for f, fr in enumerate(frames(sys.argv[1])):
        m = ink(fr)
        if prev:
            seen = bytearray(W * H)
            for p in prev:
                for i in range(W * H):
                    if p[i]:
                        seen[i] = 1
            new = sum(1 for i in range(W * H) if m[i] and not seen[i])
            gone = sum(1 for i in range(W * H) if seen[i] and not m[i])
            rows.append((f, new, gone, sum(m)))
        prev = (prev + [dilate(m)])[-3:]
    print('frame  video_t  song_t   new  gone  ink')
    for f, new, gone, tot in rows:
        if new > 60:
            print('%5d  %6.2f  %6.2f  %4d  %4d  %4d' % (f, f / FPS, f / FPS + OFFSET, new, gone, tot))


if __name__ == '__main__':
    main()
