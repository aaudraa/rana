export function makeGrid(cols, rows) {
  const N = cols * rows;
  const g = { cols, rows, N, G: new Int16Array(N), RGB: new Float32Array(N * 3) };
  g.G.fill(-1);
  return g;
}

export function gridClear(g) {
  g.G.fill(-1);
}

export function gridPut(g, i, gi, r, gr, b) {
  g.G[i] = gi;
  const o = i * 3;
  g.RGB[o] = r; g.RGB[o + 1] = gr; g.RGB[o + 2] = b;
}

export function gridAdd(g, i, gi, r, gr, b) {
  if (g.G[i] >= 0) {
    const o = i * 3;
    if (g.RGB[o] + g.RGB[o + 1] + g.RGB[o + 2] >= r + gr + b) return;
  }
  gridPut(g, i, gi, r, gr, b);
}
