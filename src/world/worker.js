// 地形ワーカー: 標高タイルの復号、空中写真の取得、建物ベクトルタイルの3D化、樹木配置、代替地形の生成
import { Geo, makeRunway, clamp, lerp, smooth } from '../core/geo.js';
import { fbm, ridged, hash2, vnoise, cloudNoise } from './noise.js';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader as Pbf } from 'pbf';
import earcut from 'earcut';

const GSI = 'https://cyberjapandata.gsi.go.jp/xyz'; let geo, mode, rws = [], base; const N = 256, SEA = -9999;
const get = async (url, tries = 2) => { for (let i = 0; ; i++) { try { const r = await fetch(url, { mode: 'cors' }); if (r.status === 404) return null; if (!r.ok) throw new Error(r.status); return await r.blob(); } catch (e) { if (i >= tries) throw e; await new Promise(k => setTimeout(k, 400 * (i + 1))); } } };
const pixels = async (blob) => { const b = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }); const c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0); return g.getImageData(0, 0, b.width, b.height).data; };

// ---- 滑走路周辺の平坦化 ----
function flatten(x, z, h) {
  let best = 0, bh = h;
  for (const r of rws) {
    const px = x - r.start.x, pz = z - r.start.z, along = px * r.dir.x + pz * r.dir.z, l = Math.abs(-px * r.dir.z + pz * r.dir.x), dx = Math.max(-along - 90, along - r.len - 90, 0); if (dx > 520 || l > 650) continue;
    const d = Math.hypot(dx, Math.max(l - 95, 0)), k = 1 - smooth(0, mode === 'gsi' ? 170 : 420, d); if (k > best) { best = k; bh = lerp(r.start.y, r.stop.y, clamp(along / r.len, 0, 1)); }
  } return best > 0 ? lerp(h === SEA ? 0 : h, bh, best) : h;
}
// ---- 代替(架空)地形 ----
function procH(x, z, o = 7) {
  let near = 1e9, el = 0, dirx = 1, dirz = 0; for (const r of rws) { const cx = (r.start.x + r.stop.x) / 2, cz = (r.start.z + r.stop.z) / 2, d = Math.hypot(x - cx, z - cz); if (d < near) { near = d; el = (r.start.y + r.stop.y) / 2; } }
  const c = fbm(x / 52000 + 3.1, z / 52000 + 7.7, 5) * 1.5 + .12 + fbm(x / 6000, z / 6000, 3) * .1, a = Math.exp(-((near / 7000) ** 2)); const coast = c * (1 - a * .85) + a * .16;
  if (coast < 0) return SEA; const lowland = coast * 160, m = smooth(.1, .62, coast) * (1 - Math.exp(-((near / 17000) ** 2))); const h = 2 + lowland + m * 2100 * ridged(x / 14000 + 11, z / 14000 + 5, o) * (1 + .3 * fbm(x / 30000, z / 30000, 2)); return lerp(h, el, a);
}
async function dem(z, tx, ty) {
  const h = new Float32Array(N * N), s = geo.tileSize(z), o = geo.tileOrigin(z, tx, ty), px = s / N;
  if (mode === 'gsi') { const b = await get(`${GSI}/dem_png/${z}/${tx}/${ty}.png`); if (!b) h.fill(SEA); else { const d = await pixels(b); for (let i = 0; i < N * N; i++) { const r = d[i * 4], g = d[i * 4 + 1], q = d[i * 4 + 2]; const v = r * 65536 + g * 256 + q; h[i] = (r === 128 && g === 0 && q === 0) || d[i * 4 + 3] < 128 ? SEA : (v < 8388608 ? v : v - 16777216) * .01; } } }
  else { const oct = clamp(z - 6, 3, 8); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = procH(o.x + (i + .5) * px, o.z + (j + .5) * px, oct); }
  const tex = new Uint8Array(N * N * 4), sea = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i; const v = flatten(o.x + (i + .5) * px, o.z + (j + .5) * px, h[k]); if (v === SEA) { sea[k] = 1; h[k] = 0; } else h[k] = Math.max(v, .3); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, a = h[j * N + Math.max(i - 1, 0)], b = h[j * N + Math.min(i + 1, N - 1)], c = h[Math.max(j - 1, 0) * N + i], d = h[Math.min(j + 1, N - 1) * N + i]; let nx = -(b - a) / (2 * px), nz = -(d - c) / (2 * px); const l = Math.hypot(nx, 1, nz); tex[k * 4] = (nx / l * .5 + .5) * 255; tex[k * 4 + 1] = (nz / l * .5 + .5) * 255; tex[k * 4 + 2] = sea[k] * 255; tex[k * 4 + 3] = 255; }
  return { h, tex, sea };
}
const demC = new Map(); const demAt = async (z, x, y) => { const k = `${z}/${x}/${y}`; if (!demC.has(k)) { demC.set(k, dem(z, x, y)); if (demC.size > 12) demC.delete(demC.keys().next().value); } return demC.get(k); };
const bil = (h, u, v) => { u = clamp(u * N - .5, 0, N - 1.001); v = clamp(v * N - .5, 0, N - 1.001); const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i; return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + N] * (1 - a) + h[k + N + 1] * a) * b; };

