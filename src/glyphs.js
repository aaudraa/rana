export const RAMP = " .'`:-~=+<>()[]{}icuneaosxzQ0O#%&8B$@";
const EXTRA = "|/\\_=·*✦°˙•";
export const GLYPHS = Array.from(new Set(Array.from(RAMP + EXTRA)));
const GI = new Map(GLYPHS.map((ch, i) => [ch, i]));
export const gid = ch => (GI.has(ch) ? GI.get(ch) : -1);
export const RL = RAMP.length;
export const rampId = d => gid(RAMP[d <= 0 ? 0 : d >= 1 ? RL - 1 : Math.round(d * (RL - 1))]);

const ORIENT = ['-', '\\', '|', '/'];
export function orientGlyph(angle) {
  let a = angle % Math.PI;
  if (a < 0) a += Math.PI;
  return ORIENT[Math.round(a / (Math.PI / 4)) % 4];
}
export const orientId = angle => gid(orientGlyph(angle));
