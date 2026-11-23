// Headless smoke test: loads index.html?test in Edge (GL and 2D, phone and desktop)
// and reads the verdict the page writes onto <html data-test="..."> / data-err.
// Run: node tests/check.mjs
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PAGE = pathToFileURL(resolve(dirname(fileURLToPath(import.meta.url)), '..', 'index.html')).href;
const SIZES = [[390, 844], [1440, 900]];
const MODES = ['', 'nogl'];

function dumpDom(url, w, h) {
  const profile = mkdtempSync(join(tmpdir(), 'rana-edge-'));
  const args = [
    '--headless=new', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--no-first-run', '--no-default-browser-check', `--user-data-dir=${profile}`,
    '--virtual-time-budget=60000', `--window-size=${w},${h}`, '--dump-dom', url,
  ];
  return new Promise(res => {
    execFile(EDGE, args, { timeout: 240000, maxBuffer: 1 << 26 }, (err, stdout) => {
      try { rmSync(profile, { recursive: true, force: true }); } catch { /* Edge may still hold a lock */ }
      res({ err, dom: String(stdout || '') });
    });
  });
}

const attr = (dom, name) => {
  const tag = (dom.match(/<html\b[^>]*>/i) || [''])[0];
  const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
  return m ? m[1].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&') : undefined;
};

let failed = 0;
for (const [w, h] of SIZES) {
  for (const mode of MODES) {
    const url = `${PAGE}?test${mode ? '&' + mode : ''}`;
    const { err, dom } = await dumpDom(url, w, h);
    const test = attr(dom, 'data-test'), pageErr = attr(dom, 'data-err'), renderer = attr(dom, 'data-renderer');
    const problems = [];
    if (err && !dom) problems.push(`edge: ${err.message}`);
    if (pageErr !== undefined) problems.push(`data-err="${pageErr}"`);
    if (test !== 'ok') problems.push(`data-test="${test}"`);
    if (mode === 'nogl' && renderer !== '2d') problems.push(`renderer="${renderer}" (expected 2d)`);
    const label = `${w}x${h} ${mode || 'gl'}`.padEnd(14);
    if (problems.length) { failed++; console.log(`FAIL ${label} ${problems.join(' ')}`); }
    else console.log(`ok   ${label} renderer=${renderer}`);
  }
}
console.log(failed ? `\n${failed} of 4 runs failed` : '\nall 4 runs ok');
process.exit(failed ? 1 : 0);