// ---- 代替地形の「空中写真」 ----
const CELL = 46;
function urban(x, z) { let near = 1e9; for (const r of rws) near = Math.min(near, Math.hypot(x - (r.start.x + r.stop.x) / 2, z - (r.start.z + r.stop.z) / 2)); return clamp(fbm(x / 5200 + 40, z / 5200, 3) * 1.7 + .32 * Math.exp(-near / 16000) - .06, 0, 1); }
function house(cx, cz) { const r = hash2(cx * 3 + 1, cz * 7 + 5), x = (cx + .5) * CELL, z = (cz + .5) * CELL, u = urban(x, z); if (r > u * 1.5) return null; for (const q of rws) { const L = loc(q, x, z); if (L.along > -500 && L.along < q.len + 500 && L.l * q.side > -230 && L.l * q.side < 760) return null; } const w = 11 + hash2(cx, cz) * 22, d = 11 + hash2(cz, cx) * 20, hi = u > .5 && r < .1; return { x, z, w, d, h: hi ? 24 + hash2(cx + 9, cz) * 70 * u : 5 + hash2(cx, cz + 4) * 9 * (.6 + u), tone: hash2(cx + 5, cz + 5) }; }
const loc = (r, x, z) => { const px = x - r.start.x, pz = z - r.start.z; return { along: px * r.dir.x + pz * r.dir.z, l: -px * r.dir.z + pz * r.dir.x }; };
async function procPhoto(z, tx, ty) {
  const s = geo.tileSize(z), o = geo.tileOrigin(z, tx, ty), px = s / N, im = new ImageData(N, N), D = im.data, G = 33, H = new Float32Array(G * G); for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const v = procH(o.x + i / 32 * s, o.z + j / 32 * s, clamp(z - 6, 3, 7)); H[j * G + i] = v === SEA ? -6 : v; }
  const near = rws.filter(r => Math.hypot(o.x + s / 2 - (r.start.x + r.stop.x) / 2, o.z + s / 2 - (r.start.z + r.stop.z) / 2) < s * .75 + 3500), fine = px < 14; let U = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = o.x + (i + .5) * px, zz = o.z + (j + .5) * px, u = i / 8, v = j / 8, a = u | 0, b = v | 0, fu = u - a, fv = v - b, k = b * G + a, h00 = H[k], h10 = H[k + 1], h01 = H[k + G], h11 = H[k + G + 1], h = lerp(lerp(h00, h10, fu), lerp(h01, h11, fu), fv), sl = Math.hypot(h10 - h00, h01 - h00) / (s / 32);
    let r, g, bl; const n = vnoise(x / 23, zz / 23) * .5 + vnoise(x / 7, zz / 7) * (px < 5 ? .5 : 0), n2 = vnoise(x / 900, zz / 900);
    if (h < 0) { r = 14; g = 42; bl = 62; } else {
      const fr = smooth(.1, .24, sl + n2 * .07); // 森林
      if (i % 8 === 0) U = urban(x, zz); const gx = Math.floor((x + n2 * 60) / 92), gz = Math.floor(zz / 58), t = hash2(gx, gz);
      let R = lerp(96, 128, t), Gc = lerp(112, 124, hash2(gz, gx)), B = lerp(60, 84, t); // 農地
      const ex = Math.abs((x + n2 * 60) / 92 - gx - .5) * 92, ez = Math.abs(zz / 58 - gz - .5) * 58; if (px < 6 && (ex > 43.5 || ez > 26.8)) { R = 130; Gc = 126; B = 110; }
      if (U > .08) { const c = Math.floor(x / CELL), d = Math.floor(zz / CELL), m = smooth(.08, .32, U); let q = 132 + hash2(c, d) * 34, w = q, e = q - 8; if (fine) { const lx = x - (c + .5) * CELL, lz = zz - (d + .5) * CELL; if (Math.abs(lx) > 18.5 || Math.abs(lz) > 18.5) q = w = e = 96; else { const ho = house(c, d); if (ho && Math.abs(lx) < ho.w / 2 && Math.abs(lz) < ho.d / 2) { const T = ho.tone; q = T < .3 ? 118 : T < .6 ? 172 : 200; w = T < .3 ? 74 : T < .6 ? 160 : 198; e = T < .3 ? 62 : T < .6 ? 150 : 194; } else { q = 104; w = 116; e = 82; } } } else { q = 118 + n * 30; w = 120 + n * 26; e = 108 + n * 26; } R = lerp(R, q, m); Gc = lerp(Gc, w, m); B = lerp(B, e, m); }
      r = lerp(R, 38 + n2 * 10, fr); g = lerp(Gc, 62 + n2 * 12, fr); bl = lerp(B, 33, fr); const al = smooth(1500, 2100, h); r = lerp(r, 120, al * .8); g = lerp(g, 112, al * .8); bl = lerp(bl, 100, al * .8);
      const bch = smooth(6, 2.4, h); r = lerp(r, 196, bch * .8); g = lerp(g, 184, bch * .8); bl = lerp(bl, 150, bch * .8); const q = 1 + n * (fr > .5 ? .42 : .14); r *= q; g *= q; bl *= q;
      for (const w of near) { const L = loc(w, x, zz), l = L.l * w.side; if (L.along < -330 || L.along > w.len + 330 || l < -190 || l > 620) continue; const gr = 1 + n * .12; r = 104 * gr; g = 116 * gr; bl = 70 * gr; const T = Math.abs(l - 185) < 14 && L.along > 0 && L.along < w.len, cn = l > 0 && l < 190 && Math.min(...[25, w.len * .25, w.len * .5, w.len * .75, w.len - 25].map(c => Math.abs(L.along - c))) < 13, ap = l > 235 && l < 560 && L.along > w.len * .3 && L.along < w.len * .72, li = l > 184 && l < 240 && L.along > w.len * .33 && L.along < w.len * .69; if (T || cn || li) { r = 88 + n * 8; g = 88 + n * 8; bl = 86 + n * 8; if (px < 1.3 && (T && Math.abs(l - 185) < .6 || cn && Math.min(...[25, w.len * .25, w.len * .5, w.len * .75, w.len - 25].map(c => Math.abs(L.along - c))) < .6)) { r = 200; g = 170; bl = 40; } } if (ap) { const jx = Math.abs(L.along % 7.5) < .4 || Math.abs(l % 7.5) < .4; r = g = bl = (jx && px < 2 ? 140 : 158) + n * 10; bl -= 6; } if (Math.abs(l) < 30) { r = g = 78; bl = 76; } }
    }
    const k4 = (j * N + i) * 4; D[k4] = r; D[k4 + 1] = g; D[k4 + 2] = bl; D[k4 + 3] = 255;
  } return createImageBitmap(im);
}
const photo = async (z, x, y) => { if (mode !== 'gsi') return procPhoto(z, x, y); const b = await get(`${GSI}/seamlessphoto/${z}/${x}/${y}.jpg`); return b && createImageBitmap(b, { premultiplyAlpha: 'none' }); };

