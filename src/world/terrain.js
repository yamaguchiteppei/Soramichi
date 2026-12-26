// Webメルカトル四分木による地形LOD。写真テクスチャ+標高+水面+夜景
import * as THREE from 'three';
import { AERIAL_PARS } from './sky.js';
import { clamp } from '../core/geo.js';
const SEAZ = 14;
const V = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vUv; varying vec3 vRel; varying vec3 vW; uniform vec4 uPT; uniform vec3 uTileO;
void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vRel=(vec4(mv.xyz,0.)*viewMatrix).xyz;vW=position+uTileO;gl_Position=projectionMatrix*mv;
#include <logdepthbuf_vertex>
}`;
const FR = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vUv; varying vec3 vRel; varying vec3 vW; uniform sampler2D uPhoto,uDem; uniform vec4 uPT,uDT; uniform vec3 uSunCol,uAmb; uniform float uNight,uTime,uCloudCov,uCloudBase,uOver,uWet,uZ; uniform sampler3D uN3; uniform vec2 uWind;
${AERIAL_PARS}
float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
vec2 wave(vec2 p,float t){vec2 q=mat2(.8,.6,-.6,.8)*p;return vec2(texture(uN3,vec3(p,t)).r+texture(uN3,vec3(q*.73+.2,t)).r,texture(uN3,vec3(p.yx+.37,t+.5)).r+texture(uN3,vec3(q.yx*.73+.6,t+.5)).r)*.62-.77;}
void main(){
#include <logdepthbuf_fragment>
 float dist=length(vRel);vec3 v=vRel/dist;vec3 ph=texture2D(uPhoto,vUv*uPT.xy+uPT.zw).rgb;vec4 dm=texture2D(uDem,vUv*uDT.xy+uDT.zw);
 vec3 n=vec3(dm.r*2.-1.,0.,dm.g*2.-1.);n.y=sqrt(max(1.-dot(n.xz,n.xz),.05));float sea=smoothstep(.35,.65,dm.b);
 // 近距離の微細ディテール
 float near=smoothstep(900.,60.,dist);if(near>0.&&sea<.99){float d1=vn(vW.xz*.9),d2=vn(vW.xz*4.3),d3=vn(vW.xz*.17);ph*=1.+near*((d1-.5)*.22+(d2-.5)*.2*smoothstep(160.,20.,dist)+(d3-.5)*.16);}
 // 雲の影
 vec2 cp=(vW.xz+uSun.xz/max(uSun.y,.18)*uCloudBase+uWind)/26000.;float cv=texture(uN3,vec3(cp,.3)).r*.62+texture(uN3,vec3(cp*4.3,.7)).r*.38;float cs=1.-.62*smoothstep(1.-uCloudCov*.62-.05,1.-uCloudCov*.62+.13,cv)*(1.-uOver);
 float up=max(uSun.y,.04);float nl=max(dot(n,uSun),0.);float day=smoothstep(-.02,.12,uSun.y);float sh=mix(1.,clamp(nl/up,0.,1.9),.55*day);float slope=mix(1.,n.y,.4);
 vec3 alb=ph*mix(1.,.72,uWet);vec3 lit=uSunCol*max(uSun.y,0.)*sh*cs*.92+uAmb*slope;vec3 col=alb*lit*.92;
 // 夜の街明かり
 if(uNight>.02&&sea<.5){float lum=dot(ph,vec3(.333)),sat=(max(ph.r,max(ph.g,ph.b))-min(ph.r,min(ph.g,ph.b)))/max(lum,.03);float urb=smoothstep(.13,.34,lum)*smoothstep(.55,.2,sat);float g=26.;vec2 c=floor(vW.xz/g),f=fract(vW.xz/g)-.5;float r=hs(c*.137);vec2 o=(vec2(hs(c*.37+3.),hs(c*.71+7.))-.5)*.6;float px=dist*.0011/g;float R=max(.045,px*.8);float a=smoothstep(R,R*.25,length(f-o))*min(1.,.005/(R*R));vec3 lc=mix(vec3(1.,.56,.2),vec3(.85,.93,1.),step(.62,hs(c*.91)));col+=lc*a*step(1.-urb*.62,r)*uNight*3.6;col+=vec3(1.,.62,.32)*urb*uNight*.02;}
 // 水面
 if(sea>.01){float t=uTime*.03;vec2 p=vW.xz;float fd=smoothstep(16000.,300.,dist);vec2 w=wave(p/190.+vec2(t,t*.6),t*.5)*.16*smoothstep(30000.,2000.,dist)+(wave(p/37.-vec2(t*2.,t),t)*.2*fd)+wave(p/9.+vec2(t*4.,-t*3.),t*2.)*.16*smoothstep(1400.,60.,dist);w+=wave(p/1700.+t*.1,.2)*.05;
  vec3 wn=normalize(vec3(w.x,1.,w.y));wn=normalize(mix(wn,vec3(0,1,0),clamp(1.-abs(v.y)*9.,0.,.72)));float nv=max(dot(-v,wn),0.);float F=.02+.98*pow(1.-nv,5.);F=min(F,.85);vec3 r=reflect(v,wn);r.y=abs(r.y)+.015;vec3 sky=skyLUT(r);
  float rough=mix(.012,.05,smoothstep(500.,20000.,dist));vec3 h=normalize(uSun-v);float nh=max(dot(wn,h),0.);float spec=exp(-(1.-nh*nh)/(nh*nh)/(rough))/(rough*4.);vec3 deep=mix(vec3(.010,.040,.062),clamp(ph*vec3(.34,.62,.72),0.,.13),.2);
  float patchy=vn(p/2600.)*.5+vn(p/700.)*.3;vec3 wc=deep*(uSunCol*max(uSun.y,0.)*cs*.95+uAmb*1.05)*(.85+patchy*.3);wc=mix(wc,sky,F*.92)+uSunCol*min(spec,9.)*F*.6*cs*step(0.,uSun.y);
  col=mix(col,wc,sea);}
 gl_FragColor=vec4(aerial(col,vRel),1.);
}`;

