// 2D/3Dノイズ (地形・雲のプロシージャル生成用)
export const hash2 = (x, y) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967296; };
export const hash3 = (x, y, z) => hash2(x + Math.imul(z, 7919), y + Math.imul(z, 104729));
const f = t => t * t * t * (t * (t * 6 - 15) + 10);
export function vnoise(x, y) { const i = Math.floor(x), j = Math.floor(y), u = f(x - i), v = f(y - j); const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1); return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1; }
export function fbm(x, y, o) { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * vnoise(x, y); const t = x * 1.6 + y * 1.2; y = -x * 1.2 + y * 1.6; x = t; a *= .5; } return s; }
export function ridged(x, y, o) { let s = 0, a = .5, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(vnoise(x, y)); n *= n; s += a * n * w; w = Math.min(1, n * 1.4); const t = x * 1.6 + y * 1.2; y = -x * 1.2 + y * 1.6; x = t; a *= .5; } return s; }
// 雲用: タイル可能な Perlin-Worley 3Dテクスチャ (RG)
export function cloudNoise(N) {
  const out = new Uint8Array(N * N * N * 2), g = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]];
  const perlin = (x, y, z, P) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k, U = f(u), V = f(v), W = f(w); let r = 0; for (let c = 0; c < 8; c++) { const a = c & 1, b = c >> 1 & 1, d = c >> 2; const G = g[Math.floor(hash3((i + a) % P, (j + b) % P, (k + d) % P) * 12)]; r += (a ? U : 1 - U) * (b ? V : 1 - V) * (d ? W : 1 - W) * (G[0] * (u - a) + G[1] * (v - b) + G[2] * (w - d)); } return r; };
  const mk = P => { const p = new Float32Array(P * P * P * 3); for (let z = 0, n = 0; z < P; z++) for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) { p[n++] = hash3(x, y, z + 50 * P); p[n++] = hash3(x + 57, y, z + 50 * P); p[n++] = hash3(x, y + 91, z + 50 * P); } return p; };
  const W = { 4: mk(4), 8: mk(8), 16: mk(16) };
  const worley = (x, y, z, P) => { const p = W[P], i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let m = 9; for (let c = -1; c < 2; c++) for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const q = (((k + c + P) % P * P + (j + b + P) % P) * P + (i + a + P) % P) * 3, dx = i + a + p[q] - x, dy = j + b + p[q + 1] - y, dz = k + c + p[q + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < m) m = d; } return 1 - Math.min(1, Math.sqrt(m)); };
  let n = 0; for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const X = x / N, Y = y / N, Z = z / N, pe = (perlin(X * 4, Y * 4, Z * 4, 4) * .6 + perlin(X * 8, Y * 8, Z * 8, 8) * .3 + perlin(X * 16, Y * 16, Z * 16, 16) * .15) * .9 + .5;
    const w1 = worley(X * 4, Y * 4, Z * 4, 4), w2 = worley(X * 8, Y * 8, Z * 8, 8), w3 = worley(X * 16, Y * 16, Z * 16, 16), wf = w1 * .625 + w2 * .25 + w3 * .125, b = Math.min(1, Math.max(0, pe));
    out[n++] = 255 * Math.min(1, Math.max(0, wf + b * (1 - wf) * .75)); out[n++] = 255 * (w2 * .6 + w3 * .4);
  } return out;
}
