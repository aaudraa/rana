import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ORDER = ['util', 'glyphs', 'grid', 'v3', 'raster', 'cells', 'butterfly', 'timeline', 'glass', 'shards', 'sparkle', 'flock', 'tulip', 'field', 'fonts', 'lyrics', 'scene', 'render', 'clock', 'main'];

export function bundle(root = ROOT) {
  const seen = new Map();
  const parts = [];
  for (const name of ORDER) {
    const p = join(root, 'src', name + '.js');
    if (!existsSync(p)) continue;
    const out = [];
    for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
      if (/^\s*import\s[^;]*from\s+['"][^'"]+['"];?\s*$/.test(line)) continue;
      if (/^\s*\/\//.test(line)) continue;
      const m = line.match(/^(?:export\s+)?(?:async\s+)?(?:const|let|var|function\*?|class)\s+([A-Za-z_$][\w$]*)/);
      if (m) {
        if (seen.has(m[1])) throw new Error(`duplicate top-level name "${m[1]}" in ${name}.js and ${seen.get(m[1])}.js`);
        seen.set(m[1], name);
      }
      out.push(line.replace(/^export\s+/, ''));
    }
    parts.push(out.join('\n'));
  }
  const code = "(() => {\n'use strict';\n" + parts.join('\n') + '\n})();';
  new Function(code);
  return code;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const tpl = readFileSync(join(ROOT, 'src', 'index.template.html'), 'utf8');
  const code = bundle();
  const html = tpl.replace('/*@SRC@*/', () => code);
  writeFileSync(join(ROOT, 'index.html'), html);
  console.log(`index.html ${(html.length / 1024).toFixed(1)} KB`);
}
