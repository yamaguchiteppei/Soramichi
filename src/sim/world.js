// 気象(風・乱気流)と飛行計画
import { clamp, wrap360, D2R, KT, FT, rng, distKm, lerp, smooth } from '../core/geo.js';
export const WX = {
  clear: { name: '快晴', cover: .04, base: 2400, top: 3200, vis: 90, turb: .15, visT: 'visibility more than ten kilometers', visJ: '視程10km以上', skyT: 'sky clear', skyJ: '雲なし' },
  fair: { name: '晴れ', cover: .42, base: 1500, top: 2900, vis: 60, turb: .4, visT: 'visibility more than ten kilometers', visJ: '視程10km以上', skyT: 'scattered clouds five thousand feet', skyJ: '5,000ftに散在する雲' },
  cloudy: { name: '曇り', cover: .82, base: 1200, top: 2900, vis: 26, turb: .6, visT: 'visibility more than ten kilometers', visJ: '視程10km以上', skyT: 'overcast four thousand feet', skyJ: '4,000ftに全天を覆う雲' },
  rain: { name: '雨', cover: .95, base: 620, top: 3000, vis: 8, turb: 1, wet: true, visT: 'visibility six kilometers, light rain', visJ: '視程6km、弱い雨', skyT: 'overcast two thousand feet', skyJ: '2,000ftに全天を覆う雲' },
};
export class Weather {
  constructor(kind, dep, dst, seed) {
    Object.assign(this, WX[kind]); this.kind = kind; const r = rng(seed), mk = rw => { const kt = Math.round(3 + r() * (kind === 'rain' ? 15 : kind === 'clear' ? 6 : 10)); return { dir: wrap360(Math.round((rw.hdg + rw.ap.mv + (r() - .5) * 90) / 10) * 10) || 360, kt, qnh: 29.92 + (kind === 'clear' ? .18 : kind === 'rain' ? -.28 : 0) + Math.round((r() - .5) * 14) / 100, rw }; };
    this.dep = mk(dep); this.dst = dep.ap.id === dst.ap.id ? { ...this.dep } : mk(dst); this.info = String.fromCharCode(65 + Math.floor(r() * 26)); this.t = 0; this.ph = [0, 1, 2, 3, 4, 5].map(() => r() * 100);
    this.A = dep; this.B = dst; this.gust = 1;
  }
  surface(ap) { const w = ap.id === this.A.ap.id ? this.dep : this.dst; return { dir: w.dir, kt: w.kt }; }
  wind(p, out) {
    const A = this.A.start, B = this.B.start, da = Math.hypot(p.x - A.x, p.z - A.z), db = Math.hypot(p.x - B.x, p.z - B.z), t = da + db > 1 ? smooth(.2, .8, da / (da + db)) : 0;
    const v = w => { const a = (w.dir - w.rw.ap.mv + 180) * D2R, k = w.kt * KT; return [Math.sin(a) * k, -Math.cos(a) * k]; }, a = v(this.dep), b = v(this.dst);
    const h = Math.max(p.y - lerp(A.y, B.y, t), 0), prof = clamp(.55 + .45 * Math.pow(h / 10 + .01, .16), .5, 1.35) * (1 + h / 5000), tb = this.turb * (h < 5 ? .15 : clamp(h / 150, .3, 1)) * (h > 4000 ? .4 : 1), T = this.t, f = this.ph;
    const g = (i, s) => (Math.sin(T * 1.13 * s + f[i]) * .5 + Math.sin(T * 2.71 * s + f[i] * 2) * .3 + Math.sin(T * 5.3 * s + f[i] * 3) * .22 + Math.sin(p.x * .004 + p.z * .003 + f[i]) * .4);
    return out.set(lerp(a[0], b[0], t) * prof + g(0, 1) * tb * 1.5, g(1, 1.2) * tb * 1.1 * clamp(h / 60, 0, 1), lerp(a[1], b[1], t) * prof + g(2, .9) * tb * 1.5);
  }
}
export function cruiseAlt(km, jet) { return jet ? (km < 45 ? 5000 : km < 90 ? 8000 : km < 150 ? 12000 : km < 230 ? 17000 : 21000) : (km < 40 ? 3000 : km < 90 ? 5000 : 7000); }
export const CALLSIGN = { jet: { t: 'Aozora 512', s: 'Aozora five one two', ja: 'あおぞら512便' }, prop: { t: 'JA27HB', s: 'Juliett Alfa two seven Hotel Bravo', ja: 'JA27HB' } };
