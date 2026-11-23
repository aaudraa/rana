// True-size screenshots at several viewports -> tests/out/<w>x<h>_<t>.png
// Headless Edge cannot make a window narrower than ~492 px, so each frame is an exact-size
// iframe of index.html inside a larger window, then cropped (needs ffmpeg on PATH).
// Run: node tests/shots.mjs
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)));
const OUT = join(ROOT, 'out');
const TIMES = [2.5, 20, 36.95, 37.6, 41, 47, 56, 62.9, 70, 77.5, 86, 94];
const SIZES = [[360, 640], [390, 844], [1440, 900], [1920, 1080]];
mkdirSync(OUT, { recursive: true });

const FRAME = join(OUT, 'frame.html');
writeFileSync(FRAME, `<!doctype html><html><body style="margin:0;background:#000">
<script>
const q = new URLSearchParams(location.search);
const f = document.createElement('iframe');
f.width = q.get('w'); f.height = q.get('h'); f.style.border = '0'; f.style.display = 'block';
f.src = '../../index.html?t=' + q.get('t');
document.body.appendChild(f);
</script></body></html>`);
const frameUrl = pathToFileURL(FRAME).href;
const raw = join(OUT, 'raw.png');

let n = 0;
for (const [w, h] of SIZES) {
  for (const t of TIMES) {
    const profile = mkdtempSync(join(tmpdir(), 'rana-shot-'));
    try {
      execFileSync(EDGE, [
        '--headless=new', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        '--no-first-run', `--user-data-dir=${profile}`, '--hide-scrollbars', '--allow-file-access-from-files',
        '--virtual-time-budget=20000', `--screenshot=${raw}`, `--window-size=${w + 200},${h + 100}`,
        `${frameUrl}?w=${w}&h=${h}&t=${t}`,
      ], { stdio: 'ignore', timeout: 90000 });
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', raw, '-vf', `crop=${w}:${h}:0:0`, join(OUT, `${w}x${h}_${t}.png`)]);
      n++;
    } finally {
      try { rmSync(profile, { recursive: true, force: true }); } catch { /* Edge may still hold a lock */ }
    }
  }
}
console.log(`${n} screenshots in ${OUT}`);