export class Terrain {
  constructor(geo, pool, sky, q) {
    this.geo = geo; this.pool = pool; this.sky = sky; this.q = q; this.group = new THREE.Group(); this.nodes = new Map(); this.dems = new Map(); this.photos = new Map(); this.frame = 0; this.maxZ = q.maxZ; this.root = 8; this.build = []; this.visible = 0; this.pending = 0;
    const g = this.seg = q.seg, idx = [], uv = [], n = g + 1; for (let j = 0; j <= g; j++) for (let i = 0; i <= g; i++) uv.push(i / g, j / g); for (let j = 0; j < g; j++) for (let i = 0; i < g; i++) { const a = j * n + i; idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); }
    let k = n * n; const ring = []; for (let i = 0; i < g; i++) ring.push(i); for (let j = 0; j < g; j++) ring.push(j * n + g); for (let i = g; i > 0; i--) ring.push(g * n + i); for (let j = g; j > 0; j--) ring.push(j * n); this.ring = ring; for (const r of ring) uv.push(uv[r * 2], uv[r * 2 + 1]); for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], c = k + i, d = k + (i + 1) % ring.length; idx.push(a, b, c, b, d, c); }
    this.idx = new THREE.BufferAttribute(new Uint16Array(idx), 1); this.uv = new THREE.BufferAttribute(new Float32Array(uv), 2); this.mat = new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: FR, side: THREE.DoubleSide });
    this.wet = { value: 0 }; const c = document.createElement('canvas'); c.width = c.height = 4; const x = c.getContext('2d'); x.fillStyle = '#1b3a4a'; x.fillRect(0, 0, 4, 4); this.blank = new THREE.CanvasTexture(c); this.blank.colorSpace = THREE.SRGBColorSpace; this.failed = 0;
  }
  dem(z, x, y, prio) {
    const k = `${z}/${x}/${y}`; let d = this.dems.get(k); if (!d) { d = { z, x, y, used: 0 }; this.dems.set(k, d); this.pool.enqueue('dem', { z, x, y }, prio).then(r => { if (this.dead) return; d.h = r.h; d.sea = r.sea; const t = d.tex = new THREE.DataTexture(r.tex, 256, 256); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; }).catch(e => { this.dems.delete(k); if (e.message !== 'cancel') this.failed++; }); } d.used = this.frame; return d;
  }
  photo(z, x, y, prio) {
    const k = `${z}/${x}/${y}`; let p = this.photos.get(k); if (!p) { p = { used: 0 }; this.photos.set(k, p); this.pool.enqueue('photo', { z, x, y }, prio).then(b => { if (this.dead) { b?.close?.(); return; } if (b) { const t = p.tex = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.q.aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; t.onUpdate = () => { b.close?.(); t.onUpdate = null; }; } else p.none = true; p.done = true; }).catch(e => { this.photos.delete(k); if (e.message !== 'cancel') this.failed++; }); } p.used = this.frame; return p;
  }
  node(z, x, y) { const k = `${z}/${x}/${y}`; let n = this.nodes.get(k); if (!n) { const s = this.geo.tileSize(z), o = this.geo.tileOrigin(z, x, y); n = { k, z, x, y, s, o, used: 0, hmin: 0, hmax: 400 }; const p = this.nodes.get(`${z - 1}/${x >> 1}/${y >> 1}`); if (p && p.mesh) { n.hmin = p.hmin; n.hmax = p.hmax; } this.nodes.set(k, n); } return n; }
  dist(n, c) { const dx = Math.max(n.o.x - c.x, 0, c.x - n.o.x - n.s), dz = Math.max(n.o.z - c.z, 0, c.z - n.o.z - n.s), dy = Math.max(c.y - n.hmax, n.hmin - c.y, 0); return Math.hypot(dx, dy, dz); }
  request(n, c) {
    if (n.mesh) return true; const prio = () => { if (this.frame - n.used > 40) return 1e9; return n.d / n.s * 10 + n.z * .6; }; const dz = Math.min(SEAZ, Math.max(n.z - 2, 6)), sh = n.z - dz; n.dem ||= this.dem(dz, n.x >> sh, n.y >> sh, prio); if (!this.dems.has(`${dz}/${n.x >> sh}/${n.y >> sh}`)) n.dem = null;
    let pz = n.z; n.ph = this.photo(pz, n.x, n.y, prio); if (n.dem?.h && n.ph.done && !n.queued) { n.queued = true; this.build.push(n); } return false;
  }
  make(n) {
    n.queued = false; if (n.mesh || !n.dem?.h) return; const g = this.seg, m = g + 1, D = n.dem, sh = n.z - D.z, f = 1 / (1 << sh), ox = (n.x & (1 << sh) - 1) * f, oy = (n.y & (1 << sh) - 1) * f, pos = new Float32Array((m * m + this.ring.length) * 3); let lo = 1e9, hi = -1e9, k = 0;
    for (let j = 0; j <= g; j++) for (let i = 0; i <= g; i++) { const h = samp(D.h, ox + i / g * f, oy + j / g * f); if (h < lo) lo = h; if (h > hi) hi = h; pos[k++] = i / g * n.s; pos[k++] = h; pos[k++] = j / g * n.s; } const sk = n.s * .02 + 4; for (const r of this.ring) { pos[k++] = pos[r * 3]; pos[k++] = pos[r * 3 + 1] - sk; pos[k++] = pos[r * 3 + 2]; }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(pos, 3)); G.setAttribute('uv', this.uv); G.setIndex(this.idx); G.boundingSphere = new THREE.Sphere(new THREE.Vector3(n.s / 2, (lo + hi) / 2, n.s / 2), Math.hypot(n.s * .71, (hi - lo) / 2 + sk)); n.hmin = lo; n.hmax = hi;
    // 写真が無いズームは親タイルを流用
    let pz = n.z, px = n.x, py = n.y, p = n.ph; while (p && !p.tex && pz > this.root) { pz--; px >>= 1; py >>= 1; p = this.photos.get(`${pz}/${px}/${py}`); } const ps = n.z - pz, pf = 1 / (1 << ps); const tex = p?.tex || this.blank; n.pref = p; n.pt = new THREE.Vector4(pf, pf, (n.x & (1 << ps) - 1) * pf, (n.y & (1 << ps) - 1) * pf);
    const M = this.mat.clone(); M.uniforms = { ...this.sky.u, uWet: this.wet, uZ: { value: n.z }, uPhoto: { value: tex }, uPT: { value: n.pt }, uDem: { value: D.tex }, uDT: { value: new THREE.Vector4(f, f, ox, oy) }, uTileO: { value: new THREE.Vector3(wrapo(n.o.x), 0, wrapo(n.o.z)) } }; n.mesh = new THREE.Mesh(G, M); n.mesh.position.set(n.o.x, 0, n.o.z); n.mesh.matrixAutoUpdate = false; n.mesh.updateMatrix(); n.mesh.visible = false; this.group.add(n.mesh);
  }
  update(cam, budget = 3) {
    this.frame++; const c = cam.position; if (this.build.length) { this.build.sort((a, b) => a.d - b.d); for (let i = 0; i < budget && this.build.length; i++) this.make(this.build.shift()); }
    for (const n of this.shown || []) n.mesh.visible = false; this.shown = []; const q = this.geo.worldToTile(c.x, c.z, this.root), R = this.q.far, s = this.geo.tileSize(this.root); this.want = 0; this.have = 0; const r = Math.ceil(R / s); const list = [];
    for (let y = Math.floor(q.y) - r; y <= Math.floor(q.y) + r; y++) for (let x = Math.floor(q.x) - r; x <= Math.floor(q.x) + r; x++) { const n = this.node(this.root, x, y); n.d = this.dist(n, c); if (n.d < R) list.push(n); } list.sort((a, b) => a.d - b.d); for (const n of list) this.walk(n, c);
    for (const n of this.shown) n.mesh.visible = true; this.pool.pump(); if (this.frame % 120 === 0) this.evict();
  }
  walk(n, c) {
    n.used = this.frame; n.d = this.dist(n, c); if (n.dem) n.dem.used = this.frame; if (n.pref) n.pref.used = this.frame; const ok = this.request(n, c); this.want++; if (ok) this.have++;
    const split = n.z < this.maxZ && n.d < n.s * this.q.lod && (n.z < 13 || !n.ph?.none);
    if (split) { const ch = [0, 1, 2, 3].map(i => { const m = this.node(n.z + 1, n.x * 2 + (i & 1), n.y * 2 + (i >> 1)); m.used = this.frame; m.d = this.dist(m, c); return m; }); if (ok) { let all = true; for (const m of ch) if (!this.request(m, c)) { all = false; this.want++; } if (all) { for (const m of ch) this.walk(m, c); return; } } }
    if (ok) this.shown.push(n);
  }
  evict() {
    if (this.nodes.size > 900) for (const [k, n] of this.nodes) if (n.z > this.root && this.frame - n.used > 400) { if (n.mesh) { this.group.remove(n.mesh); n.mesh.geometry.dispose(); n.mesh.material.dispose(); } this.nodes.delete(k); }
    const live = new Set(), ld = new Set(); for (const n of this.nodes.values()) { live.add(n.pref); live.add(n.ph); ld.add(n.dem); } for (const [k, p] of this.photos) if (this.frame - p.used > 500 && !live.has(p) && p.done) { p.tex?.dispose(); this.photos.delete(k); } for (const [k, d] of this.dems) if (!d.keep && this.frame - d.used > 1500 && !ld.has(d) && d.h) { d.tex.dispose(); this.dems.delete(k); }
  }
  height(x, z) { for (let dz = SEAZ; dz >= 6; dz--) { const q = this.geo.worldToTile(x, z, dz), d = this.dems.get(`${dz}/${Math.floor(q.x)}/${Math.floor(q.y)}`); if (d?.h) { const u = q.x % 1, v = q.y % 1, w = d.sea[Math.min(255, v * 256 | 0) * 256 + Math.min(255, u * 256 | 0)]; const h = samp(d.h, u, v); return { h, water: !!w && h < 2 }; } } return null; }
  ready(c, z) { let n = 0; for (const s of this.shown || []) if (s.z >= z && s.d < 300) n++; return n > 0; }
  dispose() { this.dead = true; for (const n of this.nodes.values()) if (n.mesh) { n.mesh.geometry.dispose(); n.mesh.material.dispose(); } for (const p of this.photos.values()) p.tex?.dispose(); for (const d of this.dems.values()) d.tex?.dispose(); this.pool.clear(); }
}
const wrapo = v => ((v % 26000 * 9) + 26000 * 9) % (26000 * 9); // シェーダー内ノイズ座標の精度確保
export function samp(h, u, v) { const N = 256; u = clamp(u * N - .5, 0, N - 1.001); v = clamp(v * N - .5, 0, N - 1.001); const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * N + i; return (h[k] * (1 - a) + h[k + 1] * a) * (1 - b) + (h[k + N] * (1 - a) + h[k + N + 1] * a) * b; }
