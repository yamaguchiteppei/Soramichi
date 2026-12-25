// 大気散乱: Rayleigh/Mie の単散乱をレイマーチしてLUT化し、空・遠景のかすみ・環境光で共有する
import * as THREE from 'three';
import { clamp, D2R, lerp, smooth } from '../core/geo.js';

export const SCATTER = /* glsl */`
const float RE=6371e3, RA=6471e3, HR=8000., HM=1200.; const vec3 BR=vec3(5.8e-6,13.5e-6,33.1e-6); const float BM=8e-6; const vec3 BO=vec3(.65e-6,1.881e-6,.085e-6);
float ozn(float h){return max(0.,1.-abs(h-25e3)/15e3);}
float raySph(vec3 o,vec3 d,float r){float b=dot(o,d),c=dot(o,o)-r*r,h=b*b-c;return h<0.?-1.:-b+sqrt(h);}
float phR(float c){return .0596831*(1.+c*c);} float phM(float c,float g){float g2=g*g;return .1193662*((1.-g2)*(1.+c*c))/((2.+g2)*pow(max(1.+g2-2.*g*c,1e-4),1.5));}
vec3 optd(vec3 p,vec3 s){float T=raySph(p,s,RA);float q=0.;vec3 o=vec3(0);for(int j=0;j<8;j++){float x=(float(j)+1.)/8.;float n=T*x*x;float t=n-q;float h=length(p+s*(q+t*.5))-RE;q=n;o+=vec3(exp(-h/HR),exp(-h/HM),ozn(h))*t;}return o;}
vec3 scatter(vec3 d,vec3 s,float alt,float mie,float inten){
  vec3 o=vec3(0,RE+max(alt,2.),0);float t=raySph(o,d,RA);float b=dot(o,d),c=dot(o,o)-RE*RE,h=b*b-c;if(h>0.&&b<0.)t=min(t,-b-sqrt(h));
  vec3 od=vec3(0);vec3 R=vec3(0),M=vec3(0);float pt=0.;for(int i=0;i<24;i++){float x=(float(i)+1.)/24.;float nt=t*x*x;float dt=nt-pt;vec3 p=o+d*(pt+dt*.5);pt=nt;float hh=length(p)-RE;vec3 dn=vec3(exp(-hh/HR),exp(-hh/HM),ozn(hh))*dt;od+=dn;
    float pb=dot(p,s);float shade=pb<0.?smoothstep(-.0,24e3,sqrt(max(dot(p,p)-pb*pb,0.))-RE+18e3):1.;vec3 l=optd(p,s);vec3 tr=exp(-(BR*(od.x+l.x)+BM*mie*1.1*(od.y+l.y)+BO*(od.z+l.z)));R+=dn.x*tr*shade;M+=dn.y*tr*shade;}
  float mu=dot(d,s);vec3 L=inten*(R*BR*(phR(mu)+.035)+M*BM*mie*(phM(mu,.76)+.02));return L;}
`;
export const AERIAL_PARS = /* glsl */`
uniform sampler2D uLUT; uniform vec3 uHaze; uniform float uHazeH; uniform vec3 uSun; uniform vec3 uCam;
vec2 lutUV(vec3 d){float e=asin(clamp(d.y,-1.,1.))/1.5708;return vec2(atan(d.z,d.x)/6.2831853+.5,.5+.5*sign(e)*sqrt(abs(e)));}
vec3 skyLUT(vec3 d){return texture2D(uLUT,lutUV(normalize(d))).rgb;}
vec3 aerial(vec3 col,vec3 rel){float d=length(rel);vec3 v=rel/max(d,.001);float h0=uCam.y,h1=max(uCam.y+rel.y,0.),dh=h1-h0;float k=abs(dh)<1.?exp(-h0/uHazeH):(exp(-h0/uHazeH)-exp(-h1/uHazeH))*uHazeH/dh;
 vec3 T=exp(-uHaze*d*k);vec3 h=normalize(vec3(v.x,max(v.y,.012),v.z));return col*T+skyLUT(h)*(1.-T);}
`;
const FSQ = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
// 大気透過率(CPU側・太陽光色用)
export function sunTransmittance(sy, mie = 1) { const RE = 6371e3, RA = 6471e3, y0 = RE + 50; let t = -y0 * sy + Math.sqrt(Math.max(0, y0 * y0 * sy * sy - y0 * y0 + RA * RA)), a = 0, b = 0, o = 0; for (let i = 0; i < 24; i++) { const q = t * (i + .5) / 24, h = Math.sqrt(y0 * y0 + q * q + 2 * y0 * q * sy) - RE; a += Math.exp(-h / 8000) * t / 24; b += Math.exp(-h / 1200) * t / 24; o += Math.max(0, 1 - Math.abs(h - 25e3) / 15e3) * t / 24; } const O = [.65e-6, 1.881e-6, .085e-6]; return [5.8e-6, 13.5e-6, 33.1e-6].map((c, i) => Math.exp(-(c * a + 8e-6 * mie * b + O[i] * o))); }

