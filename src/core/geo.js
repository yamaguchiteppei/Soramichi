// 座標系: x=東, y=上, z=南 (three.js準拠)。Webメルカトルを原点緯度で等縮尺化した平面。
export const R = 6378137, D2R = Math.PI / 180, R2D = 180 / Math.PI;
export const FT = 0.3048, KT = 0.514444, NM = 1852, G = 9.80665;
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrap360 = d => ((d % 360) + 360) % 360;
export const wrap180 = d => { d = wrap360(d); return d > 180 ? d - 360 : d; };
export const wrapPi = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
export const latToV = lat => 0.5 - Math.asinh(Math.tan(lat * D2R)) / (2 * Math.PI);
export const lonToU = lon => (lon + 180) / 360;

export class Geo {
  constructor(lat0, lon0) {
    this.lat0 = lat0; this.lon0 = lon0;
    this.W = 2 * Math.PI * R * Math.cos(lat0 * D2R);
    this.u0 = lonToU(lon0); this.v0 = latToV(lat0);
  }
  toWorld(lat, lon) { return { x: (lonToU(lon) - this.u0) * this.W, z: (latToV(lat) - this.v0) * this.W }; }
  toLatLon(x, z) {
    const u = x / this.W + this.u0, v = z / this.W + this.v0;
    return { lon: u * 360 - 180, lat: Math.atan(Math.sinh((0.5 - v) * 2 * Math.PI)) * R2D };
  }
  tileSize(z) { return this.W / 2 ** z; }
  tileOrigin(z, tx, ty) { const n = 2 ** z; return { x: (tx / n - this.u0) * this.W, z: (ty / n - this.v0) * this.W }; }
  worldToTile(x, zz, z) { const n = 2 ** z; return { x: (x / this.W + this.u0) * n, y: (zz / this.W + this.v0) * n }; }
}
export const hdgTo = (ax, az, bx, bz) => wrap360(Math.atan2(bx - ax, -(bz - az)) * R2D);
export const distKm = (a, b) => {
  const la = a.lat * D2R, lb = b.lat * D2R, dl = (a.lon - b.lon) * D2R;
  return 6371 * Math.acos(clamp(Math.sin(la) * Math.sin(lb) + Math.cos(la) * Math.cos(lb) * Math.cos(dl), -1, 1));
};

// 指定した進入端(0=le,1=he)から見た滑走路の幾何
export function makeRunway(ap, geo, end) {
  const r = ap.rwy, A = end ? r.he : r.le, B = end ? r.le : r.he;
  const a = geo.toWorld(A[1], A[2]), b = geo.toWorld(B[1], B[2]);
  const len = Math.hypot(b.x - a.x, b.z - a.z), dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
  const disp = (A[4] || 0) * FT, dispEnd = (B[4] || 0) * FT, ya = A[3] * FT, yb = B[3] * FT;
  const rw = {
    ap, end, id: A[0], opp: B[0], start: { x: a.x, y: ya, z: a.z }, stop: { x: b.x, y: yb, z: b.z }, len, disp, dispEnd, width: r.w * FT,
    dir: { x: dx, z: dz }, right: { x: -dz, z: dx }, hdg: wrap360(Math.atan2(dx, -dz) * R2D),
    side: (r.side === 'R' ? 1 : -1) * (end ? -1 : 1),
    thr: { x: a.x + dx * disp, y: lerp(ya, yb, disp / len), z: a.z + dz * disp }, ldLen: len - disp,
  };
  rw.at = (along, right = 0) => ({ x: a.x + dx * along - dz * right, z: a.z + dz * along + dx * right });
  rw.elevAt = along => lerp(rw.start.y, rw.stop.y, clamp(along / len, 0, 1));
  // 着陸座標系: s=接地側から手前への距離, l=進入方向に対し右が正, along=滑走路端からの距離
  rw.local = (x, z) => {
    const px = x - a.x, pz = z - a.z, along = px * dx + pz * dz, l = -px * dz + pz * dx;
    return { along, l, s: disp - along };
  };
  rw.ils = (x, y, z) => {
    const q = rw.local(x, z), d = q.s + 300;
    return { ...q, h: y - rw.thr.y, loc: Math.atan2(q.l, Math.max(q.s + rw.ldLen + 300, 50)) * R2D, gs: Math.atan2(y - rw.thr.y, Math.max(d, 20)) * R2D - 3, dme: Math.hypot(d, y - rw.thr.y) / NM };
  };
  return rw;
}
export function rng(seed) { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
