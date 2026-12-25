// 滑走路の舗装・標識、灯火(進入灯/PAPI/滑走路灯)、吹流し
import * as THREE from 'three';
import { AERIAL_PARS } from './sky.js';
import { clamp, FT, R2D } from '../core/geo.js';
const pavV = `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec2 vU;varying vec3 vRel;attribute float kind;varying float vK;void main(){vU=uv;vK=kind;vec4 mv=modelViewMatrix*vec4(position,1.);vRel=(vec4(mv.xyz,0.)*viewMatrix).xyz;gl_Position=projectionMatrix*mv;
#include <logdepthbuf_vertex>
}`;
const pavF = `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vU;varying vec3 vRel;varying float vK;uniform vec3 uSunCol,uAmb;uniform float uWet,uLen,uW,uNight;uniform sampler2D uNum;${AERIAL_PARS}
float hs(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
void main(){
#include <logdepthbuf_fragment>
 float d=length(vRel);vec3 c;float a=1.;float n=vn(vU*.35)*.5+vn(vU*vec2(2.1,.3))*.5;
 if(vK<.5){c=vec3(.082,.083,.086)*(.82+n*.42);float e=min(vU.y,uLen-vU.y);float r=exp(-pow((e-430.)/330.,2.))*exp(-pow((abs(vU.x)-3.6)/2.6,2.))*(.6+.4*vn(vec2(vU.x*3.,vU.y*.02)));c*=1.-r*.62;float jt=min(abs(fract(vU.x/7.5)-.5),1.)*7.5;c*=1.-.14*smoothstep(.12,.0,jt)*smoothstep(400.,60.,d);float edge=smoothstep(uW*.5,uW*.5-.7,abs(vU.x));c=mix(vec3(.13,.13,.12),c,edge);float ln=vn(vec2(vU.x*8.,vU.y*8.));c*=.92+.16*ln*smoothstep(150.,10.,d);}
 else if(vK<1.5){c=vec3(.74,.74,.71)*(.72+.3*n);a=.94;}
 else if(vK<2.5){a=texture2D(uNum,vU).r;c=vec3(.74,.74,.71);if(a<.1)discard;}
 else {c=vec3(.62,.46,.05)*(.8+.3*n);}
 float ndl=max(uSun.y,0.);vec3 v=vRel/d;vec3 col=c*mix(1.,.6,uWet)*(uSunCol*ndl*.95+uAmb);float F=pow(1.-max(-v.y,0.),5.);vec3 r=reflect(v,vec3(0,1,0));r.y+=.02;col+=skyLUT(r)*F*mix(.10,.55,uWet)*(.7+.3*n);col+=uNight*c*.05;
 gl_FragColor=vec4(aerial(col,vRel),a);}`;
const ltV = `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 lc;attribute vec4 ld;attribute float ls;varying vec3 vC;uniform float uPx,uI,uTime;uniform vec3 uHaze;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);float d=length(mv.xyz);vec3 to=(vec4(-mv.xyz/d,0.)*viewMatrix).xyz;float f=1.;if(ld.w>0.){f=smoothstep(ld.w,ld.w+.25,dot(to,ld.xyz));}
 float fl=1.;if(ls>1.5){float ph=fract(uTime*2.-ls*.045);fl=ph<.045?6.:0.;}
 float sz=lc.w*uPx/d;float mn=1.9;float k=min(sz/mn,1.);gl_PointSize=clamp(sz,mn,26.)*(f*fl>0.?1.:0.);vC=lc.rgb*f*fl*uI*mix(k*k,1.,.22)*exp(-uHaze.g*d*.7);gl_Position=projectionMatrix*mv;
#include <logdepthbuf_vertex>
}`;
const ltF = `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vC;void main(){
#include <logdepthbuf_fragment>
 vec2 p=gl_PointCoord-.5;float r=length(p)*2.;float a=smoothstep(1.,.0,r);gl_FragColor=vec4(vC*(a*a+smoothstep(.45,.2,r)*1.5),1.);}`;

