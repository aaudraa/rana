import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const EDGE = process.env.EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function args() {
  const a = { query: '', from: 0, to: 2, fps: 30, size: '390x844', dpr: 2, audio: false, out: 'tests/out/rec.mp4', stills: '', keep: false };
  const v = process.argv.slice(2);
  for (let i = 0; i < v.length; i++) {
    const k = v[i].replace(/^--/, '');
    if (k === 'audio' || k === 'keep') a[k] = true;
    else a[k] = v[++i];
  }
  a.from = +a.from; a.to = +a.to; a.fps = +a.fps; a.dpr = +a.dpr;
  return a;
}

function launch(profile) {
  return new Promise((ok, fail) => {
    const p = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run',
      '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--allow-file-access-from-files',
      '--autoplay-policy=no-user-gesture-required', '--mute-audio', 'about:blank']);
    let buf = '';
    p.stderr.on('data', d => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
      if (m) ok({ proc: p, ws: m[1] });
    });
    p.on('exit', c => fail(new Error('edge exited ' + c)));
    setTimeout(() => fail(new Error('edge start timeout')), 20000);
  });
}

function cdp(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const pending = new Map(), waiters = [];
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const { ok, fail } = pending.get(m.id); pending.delete(m.id); m.error ? fail(new Error(JSON.stringify(m.error))) : ok(m.result); }
    else if (m.method) for (const w of waiters.slice()) if (w.method === m.method) { waiters.splice(waiters.indexOf(w), 1); w.ok(m.params); }
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, fail) => {
    const i = ++id; pending.set(i, { ok, fail });
    ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  const once = method => new Promise(ok => waiters.push({ method, ok }));
  return new Promise(ok => { ws.onopen = () => ok({ send, once, close: () => ws.close() }); });
}

async function main() {
  const a = args();
  const [w, h] = a.size.split('x').map(Number);
  const profile = mkdtempSync(join(tmpdir(), 'rana-rec-'));
  const frames = join(ROOT, 'tests', 'out', 'frames');
  rmSync(frames, { recursive: true, force: true });
  mkdirSync(frames, { recursive: true });
  const { proc, ws } = await launch(profile);
  try {
    const c = await cdp(ws);
    const { targetId } = await c.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await c.send('Target.attachToTarget', { targetId, flatten: true });
    const S = (m, p) => c.send(m, p, sessionId);
    await S('Page.enable');
    await S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: a.dpr, mobile: w < h });
    const url = pathToFileURL(join(ROOT, 'index.html')).href + '?rec&' + a.query;
    await S('Page.navigate', { url });
    for (let k = 0; k < 100; k++) {
      const r = await S('Runtime.evaluate', { expression: 'typeof window.__renderAt' });
      if (r.result.value === 'function') break;
      await new Promise(r => setTimeout(r, 100));
    }
    const shoot = async (t, file) => {
      const r = await S('Runtime.evaluate', { expression: `window.__renderAt(${t})`, returnByValue: true });
      if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
      const { data } = await S('Page.captureScreenshot', { format: 'png' });
      writeFileSync(file, Buffer.from(data, 'base64'));
      return r.result.value;
    };
    if (a.stills) {
      const ts = a.stills.split(',').map(Number);
      for (const t of ts) {
        const dimsStr = await shoot(t, join(ROOT, 'tests', 'out', `still_${t}.png`));
        console.log(`still t=${t} grid ${dimsStr}`);
      }
    } else {
      const n = Math.round((a.to - a.from) * a.fps);
      const t0 = Date.now();
      for (let i = 0; i < n; i++) await shoot(a.from + i / a.fps, join(frames, String(i).padStart(5, '0') + '.png'));
      console.log(`${n} frames in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      const ff = ['-v', 'error', '-y', '-framerate', String(a.fps), '-i', join(frames, '%05d.png')];
      if (a.audio) ff.push('-ss', String(a.from), '-t', String(a.to - a.from), '-i', join(ROOT, 'music.m4a'));
      ff.push('-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium');
      if (a.audio) ff.push('-c:a', 'aac', '-b:a', '160k', '-shortest');
      ff.push(join(ROOT, a.out));
      execFileSync('ffmpeg', ff, { stdio: 'inherit' });
      console.log('wrote ' + a.out);
    }
    c.close();
  } finally {
    proc.kill();
    setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch (e) {} }, 500);
  }
}

main().catch(e => { console.error(e); process.exit(1); });
