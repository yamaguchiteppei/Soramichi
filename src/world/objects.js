// 建物(地理院ベクトルタイル)と樹木のインスタンス描画
import * as THREE from 'three';
import { AERIAL_PARS } from './sky.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
const Z = 16;
export class Objects {
  constructor(geo, pool, sky, terrain, q) {
    this.geo = geo; this.pool = pool; this.sky = sky; this.t = terrain; this.q = q; this.group = new THREE.Group(); this.map = new Map(); this.f = 0;
    this.bm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aw;varying vec4 vA;varying vec3 vN,vRel;varying vec2 vU;void main(){vA=aw;vN=normal;vU=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vRel=(vec4(mv.xyz,0.)*viewMatrix).xyz;gl_Position=projectionMatrix*mv;
#include <logdepthbuf_vertex>
}`, fragmentShader: `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 vA;varying vec3 vN,vRel;varying vec2 vU;uniform sampler2D uPhoto;uniform vec4 uPT;uniform vec3 uSunCol,uAmb;uniform float uNight;${AERIAL_PARS}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){
#include <logdepthbuf_fragment>
 vec3 ph=texture2D(uPhoto,vU*uPT.xy+uPT.zw).rgb;float d=length(vRel);vec3 c=ph;vec3 em=vec3(0);float hgt=vA.y;
 if(vA.w<.5){float g=dot(ph,vec3(.333));vec3 wall=mix(vec3(.62,.60,.56),vec3(.80,.79,.76),fract(vA.z*7.3));wall=mix(wall,vec3(.52,.44,.38),step(.82,fract(vA.z*3.7)));c=mix(wall,vec3(g)*1.25+ph*.2,.3);
  vec2 q=vec2(vA.x/3.4,hgt/3.3);vec2 f=fract(q);vec2 id=floor(q);float aa=clamp(1.3-d/1500.,0.,1.);float w=step(.2,f.x)*step(f.x,.8)*step(.3,f.y)*step(f.y,.8)*step(0.,hgt);c=mix(c,vec3(.10,.13,.17),w*.75*aa+(1.-aa)*.22);float on=step(.62,h2(id+floor(vA.z*999.)));em=mix(vec3(1.,.72,.4),vec3(.9,.95,1.),step(.6,h2(id*1.7+vA.z*77.)))*w*on*uNight*1.1;c*=mix(.72,1.,smoothstep(0.,7.,hgt));}
 float nl=max(dot(vN,uSun),0.);vec3 col=c*(uSunCol*nl*.95+uAmb*(.55+.45*vN.y))+em;gl_FragColor=vec4(aerial(col,vRel),1.);}` });
    const g0 = new THREE.IcosahedronGeometry(1, 1); g0.deleteAttribute('uv'); g0.deleteAttribute('normal'); const g = mergeVertices(g0, 1e-3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = .8 + .35 * Math.abs(Math.sin(x * 5.1 + y * 3.7) * Math.cos(z * 4.3 + y)); p.setXYZ(i, x * r * .46, y * r * .62 + .5, z * r * .46); } g.computeVertexNormals(); this.tg = g;
    this.tm = new THREE.ShaderMaterial({ uniforms: sky.u, vertexShader: `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 a1,a2;varying vec3 vN,vRel,vC;varying float vH;void main(){float a=a2.w*6.28;mat2 R=mat2(cos(a),-sin(a),sin(a),cos(a));vec3 p=position*a1.w;p.xz=R*p.xz;vN=normal;vN.xz=R*vN.xz;vH=position.y;vC=a2.rgb*a2.rgb;vec4 mv=modelViewMatrix*vec4(p+a1.xyz-vec3(0,.8,0),1.);vRel=(vec4(mv.xyz,0.)*viewMatrix).xyz;gl_Position=projectionMatrix*mv;
#include <logdepthbuf_vertex>
}`, fragmentShader: `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vN,vRel,vC;varying float vH;uniform vec3 uSunCol,uAmb;${AERIAL_PARS}
void main(){
#include <logdepthbuf_fragment>
 vec3 n=normalize(vN);float nl=max(dot(n,uSun)*.7+.3,0.);vec3 c=(vC*vec3(.75,.95,.7)+vec3(.010,.022,.006))*(uSunCol*nl*max(uSun.y+.15,0.)+uAmb*(.6+.4*n.y))*mix(.42,1.1,clamp(vH,0.,1.));gl_FragColor=vec4(aerial(c,vRel),1.);}` });
  }
  update(cam, agl) {
    this.f++; if (this.f % 15) return; const c = cam.position, s = this.geo.tileSize(Z), q = this.geo.worldToTile(c.x, c.z, Z), R = agl > 2600 ? 0 : this.q.bldR, r = Math.ceil(R / s); if (R && this.pool.w.length) for (let y = Math.floor(q.y) - r; y <= Math.floor(q.y) + r; y++) for (let x = Math.floor(q.x) - r; x <= Math.floor(q.x) + r; x++) {
      const d = Math.hypot(x + .5 - q.x, y + .5 - q.y) * s; if (d > R) continue; const k = `${x}/${y}`; let e = this.map.get(k); if (!e) { e = { d, x, y, used: this.f }; this.map.set(k, e); const T = this.q.trees; this.pool.enqueue('objects', { z: Z, x, y, trees: T }, () => this.f - e.used > 60 ? 1e9 : 6 + e.d / 300).then(o => this.make(e, o)).catch(er => { this.map.delete(k); }); } e.d = d; e.used = this.f; if (e.trees) e.trees.visible = d < this.q.treeR; if (e.g && !e.ph) this.bind(e); }
    if (this.f % 300 === 0) for (const [k, e] of this.map) if (this.f - e.used > 600) { if (e.g) { this.group.remove(e.g); e.g.geometry.dispose(); e.g.material.dispose(); } if (e.trees) { this.group.remove(e.trees); e.trees.geometry.dispose(); } this.map.delete(k); }
  }
  bind(e) { let z = Z, x = e.x, y = e.y, p; while (z > 10) { p = this.t.photos.get(`${z}/${x}/${y}`); if (p?.tex) break; p = null; z--; x >>= 1; y >>= 1; } if (!p) return; const s = Z - z, f = 1 / (1 << s); e.g.material.uniforms.uPhoto.value = p.tex; p.used = 1e9; e.g.material.uniforms.uPT.value.set(f, f, (e.x & (1 << s) - 1) * f, (e.y & (1 << s) - 1) * f); e.g.visible = true; if (z >= Z - 1) e.ph = p; }
  make(e, o) {
    if (this.dead) return;
    const O = this.geo.tileOrigin(Z, e.x, e.y), s = this.geo.tileSize(Z), bs = new THREE.Sphere(new THREE.Vector3(s / 2, 200, s / 2), s * .9 + 300);
    if (o.b) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(o.b.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(o.b.n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(o.b.u, 2)); g.setAttribute('aw', new THREE.BufferAttribute(o.b.w, 4)); g.setIndex(new THREE.BufferAttribute(o.b.i, 1)); g.computeBoundingSphere(); const m = this.bm.clone(); m.uniforms = { ...this.sky.u, uPhoto: { value: this.t.blank }, uPT: { value: new THREE.Vector4(1, 1, 0, 0) } }; e.g = new THREE.Mesh(g, m); e.g.position.set(O.x, 0, O.z); e.g.visible = false; this.group.add(e.g); this.bind(e); }
    if (o.trees && o.trees.length) { const g = new THREE.InstancedBufferGeometry(); g.index = this.tg.index; g.attributes.position = this.tg.attributes.position; g.attributes.normal = this.tg.attributes.normal; const ib = new THREE.InstancedInterleavedBuffer(o.trees, 8); g.setAttribute('a1', new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute('a2', new THREE.InterleavedBufferAttribute(ib, 4, 4)); g.instanceCount = o.trees.length / 8; g.boundingSphere = bs; e.trees = new THREE.Mesh(g, this.tm); e.trees.position.set(O.x, 0, O.z); e.trees.visible = e.d < this.q.treeR; bs.center.y = o.trees[1]; this.group.add(e.trees); }
  }
  dispose() { this.dead = true; for (const e of this.map.values()) { e.g?.geometry.dispose(); e.g?.material.dispose(); e.trees?.geometry.dispose(); } }
}