// ---- 建物と樹木 ----
class Mesh { constructor() { this.p = []; this.n = []; this.u = []; this.w = []; this.i = []; }
  add(ring, holes, y0, h, seed, S) { // ring: [[x,z]...] タイル相対m
    let a = 0; for (let i = 0; i < ring.length; i++) { const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % ring.length]; a += x0 * z1 - x1 * z0; } if (Math.abs(a) < 12) return; if (a < 0) ring = ring.slice().reverse();
    let cx = 0, cz = 0; ring.forEach(q => { cx += q[0]; cz += q[1]; }); cx /= ring.length; cz /= ring.length; let run = 0;
    for (let i = 0; i < ring.length; i++) { const A = ring[i], B = ring[(i + 1) % ring.length], dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz); if (l < .3) continue; const nx = dz / l, nz = -dx / l, k = this.p.length / 3; for (const [q, y, r] of [[A, y0 - 3, run], [B, y0 - 3, run + l], [B, y0 + h, run + l], [A, y0 + h, run]]) { this.p.push(q[0], y, q[1]); this.n.push(nx, 0, nz); this.u.push(lerp(q[0], cx, .35) / S, lerp(q[1], cz, .35) / S); this.w.push(r, y - y0, seed, 0); } this.i.push(k, k + 2, k + 1, k, k + 3, k + 2); run += l; }
    const fl = [], hs = []; for (const q of ring) fl.push(q[0], q[1]); for (const H of holes) { hs.push(fl.length / 2); for (const q of H) fl.push(q[0], q[1]); } const t = earcut(fl, hs), k = this.p.length / 3; for (let i = 0; i < fl.length; i += 2) { this.p.push(fl[i], y0 + h, fl[i + 1]); this.n.push(0, 1, 0); this.u.push(fl[i] / S, fl[i + 1] / S); this.w.push(0, h, seed, 1); }
    for (let i = 0; i < t.length; i += 3) { const A = t[i], B = t[i + 1], C = t[i + 2], cr = (fl[B * 2] - fl[A * 2]) * (fl[C * 2 + 1] - fl[A * 2 + 1]) - (fl[C * 2] - fl[A * 2]) * (fl[B * 2 + 1] - fl[A * 2 + 1]); if (cr > 0) this.i.push(k + A, k + C, k + B); else this.i.push(k + A, k + B, k + C); }
  }
  out() { return this.i.length ? { p: new Float32Array(this.p), n: new Float32Array(this.n), u: new Float32Array(this.u), w: new Float32Array(this.w), i: new Uint32Array(this.i) } : null; } }
