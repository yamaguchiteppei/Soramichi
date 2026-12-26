// 地理座標系1つぶんの風景一式
import * as THREE from 'three';
import { Terrain } from './terrain.js'; import { Objects } from './objects.js'; import { Airport3D } from './airport3d.js';
import { AIRPORTS } from '../data/airports.js'; import { makeRunway, clamp } from '../core/geo.js';
export class World {
  constructor(geo, pool, sky, q, scene) { Object.assign(this, { geo, pool, sky, q, scene }); this.group = new THREE.Group(); scene.add(this.group); }
  async init(mode, keep, wx, range = 220000) {
    this.mode = mode; const G = { lat0: this.geo.lat0, lon0: this.geo.lon0 }, plain = r => ({ start: r.start, stop: r.stop, dir: r.dir, len: r.len, side: r.side }); this.rws = new Map(); for (const a of AIRPORTS) { const c = this.geo.toWorld(a.lat, a.lon); if (Math.hypot(c.x, c.z) < range) this.rws.set(a.id, keep.find(r => r.ap.id === a.id) || makeRunway(a, this.geo, a.pref)); } for (const r of keep) this.rws.set(r.ap.id, r);
    const list = [...this.rws.values()]; await this.pool.all('init', { ...G, mode, rws: [] });
    if (mode === 'gsi') { const w = this.pool.w[0]; const t = keep.length ? [...new Set(keep)] : []; if (t.length) { const e = await this.pool.call('probe', { list: t.map(plain) }, w); e.forEach(([a, b], i) => { const r = t[i]; if (!isFinite(a) || Math.abs(a - r.start.y) > 25) return; r.start.y = a; r.stop.y = b; r.thr.y = r.elevAt(r.disp); }); } }
    await this.pool.all('init', { ...G, mode, rws: list.map(plain) }); this.terrain = new Terrain(this.geo, this.pool, this.sky, this.q); this.terrain.wet.value = wx.wet ? 1 : 0; this.objects = new Objects(this.geo, this.pool, this.sky, this.terrain, this.q); this.group.add(this.terrain.group, this.objects.group); this.airports = new Map(); this.wx = wx; this._l = 0;
  }
  coarse(x0, z0, x1, z1) { const a = this.geo.worldToTile(x0, z0, 9), b = this.geo.worldToTile(x1, z1, 9), p = []; for (let y = Math.floor(a.y); y <= b.y; y++) for (let x = Math.floor(a.x); x <= b.x; x++) { const d = this.terrain.dem(9, x, y, () => -5); d.keep = true; p.push(d); } this.co = p; }
  coarseReady() { return (this.co || []).every(d => d.h || !this.terrain.dems.has(`9/${d.x}/${d.y}`)); }
  coarseH(x, z) { const q = this.geo.worldToTile(x, z, 9), d = this.terrain.dems.get(`9/${Math.floor(q.x)}/${Math.floor(q.y)}`); if (!d?.h) return 0; d.used = this.terrain.frame + 1e6; return d.h[(q.y % 1 * 256 | 0) * 256 + (q.x % 1 * 256 | 0)]; }
  mva(x, z) { let m = 0; for (const [a, b] of [[0, 0], [2600, 0], [-2600, 0], [0, 2600], [0, -2600], [1900, 1900], [-1900, 1900], [1900, -1900], [-1900, -1900]]) m = Math.max(m, this.coarseH(x + a, z + b)); return m; }
  update(cam, H, fov, wx, budget) {
    this.terrain.update(cam, budget); const g = this.terrain.height(cam.position.x, cam.position.z); this.objects.update(cam, (cam.position.y - (g?.h || 0)) * 3.28);
    if (this._l++ % 30 === 0) for (const [id, r] of this.rws) { const d = Math.hypot(cam.position.x - r.start.x, cam.position.z - r.start.z); if (d < 42000 && !this.airports.has(id)) { const h = this.terrain.height(r.start.x, r.start.z); if (!h) continue; if (this.mode === 'gsi' && !r._ok) { r._ok = true; } const w = wx?.surface?.(r.ap) || { dir: r.hdg, kt: 8 }; const a = new Airport3D(r, this.sky, (x, z) => this.terrain.height(x, z)?.h ?? 0, w); a.pm.uniforms.uWet.value = this.wx.wet ? 1 : 0; this.airports.set(id, a); this.group.add(a.group); } }
    for (const a of this.airports.values()) a.update(cam, H, fov);
  }
  dispose() { this.scene.remove(this.group); this.terrain?.dispose(); this.objects?.dispose(); this.group.traverse(o => { if (o.geometry) o.geometry.dispose(); }); }
}