export class Sky {
  constructor(renderer) {
    this.r = renderer; this.rt = new THREE.WebGLRenderTarget(256, 256, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping }); this.rt.texture.minFilter = this.rt.texture.magFilter = THREE.LinearFilter; this.rt.texture.generateMipmaps = false;
    this.u = { uLUT: { value: this.rt.texture }, uHaze: { value: new THREE.Vector3() }, uHazeH: { value: 1900 }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uCam: { value: new THREE.Vector3() }, uSunCol: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, uAmbG: { value: new THREE.Color() }, uNight: { value: 0 }, uTime: { value: 0 }, uCloudCov: { value: 0 }, uN3: { value: null }, uWind: { value: new THREE.Vector2() }, uCloudBase: { value: 1500 }, uOver: { value: 0 } };
    this.lm = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { s: this.u.uSun, alt: { value: 100 }, mie: { value: 1 }, over: this.u.uOver, night: this.u.uNight, ov: { value: new THREE.Color() } }, vertexShader: FSQ, fragmentShader: `varying vec2 vUv;uniform vec3 s,ov;uniform float alt,mie,over,night;${SCATTER}
      void main(){float v=vUv.y*2.-1.;float e=sign(v)*v*v*1.5708;float a=(vUv.x-.5)*6.2831853;vec3 d=vec3(cos(a)*cos(e),sin(e),sin(a)*cos(e));vec3 c=scatter(d,s,alt,mie,17.)*vec3(1.03,.94,1.04);float lm=max(c.r,max(c.g,c.b));c*=1./(1.+lm*.22);
      c+=vec3(.0011,.0019,.0042)*(1.-.55*abs(d.y))*night;c=mix(c,ov*(.75+.35*d.y),over);gl_FragColor=vec4(min(c,vec3(30.)),1.);}` });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sc = new THREE.Scene(); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.lm); this.quad.frustumCulled = false; this.sc.add(this.quad);
    this.domeMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: { ...this.u, uDisc: { value: 1 } }, vertexShader: `varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=vec4(p.xy,p.w*.99999,p.w);}`,
      fragmentShader: `varying vec3 vD;uniform vec3 uSunCol;uniform float uNight,uTime,uOver,uDisc;${AERIAL_PARS}
      float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      void main(){vec3 d=normalize(vD);vec3 c=skyLUT(d);float m=dot(d,uSun);float clear=1.-uOver;
      if(uDisc>.5&&d.y>-.02){c+=uSunCol*clear*(smoothstep(.99996,.99999,m)*60.+pow(max(m,0.),2500.)*1.6+pow(max(m,0.),180.)*.12);
       if(uNight>.01){vec3 q=d*210.;vec3 id=floor(q);vec3 f=fract(q)-.5;float r=h3(id);float st=step(.9925,r)*smoothstep(.22,.0,length(f-(vec3(h3(id+3.),h3(id+5.),h3(id+9.))-.5)*.5));float tw=.75+.25*sin(uTime*3.+r*900.);c+=vec3(.9,.95,1.)*st*tw*uNight*clear*smoothstep(0.,.25,d.y)*(.25+4.*fract(r*777.)*fract(r*777.));
        vec3 md=normalize(vec3(-.45,.55,.55));float mm=dot(d,md);c+=vec3(.95,.93,.85)*clear*uNight*(smoothstep(.99994,.99997,mm)*1.6+pow(max(mm,0.),900.)*.05);}}
      gl_FragColor=vec4(c,1.);}` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), this.domeMat); this.dome.frustumCulled = false; this.dome.renderOrder = -100;
    this.pm = new THREE.PMREMGenerator(renderer); this.envS = new THREE.Scene(); this.envDome = new THREE.Mesh(this.dome.geometry, new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: this.u, vertexShader: `varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec3 vD;uniform vec3 uAmbG;${AERIAL_PARS}void main(){vec3 d=normalize(vD);vec3 c=skyLUT(vec3(d.x,max(d.y,.01),d.z));c=mix(c,uAmbG,smoothstep(.02,-.06,d.y));gl_FragColor=vec4(c,1.);}` })); this.envS.add(this.envDome); this._alt = -1;
  }
  setTime(hour, wx) {
    // 春分の日・北緯35度の太陽位置
    const H = (hour - 12) * 15 * D2R, lat = 35 * D2R, dec = 4 * D2R, sy = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(H), sx = -Math.cos(dec) * Math.sin(H), sn = Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(H);
    this.sun = new THREE.Vector3(sx, sy, -sn).normalize(); const u = this.u; u.uSun.value.copy(this.sun); this.wx = wx; const over = smooth(.62, .95, wx.cover); u.uOver.value = over * .93; const mie = lerp(1.2, 3.2, clamp((60 - wx.vis) / 50, 0, 1)); this.lm.uniforms.mie.value = mie;
    const T = sunTransmittance(Math.max(sy, -.02), mie), day = smooth(-.09, .06, sy), n = 1 - smooth(-.17, .0, sy); u.uNight.value = n; const si = 2.75 * smooth(-.03, .05, sy) * (1 - over * .86); u.uSunCol.value.setRGB(T[0] * si, T[1] * si, T[2] * si); if (n > .5) u.uSunCol.value.setRGB(.012, .016, .026);
    const amb = lerp(.012, .66, smooth(-.12, .35, sy)), warm = 1 - smooth(.05, .4, sy); u.uAmb.value.setRGB(amb * lerp(.62, .95, warm * day), amb * lerp(.8, .78, warm * day), amb * lerp(1.12, .92, warm * day)); if (over > 0) { const g = amb * 1.15; u.uAmb.value.lerp(new THREE.Color(g * .92, g * .97, g * 1.03), over); }
    u.uAmbG.value.copy(u.uAmb.value).multiplyScalar(.28).add(new THREE.Color(u.uSunCol.value.r * .07, u.uSunCol.value.g * .065, u.uSunCol.value.b * .045).multiplyScalar(Math.max(sy, 0)));
    const ov = lerp(.004, .62, smooth(-.12, .4, sy)); this.lm.uniforms.ov.value.setRGB(ov * .9, ov * .95, ov * 1.0); const b = 3.1 / (wx.vis * 1000); u.uHaze.value.set(b * .72, b * .92, b * 1.28); u.uHazeH.value = wx.vis < 15 ? 2600 : 1700;
    this.exposure = lerp(1.0, 2.6, n) * lerp(1, 1.18, over); this.light = Math.max(u.uSunCol.value.r, .012); this._alt = -1; u.uCloudCov.value = wx.cover; u.uCloudBase.value = wx.base; this.refresh(100, true);
  }
  refresh(alt, env) {
    if (Math.abs(alt - this._alt) < 60 + this._alt * .08 && !env) return; this._alt = alt; this.lm.uniforms.alt.value = alt; const r = this.r, o = r.getRenderTarget(); r.setRenderTarget(this.rt); r.render(this.sc, this.cam); r.setRenderTarget(o);
    if (env) { this.env?.dispose(); this.env = this.pm.fromScene(this.envS, 0, .1, 10); }
  }
  // 標準マテリアルに大気遠近を適用
  patch(mat, extra) { const u = this.u; mat.onBeforeCompile = s => { s.uniforms.uLUT = u.uLUT; s.uniforms.uHaze = u.uHaze; s.uniforms.uHazeH = u.uHazeH; s.uniforms.uSun = u.uSun; s.uniforms.uCam = u.uCam; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + AERIAL_PARS).replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb=aerial(gl_FragColor.rgb,(vec4(-vViewPosition,0.)*viewMatrix).xyz);'); extra?.(s); }; mat.customProgramCacheKey = () => 'aer' + (extra ? extra.name || extra.toString().length : ''); return mat; }
}