const nearRw = (x, z, m) => rws.some(r => { const L = loc(r, x, z); return L.along > -400 && L.along < r.len + 400 && Math.abs(L.l) < m; });
async function objects(z, tx, ty, wantTrees) {
  const s = geo.tileSize(z), o = geo.tileOrigin(z, tx, ty), sh = z - 14, dz = 1 << sh, D = await demAt(14, tx >> sh, ty >> sh), ox = (tx & dz - 1) / dz, oy = (ty & dz - 1) / dz; const hAt = (x, zz) => bil(D.h, ox + x / s / dz, oy + zz / s / dz); const M = new Mesh();
  if (mode === 'gsi') {
    try { const b = await get(`${GSI}/experimental_bvmap/${z}/${tx}/${ty}.pbf`, 0); if (b) { const vt = new VectorTile(new Pbf(new Uint8Array(await b.arrayBuffer()))), L = vt.layers.building; if (L) for (let i = 0; i < L.length && M.p.length < 6e5; i++) { const f = L.feature(i); if (f.type !== 3) continue; const c = +f.properties.ftCode || 3101, k = s / f.extent, rs = f.loadGeometry().map(r => { const q = r.map(p => [p.x * k, p.y * k]); const a = q[0], e = q[q.length - 1]; if (Math.hypot(a[0] - e[0], a[1] - e[1]) < .05) q.pop(); return q; }).filter(r => r.length > 2); const area = r => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
      let j = 0; while (j < rs.length) { const outer = rs[j++], sg = Math.sign(area(outer)), holes = []; while (j < rs.length && Math.sign(area(rs[j])) !== sg) holes.push(rs[j++]); const A = Math.abs(area(outer)); if (A < 25) continue; let cx = 0, cz = 0; outer.forEach(q => { cx += q[0]; cz += q[1]; }); cx /= outer.length; cz /= outer.length; if (nearRw(o.x + cx, o.z + cz, 100)) continue; const r = hash2(Math.round(cx * 3), Math.round(cz * 3) + tx); const h = c === 3103 ? 45 + r * 65 : c === 3102 ? 10 + r * 12 + Math.min(A / 220, 12) : A > 1500 ? 9 + r * 6 : A > 400 ? 7 + r * 5 : 5 + r * 3.5; M.add(outer, holes, hAt(cx, cz), h, r, s); } } } } catch (e) { }
  } else {
    const c0 = Math.floor(o.x / CELL), c1 = Math.floor((o.x + s) / CELL), d0 = Math.floor(o.z / CELL), d1 = Math.floor((o.z + s) / CELL); for (let d = d0; d <= d1; d++) for (let c = c0; c <= c1; c++) { const q = house(c, d); if (!q || q.x < o.x || q.z < o.z || q.x >= o.x + s || q.z >= o.z + s) continue; const x = q.x - o.x, zz = q.z - o.z, h = hAt(x, zz); if (h < 1.2) continue; const e = Math.abs(hAt(x + 15, zz) - h) + Math.abs(hAt(x, zz + 15) - h); if (e > 5) continue; M.add([[x - q.w / 2, zz - q.d / 2], [x + q.w / 2, zz - q.d / 2], [x + q.w / 2, zz + q.d / 2], [x - q.w / 2, zz + q.d / 2]], [], h, q.h, q.tone, s); }
    for (const r of rws) { const box = (al, l, w, d, h) => { const cx = r.start.x + r.dir.x * al - r.dir.z * l * r.side, cz = r.start.z + r.dir.z * al + r.dir.x * l * r.side; if (cx < o.x || cz < o.z || cx >= o.x + s || cz >= o.z + s) return; const P = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([a, b]) => [cx - o.x + r.dir.x * a / 2 - r.dir.z * b / 2, cz - o.z + r.dir.z * a / 2 + r.dir.x * b / 2]); M.add(P, [], hAt(cx - o.x, cz - o.z), h, .9, s); }; const L = r.len; box(L * .5, 585, 420, 46, 19); box(L * .44, 540, 26, 60, 9); box(L * .5, 540, 26, 60, 9); box(L * .56, 540, 26, 60, 9); box(L * .5, 640, 90, 60, 27); box(L * .78, 560, 110, 80, 24); box(L * .83, 560, 90, 80, 22); box(L * .36, 590, 15, 15, 52); box(L * .36, 590, 21, 21, 7); }
  }
  let trees = null;
  if (wantTrees) try { const bm = await photo(z, tx, ty); if (bm) { const c = new OffscreenCanvas(256, 256), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(bm, 0, 0); const P = g.getImageData(0, 0, 256, 256).data, t = [], st = wantTrees > 1 ? 8 : 11; for (let zz = st / 2; zz < s; zz += st) for (let x = st / 2; x < s; x += st) { const r1 = hash2(x * 7 + tx, zz * 13 + ty), r2 = hash2(zz * 5 + tx, x * 11 + ty), X = x + (r1 - .5) * st, Z = zz + (r2 - .5) * st, i = clamp(X / s * 256 | 0, 0, 255), j = clamp(Z / s * 256 | 0, 0, 255), k = (j * 256 + i) * 4, R = P[k], Gr = P[k + 1], B = P[k + 2], lum = R * .3 + Gr * .6 + B * .1; if (!(Gr >= R * 1.015 && Gr > B * 1.04 && lum < 98 && lum > 18)) continue; const u = ox + X / s / dz, v = oy + Z / s / dz; if (D.sea[clamp(v * N | 0, 0, N - 1) * N + clamp(u * N | 0, 0, N - 1)] || nearRw(o.x + X, o.z + Z, 560)) continue; t.push(X, hAt(X, Z), Z, 5 + r1 * 6, R / 255, Gr / 255, B / 255, r2); } trees = new Float32Array(t); } } catch (e) { }
  return { b: M.out(), trees };
}
// 滑走路端の標高を実データから推定
async function probe(list) { const out = []; for (const r of list) { const s = []; for (let i = 0; i <= 12; i++) { const t = i / 12, x = lerp(r.start.x, r.stop.x, t), z = lerp(r.start.z, r.stop.z, t), q = geo.worldToTile(x, z, 14), d = await demAt(14, q.x | 0, q.y | 0); const k = clamp((q.y % 1) * N | 0, 0, 255) * N + clamp((q.x % 1) * N | 0, 0, 255); if (!d.sea[k]) s.push([t, d.h[k]]); } if (s.length < 5) { out.push([r.start.y, r.stop.y]); continue; } let a = 0, b = 0, c = 0, e = 0; for (const [t, h] of s) { a += t; b += h; c += t * t; e += t * h; } const n = s.length, m = (n * e - a * b) / (n * c - a * a || 1), q = (b - m * a) / n; out.push([q, q + m]); } return out; }

const api = {
  async init(m) { geo = new Geo(m.lat0, m.lon0); mode = m.mode; rws = m.rws; demC.clear(); return true; }, async probe(m) { rws = []; demC.clear(); return probe(m.list); },
  async dem(m) { const r = await dem(m.z, m.x, m.y); return [r, [r.h.buffer, r.tex.buffer, r.sea.buffer]]; }, async photo(m) { const b = await photo(m.z, m.x, m.y); return [b, b ? [b] : []]; },
  async objects(m) { const r = await objects(m.z, m.x, m.y, m.trees), t = []; if (r.b) t.push(r.b.p.buffer, r.b.n.buffer, r.b.u.buffer, r.b.w.buffer, r.b.i.buffer); if (r.trees) t.push(r.trees.buffer); return [r, t]; },
  async noise(m) { const n = cloudNoise(m.n); return [n, [n.buffer]]; },
};
self.onmessage = async e => { const { id, fn, m } = e.data; try { const r = await api[fn](m); if (Array.isArray(r) && Array.isArray(r[1]) && fn !== 'probe') self.postMessage({ id, r: r[0] }, r[1]); else self.postMessage({ id, r }); } catch (x) { self.postMessage({ id, err: String(x?.message || x) }); } };
