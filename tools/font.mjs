import { writeFileSync } from 'node:fs';

const WORDS = 'OH since the DAY I SAW U have been WAITING FOR YOU You Know will ADORE Till ETERNITY So WONT Please Be MY be my BE lil baby';
const text = [...new Set(WORDS.replace(/\s/g, ''))].sort().join('');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const FAMILIES = [['block', 'Gaegu', 700], ['script', 'Caveat', 600]];

const out = [];
for (const [key, family, wght] of FAMILIES) {
  const url = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@${wght}&text=${encodeURIComponent(text)}&display=block`;
  const css = await (await fetch(url, { headers: { 'User-Agent': UA } })).text();
  const m = css.match(/url\((https:[^)]+)\)\s*format\('woff2'\)/);
  if (!m) throw new Error(`no woff2 for ${family}:\n${css.slice(0, 300)}`);
  const buf = Buffer.from(await (await fetch(m[1], { headers: { 'User-Agent': UA } })).arrayBuffer());
  out.push(`  ${key}: { family: 'r${key}', weight: ${wght}, data: '${buf.toString('base64')}' },`);
  console.log(`${family} ${wght}: ${buf.length} bytes`);
}
writeFileSync(new URL('../src/fonts.js', import.meta.url), `export const FONTS = {\n${out.join('\n')}\n};\n`);
console.log('chars:', text);