export class Airport3D {
  constructor(rw, sky, hAt, wind) {
    this.rw = rw; this.sky = sky; const G = this.group = new THREE.Group(); this.o = new THREE.Vector3(rw.start.x, 0, rw.start.z); G.position.copy(this.o); const W = rw.width, L = rw.len, E = a => rw.elevAt(a);
    const P = [], U = [], K = [], I = []; const pt = (al, l, y = 0) => { const p = rw.at(al, l); return [p.x - this.o.x, E(al) + y, p.z - this.o.z]; };
    const quad = (a0, a1, l0, l1, k, y, uv) => { const seg = Math.max(1, Math.ceil((a1 - a0) / 120)); for (let i = 0; i < seg; i++) { const s0 = a0 + (a1 - a0) * i / seg, s1 = a0 + (a1 - a0) * (i + 1) / seg, b = P.length / 3; P.push(...pt(s0, l0, y), ...pt(s0, l1, y), ...pt(s1, l1, y), ...pt(s1, l0, y)); if (uv) U.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); else U.push(l0, s0, l1, s0, l1, s1, l0, s1); K.push(k, k, k, k); I.push(b, b + 1, b + 2, b, b + 2, b + 3); } };
    quad(-60, L + 60, -W / 2 - 3, W / 2 + 3, 0, 0); const Y = .035, D0 = rw.disp, D1 = L - rw.dispEnd;
    for (const s of [-1, 1]) quad(D0, D1, s * (W / 2 - 1.4) - .45, s * (W / 2 - 1.4) + .45, 1, Y); for (let a = D0 + 90; a < D1 - 90; a += 50) quad(a, Math.min(a + 30, D1 - 60), -.45, .45, 1, Y);
    for (const e of [0, 1]) { const m = d => e ? D1 - d : D0 + d, q = (d0, d1, l0, l1) => quad(Math.min(m(d0), m(d1)), Math.max(m(d0), m(d1)), l0, l1, 1, Y), n = W > 50 ? 8 : 6; for (const s of [-1, 1]) { for (let i = 0; i < n; i++) q(6, 36, s * (1.6 + i * 3.4) - .9, s * (1.6 + i * 3.4) + .9); q(400, 455, s * 9 - 3.5, s * 9 + 3.5); for (const [d, c] of [[150, 3], [300, 2], [600, 2], [750, 1], [900, 1]]) for (let i = 0; i < c; i++) q(d, d + 22.5, s * (9 + i * 3.2) - .95 + s * .9, s * (9 + i * 3.2) + .95 + s * .9); }
      const id = e ? rw.opp : rw.id, num = id.replace(/\D/g, ''), lt = id.replace(/\d/g, ''); if (e) { quad(m(66), m(48), 5, -5, 2, Y, [0, 0, .5, 1]); if (lt) quad(m(88), m(71), 4, -4, 2, Y, [.5, 0, 1, 1]); } else { quad(m(48), m(66), -5, 5, 2, Y, [0, e / 1, .5, 1]); if (lt) quad(m(71), m(88), -4, 4, 2, Y, [.5, 0, 1, 1]); } this['id' + e] = [num, lt]; }
    // 停止線
    for (const e of [0, 1]) { const a = e ? L - 25 : 25; for (const o of [0, 1.2]) quad(a - 14, a + 14, rw.side * (W / 2 + 52 + o) - .3, rw.side * (W / 2 + 52 + o) + .3, 3, .06); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('kind', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I);
    // 数字は両端で異なるため上下2段のテクスチャに
    const c = document.createElement('canvas'); c.width = 512; c.height = 1024; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 512, 1024); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; for (const e of [0, 1]) { const [n, l] = this['id' + e]; for (const [t, X] of [[n, 128], [l, 384]]) { x.save(); x.translate(X, e * 512 + 256); x.scale(t.length > 1 ? .82 : 1, 2); x.font = 'bold 250px "B612 Mono",Arial,sans-serif'; x.fillText(t, 0, 8); x.restore(); } }
    const T = new THREE.CanvasTexture(c); T.anisotropy = 8; const kA = g.attributes.kind.array, uA = g.attributes.uv.array; { let seen = 0; for (let i = 0; i < kA.length; i += 4) if (kA[i] === 2) { const e = seen < (this.id0[1] ? 2 : 1) ? 0 : 1; seen++; for (let j = 0; j < 4; j++) uA[(i + j) * 2 + 1] = uA[(i + j) * 2 + 1] * .5 + (e ? 0 : .5); } }
    this.pm = new THREE.ShaderMaterial({ vertexShader: pavV, fragmentShader: pavF, transparent: true, side: THREE.DoubleSide, uniforms: { ...sky.u, uWet: { value: 0 }, uLen: { value: L }, uW: { value: W }, uNum: { value: T } } }); this.pav = new THREE.Mesh(g, this.pm); this.pav.renderOrder = 1; this.pav.frustumCulled = false; G.add(this.pav);
    // 灯火
    const LP = [], LC = [], LD = [], LS = [], f = rw.dir; const lt = (al, l, col, sz, dir, cone = 0, y = .4, fl = 0) => { const p = rw.at(al, l), gy = al < -60 || al > L + 60 || Math.abs(l) > 60 ? Math.max(hAt(p.x, p.z), E(al) - 4) : E(al); LP.push(p.x - this.o.x, gy + y, p.z - this.o.z); LC.push(...col, sz); LD.push(dir ? dir.x : 0, dir ? .06 : 0, dir ? dir.z : 0, dir ? cone : 0); LS.push(fl); }, back = { x: -f.x, z: -f.z }, fw = f;
    const WH = [1, .93, .78], GR = [.1, 1, .45], RD = [1, .08, .05], BL = [.12, .3, 1], AM = [1, .62, .15];
    for (let a = 0; a <= L; a += 60) for (const s of [-1, 1]) { lt(a, s * (W / 2 + 1.6), a > L - 600 ? AM : WH, .9, back, .1); lt(a, s * (W / 2 + 1.6), a < 600 ? AM : WH, .9, fw, .1); } for (let a = D0; a <= D1; a += 30) { const r = D1 - a, q = a - D0; lt(a, .4, r < 300 ? RD : r < 900 && a / 30 % 2 < 1 ? RD : WH, .5, back, .3, .1); lt(a, .4, q < 300 ? RD : q < 900 && a / 30 % 2 < 1 ? RD : WH, .5, fw, .3, .1); }
    for (let i = -8; i <= 8; i++) { const l = i / 8 * W / 2; lt(D0 - 2, l, GR, 1, back, .2, .3); lt(D1 + 2, l, GR, 1, fw, .2, .3); lt(L + 3, l, RD, .8, back, .2, .3); lt(-3, l, RD, .8, fw, .2, .3); }
    for (const e of [0, 1]) { const thr = e ? D1 : D0, sg = e ? 1 : -1, dir = e ? fw : back; for (let d = 30; d <= 900; d += 30) { for (const l of [-1.6, 0, 1.6]) lt(thr + sg * d, l, WH, 1.4, dir, .35, 1.2 + d * .004); if (d >= 300) lt(thr + sg * d, 0, [1, 1, 1], 2.8, dir, .4, 1.6 + d * .004, 2 + (900 - d) / 30); if (d === 300) for (let l = -15; l <= 15; l += 1.7) lt(thr + sg * d, l, WH, 1.4, dir, .35, 2.4); if (d <= 270) for (const s of [-1, 1]) for (const l of [9, 10.5, 12]) lt(thr + sg * d, s * l, RD, 1, dir, .35, 1.2); } }
    for (let a = 0; a <= L; a += 45) { lt(a, rw.side * 170, BL, .55, null); lt(a, rw.side * 200, BL, .55, null); } for (const e of [0, 1]) for (let l = W / 2 + 12; l < 165; l += 15) for (const o of [-13, 13]) lt((e ? L - 25 : 25) + o, rw.side * l, BL, .5, null);
    this.papi = LP.length / 3; for (const [e, thr, dir] of [[0, D0, back], [1, D1, fw]]) for (let i = 0; i < 4; i++) lt(e ? thr - 320 : thr + 320, (e ? 1 : -1) * (W / 2 + 15 + (3 - i) * 9), WH, 3.2, dir, .3, .9);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(LP, 3)); lg.setAttribute('lc', this.lc = new THREE.Float32BufferAttribute(LC, 4)); lg.setAttribute('ld', new THREE.Float32BufferAttribute(LD, 4)); lg.setAttribute('ls', new THREE.Float32BufferAttribute(LS, 1));
    this.lm = new THREE.ShaderMaterial({ vertexShader: ltV, fragmentShader: ltF, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, uniforms: { uPx: { value: 1000 }, uI: { value: 1 }, uTime: sky.u.uTime, uHaze: sky.u.uHaze } }); this.lights = new THREE.Points(lg, this.lm); this.lights.frustumCulled = false; this.lights.renderOrder = 5; G.add(this.lights);
    // 吹流し・ローカライザー・照明柱
    const std = (c, r = .8, m = 0) => sky.patch(new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m })), ws = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(.08, .12, 7, 8), std(0xdddddd)); pole.position.y = 3.5; ws.add(pole); this.sock = new THREE.Group(); for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.CylinderGeometry(.42 - i * .05, .46 - i * .05, .8, 12, 1, true), std(i % 2 ? 0xffffff : 0xff5a1e)); s.material.side = THREE.DoubleSide; s.rotation.x = Math.PI / 2; s.position.z = -.5 - i * .8; this.sock.add(s); } this.sock.position.y = 6.8; ws.add(this.sock); const wp = rw.at(D0 + 300, -rw.side * (W / 2 + 70)); ws.position.set(wp.x - this.o.x, E(300), wp.z - this.o.z); this.sock.rotation.y = -(wind.dir - rw.ap.mv + 180) / R2D; this.sock.rotation.x = -clamp(.9 - wind.kt / 16, 0, .9); G.add(ws);
    const loc = new THREE.Group(), or = std(0xe04a20); for (let i = -10; i <= 10; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(.12, 2.2, 1.6), or); b.position.set(i * 2, 1.4, 0); loc.add(b); } for (const al of [-300, L + 300]) { const m = loc.clone(), p = rw.at(al, 0); m.position.set(p.x - this.o.x, Math.max(hAt(p.x, p.z), E(al) - 3), p.z - this.o.z); m.rotation.y = -rw.hdg / R2D; G.add(m); }
  }
  update(cam, H, fov) {
    const d = Math.hypot(cam.position.x - this.o.x, cam.position.z - this.o.z), rw = this.rw, u = this.sky.u, L = rw.local(cam.position.x, cam.position.z), dist = Math.hypot(Math.max(-L.along, L.along - rw.len, 0), L.l, cam.position.y - rw.start.y); this.group.visible = d < 45000; if (!this.group.visible) return; this.pav.position.y = .03 + dist * .0006; this.pav.scale.y = 1; this.lights.position.y = dist * .0006;
    this.lm.uniforms.uPx.value = H / (2 * Math.tan(fov / 2 / R2D)); const day = 1 - u.uNight.value; this.lm.uniforms.uI.value = 2.6 * (1 - day * .45) + u.uOver.value * .8;
    const a = this.lc.array; for (const e of [0, 1]) { const al = e ? rw.len - rw.dispEnd - 320 : rw.disp + 320, p = rw.at(al, 0), ang = Math.atan2(cam.position.y - rw.elevAt(al) - 1, Math.hypot(cam.position.x - p.x, cam.position.z - p.z)) * R2D; for (let i = 0; i < 4; i++) { const red = ang < [3.5, 3.17, 2.83, 2.5][e ? i : i], k = (this.papi + e * 4 + (3 - i)) * 4; a[k] = red ? 1.6 : 1.5; a[k + 1] = red ? .06 : 1.45; a[k + 2] = red ? .05 : 1.3; } } this.lc.needsUpdate = true;
  }
}
