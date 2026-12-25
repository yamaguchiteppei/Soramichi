import { Vector3, Quaternion, Euler } from 'three';
import { clamp, lerp, D2R, R2D, G, KT, FT, wrap360, smooth } from '../core/geo.js';

export const SPECS = {
  jet: {
    id: 'jet', name: 'KZ-180 はやかぜ', type: '双発ジェット旅客機', heavy: true,
    m: 62000, S: 125, b: 34.5, c: 4.1, Ixx: 1.5e6, Iyy: 3.4e6, Izz: 4.6e6,
    CL0: .22, CLa: 5.6, aStall: 14.5, CD0: .0195, K: .042, CDgear: .019, CDspoil: .06,
    Cm0: .03, Cma: -1.1, Cmq: -22, Cmde: 1.35, Cyb: -.85, Clb: -.11, Clp: -.46, Clr: .16, Clda: .11, Cnb: .16, Cnr: -.26, Cndr: .1, Cyda: 0,
    engines: 2, T0: 121000, idle: .045, spool: .42,
    flaps: [0, 1, 5, 15, 25, 30], fCL: [0, .18, .38, .62, .9, 1.12], fCD: [0, .004, .012, .026, .05, .076], fMax: [340, 250, 225, 205, 185, 175], fTime: 3.2,
    gear: [[0, -3.35, -13.2, .1], [-3.0, -3.35, 1.45, .45], [3.0, -3.35, 1.45, .45]], brake: .42, comp: .28,
    hull: [[-17, .5, 5], [17, .5, 5], [0, -1.9, -17], [0, -1.6, 11], [0, .3, 18]], bellyY: -2.1,
    eye: [-.55, 1.35, -15.2], maxPitchRate: 3.2, maxRollRate: 15, maxBank: 45, gearRetract: true, gearMax: 270,
    vr: 138, v2: 148, vClimb: 250, vCruise: 290, vApp: 138, vDown: 210, vBase: 180, toFlap: 2, ldFlap: 5, vmo: 340, wheelR: .55,
  },
  prop: {
    id: 'prop', name: 'HB-4 ひばり', type: '単発プロペラ機', heavy: false,
    m: 1120, S: 16.2, b: 11, c: 1.5, Ixx: 1500, Iyy: 2000, Izz: 3200,
    CL0: .3, CLa: 5.0, aStall: 16, CD0: .031, K: .054, CDgear: 0, CDspoil: 0,
    Cm0: .02, Cma: -.85, Cmq: -13, Cmde: 1.1, Cyb: -.4, Clb: -.09, Clp: -.48, Clr: .12, Clda: .16, Cnb: .07, Cnr: -.12, Cndr: .07,
    engines: 1, T0: 2900, P: 138000, idle: .06, spool: 1.6,
    flaps: [0, 10, 20, 30], fCL: [0, .25, .48, .65], fCD: [0, .012, .03, .055], fMax: [160, 110, 90, 85], fTime: 2,
    gear: [[0, -1.3, -1.55, .2], [-1.25, -1.3, .42, .4], [1.25, -1.3, .42, .4]], brake: .45, comp: .09,
    hull: [[-5.4, .85, .2], [5.4, .85, .2], [0, -.55, -1.9], [0, -.2, 5], [0, -.6, 0]], bellyY: -.7,
    eye: [-.32, .52, .02], maxPitchRate: 6, maxRollRate: 30, maxBank: 45, gearRetract: false, gearMax: 999,
    vr: 56, v2: 68, vClimb: 82, vCruise: 112, vApp: 66, vDown: 100, vBase: 85, toFlap: 0, ldFlap: 3, vmo: 160, wheelR: .2,
  },
};
export const airDensity = h => 1.225 * Math.pow(Math.max(1 - 2.25577e-5 * h, .1), 4.2559);

const _v = new Vector3(), _w = new Vector3(), _r = new Vector3(), _f = new Vector3(), _F = new Vector3(), _M = new Vector3(), _iq = new Quaternion(), _dq = new Quaternion(), _e = new Euler();

export class Aircraft {
  constructor(spec) {
    this.spec = spec; this.pos = new Vector3(); this.vel = new Vector3(); this.q = new Quaternion(); this.om = new Vector3(); // om: 機体軸 (q,-r,-p)
    this.stick = { pitch: 0, roll: 0, yaw: 0 }; this.cmd = null; this.trim = 0; this.assist = true;
    this.throttle = 0; this.n1 = [spec.idle, spec.idle]; this.engFail = [false, false]; this.rev = false; this.revPos = 0;
    this.flapIdx = 0; this.flap = 0; this.gearDown = true; this.gear = 1; this.spoiler = false; this.spoilerPos = 0; this.armed = false; this.brake = 0; this.park = true;
    this.de = 0; this.da = 0; this.dr = 0; this.onGround = true; this.wow = [0, 0, 0]; this.crashed = null; this.airTime = 0; this.landing = null; this.bounces = 0; this.maxG = 1;
    this.d = { ias: 0, tas: 0, gs: 0, alt: 0, ra: 0, vs: 0, hdg: 0, trk: 0, pitch: 0, roll: 0, alpha: 0, beta: 0, g: 1, gamma: 0, mach: 0 };
    this.fpv = new Vector3(); this._vs = 0;
  }
  place(x, y, z, hdgDeg, speed = 0, pitch = 0) {
    this.q.setFromEuler(_e.set(pitch * D2R, -hdgDeg * D2R, 0, 'YXZ')); this.pos.set(x, y, z);
    const h = hdgDeg * D2R; this.vel.set(Math.sin(h) * speed, 0, -Math.cos(h) * speed); this.om.set(0, 0, 0); this._vs = 0;
  }
  euler() {
    _e.setFromQuaternion(this.q, 'YXZ');
    return { pitch: _e.x, hdg: -_e.y, roll: -_e.z };
  }
  step(dt, env) {
    if (this.crashed) return;
    const s = this.spec, d = this.d, eu = this.euler();
    // 系統
    const slew = (v, t, r) => v < t ? Math.min(t, v + r * dt) : Math.max(t, v - r * dt);
    this.flap = slew(this.flap, this.flapIdx, 1 / s.fTime);
    if (s.gearRetract) this.gear = slew(this.gear, this.gearDown ? 1 : 0, 1 / 7);
    if (this.armed && this.onGround && this.wow[1] + this.wow[2] > 0 && this.throttle < .15) this.spoiler = true;
    this.spoilerPos = slew(this.spoilerPos, this.spoiler ? 1 : 0, 1.4); this.revPos = slew(this.revPos, this.rev && this.onGround ? 1 : 0, .8);
    const wind = env.wind(this.pos, _w), ground = env.ground(this.pos.x, this.pos.z), gh = ground.h;
    _iq.copy(this.q).invert();
    const vb = _v.copy(this.vel).sub(wind).applyQuaternion(_iq);
    const V = Math.max(vb.length(), .1), u = Math.max(-vb.z, .05), alpha = Math.atan2(-vb.y, u), beta = Math.asin(clamp(vb.x / V, -1, 1));
    const rho = airDensity(this.pos.y), qd = .5 * rho * V * V, qS = qd * s.S, ra = this.pos.y + s.gear[1][1] - gh;
    const fi = Math.floor(this.flap), ff = this.flap - fi, fl = a => lerp(a[fi], a[Math.min(fi + 1, a.length - 1)], ff);
    // 揚力・抗力 (地面効果つき)
    const ge = clamp(1 - (ra + 2) / s.b, 0, 1), aS = s.aStall * D2R;
    let CL = s.CL0 + s.CLa * alpha + fl(s.fCL); const over = Math.abs(alpha) - aS;
    this.stall = alpha > aS * .93 && V > 15;
    if (over > 0) CL *= Math.max(.35, 1 - over * 4.2);
    if (Math.abs(alpha) > .6) CL *= .4;
    CL *= (1 + .08 * ge) * (1 - .45 * this.spoilerPos * (s.CDspoil ? 1 : 0));
    const CD = s.CD0 + s.K * CL * CL * (1 - .45 * ge * ge) + fl(s.fCD) + s.CDgear * this.gear + s.CDspoil * this.spoilerPos + (over > 0 ? over * 1.4 : 0) + .4 * beta * beta;
    const L = qS * CL, D = qS * CD, Y = qS * s.Cyb * beta;
    _F.set(Y, L * Math.cos(alpha) + D * Math.sin(alpha), -L * Math.sin(alpha) + D * Math.cos(alpha));
    if (V < 3) _F.multiplyScalar(V / 3);
    // 推力
    const sigma = rho / 1.225, mach = V / 330; let T = 0, asym = 0;
    for (let i = 0; i < s.engines; i++) {
      const tgt = this.engFail[i] ? .02 : lerp(s.idle, 1, this.throttle);
      const rate = s.spool * (tgt > this.n1[i] ? .35 + this.n1[i] * 1.1 : .9); this.n1[i] += clamp(tgt - this.n1[i], -rate * dt, rate * dt);
      let t = s.P ? Math.min(s.T0, s.P * .8 / Math.max(V, 20)) * Math.pow(this.n1[i], 1.2) * sigma : s.T0 * (this.n1[i] < s.idle ? 0 : Math.pow(this.n1[i], 1.25)) * Math.pow(sigma, .75) * (1 - .42 * mach);
      t *= 1 - 1.55 * this.revPos; T += t; if (s.engines > 1) asym += (i ? 1 : -1) * t;
    }
    _F.z -= T; this.thrust = T;
    // 操縦則
    const om = this.om, qr = om.x, rr = -om.y, pr = -om.z, b2 = s.b / (2 * V), c2 = s.c / (2 * V);
    const eff = clamp(V / 12, 0, 1), Mk = qS * s.c, Lk = qS * s.b;
    const Mrest = Mk * (s.Cm0 + s.Cma * (alpha - .04) + s.Cmq * qr * c2), Lrest = Lk * (s.Clb * beta + s.Clp * pr * b2 + s.Clr * rr * b2), Nrest = Lk * (s.Cnb * beta + s.Cnr * rr * b2) + asym * -5;
    const st = this.stick, c = this.cmd; let de, da, dr;
    const main = this.wow[1] + this.wow[2] > 0;
    if (this.assist || c) {
      const inv = (acc, I, rest, k) => clamp((acc * I - rest) / Math.max(k, 1), -1, 1);
      const cosR = Math.max(Math.cos(eu.roll), .4);
      const bank = c && Math.abs(st.roll) < .05 ? c.bank : null;
      let pc = bank !== null ? clamp((bank - eu.roll) * 1.1, -s.maxRollRate * D2R * .6, s.maxRollRate * D2R * .6) : st.roll * s.maxRollRate * D2R;
      if (bank === null && Math.abs(st.roll) < .05 && Math.abs(eu.roll) < 5 * D2R) pc = -eu.roll * .8;
      const mb = s.maxBank * D2R; if (Math.abs(eu.roll) > mb && Math.sign(pc) === Math.sign(eu.roll)) pc = -(Math.abs(eu.roll) - mb) * Math.sign(eu.roll);
      let td = c && Math.abs(st.pitch) < .05 ? c.pitchRate : st.pitch * s.maxPitchRate * D2R;
      if (!c && !main && s && this.gear > .9 && this.vel.y < 0 && this.airTime > 20) { // 引き起こし補助: 接地直前の沈下をやわらげる
        const h = Math.max(ra, 0) / FT, H = s.heavy ? 55 : 28; if (h < H && st.pitch > -.3) { const want = -(h * (s.heavy ? 9 : 14) + 120), vs = this.vel.y / FT * 60; if (vs < want) td += clamp((want - vs) / 260, 0, 1) * (s.heavy ? 2.4 : 3.5) * D2R * (eu.pitch < 9 * D2R ? 1 : 0); }
      }
      if (!main && alpha > aS * .8) td = Math.min(td, -(alpha - aS * .8) * 1.5);
      if (eu.pitch > 25 * D2R) td = Math.min(td, 0); if (eu.pitch < -20 * D2R) td = Math.max(td, 0);
      const rc = V > 15 && !main ? G / V * Math.sin(eu.roll) * Math.cos(eu.pitch) + clamp(beta * .9, -.1, .1) : 0;
      const qc = (td + rr * Math.sin(eu.roll)) / cosR;
      de = inv(clamp((qc - qr) * 3, -.35, .35), s.Iyy, Mrest, Mk * s.Cmde * .35);
      da = inv(clamp((pc - pr) * 4, -2, 2), s.Ixx, Lrest, Lk * s.Clda);
      const yawIn = c && Math.abs(st.yaw) < .05 ? (c.yaw || 0) : st.yaw;
      if (main) { const rm = Math.min(.45, (s.heavy ? 1.7 : 2.0) / Math.max(V, 2)); dr = V > 6 ? clamp(yawIn + (yawIn * rm - rr) / rm * 1.1, -1, 1) : yawIn; if (!c || Math.abs(st.pitch) > .05) de = Math.abs(st.pitch) < .05 ? 0 : st.pitch < 0 ? st.pitch : clamp(Math.min(st.pitch * (1 - qr * R2D / (s.heavy ? 3.4 : 5) * .9), (s.heavy ? 10.5 : 11 - 0) * .22 - eu.pitch * R2D * .22 - qr * R2D * .16), -1, 1); else if (c.groundDe !== undefined) de = c.groundDe; }
      else dr = inv(clamp((rc + yawIn * .12 - rr) * 3, -.6, .6), s.Izz, Nrest, Lk * s.Cndr);
      if (main) { const lv = clamp(st.roll * 1 - eu.roll * 2, -1, 1); da = lv; }
      this.trim = lerp(this.trim, de, dt * .4);
    } else { de = clamp(st.pitch + this.trim, -1, 1); da = st.roll; dr = st.yaw; }
    const sr = 4 * dt; this.de += clamp(de - this.de, -sr, sr); this.da += clamp(da - this.da, -sr, sr); this.dr += clamp(dr - this.dr, -sr, sr);
    _M.set(Mrest + Mk * s.Cmde * .35 * this.de, -(Nrest + Lk * s.Cndr * this.dr), -(Lrest + Lk * s.Clda * this.da)).multiplyScalar(eff);
    // 重力・合力をワールドへ
    _F.applyQuaternion(this.q); const aero = _F.y; _F.y -= s.m * G; _M.applyQuaternion(this.q);
    // 降着装置
    let any = false, gN = 0;
    const omW = _dq.copy(this.q); const wW = new Vector3().copy(om).applyQuaternion(omW);
    const fwd = new Vector3(0, 0, -1).applyQuaternion(this.q); fwd.y = 0; fwd.normalize();
    const mu = env.wet ? .62 : 1, br = this.park ? 1 : this.brake;
    if (this.gear > .97) for (let i = 0; i < 3; i++) {
      const g = s.gear[i]; _r.set(g[0], g[1], g[2]).applyQuaternion(this.q);
      const px = this.pos.x + _r.x, pz = this.pos.z + _r.z, gg = i === 0 ? env.ground(px, pz).h : gh, dep = gg - (this.pos.y + _r.y);
      if (dep <= 0) { this.wow[i] = 0; continue; }
      const vp = new Vector3().crossVectors(wW, _r).add(this.vel), mg = s.m * G * g[3], k = mg / s.comp, cz = 1.1 * Math.sqrt(k * s.m * g[3]);
      const N = clamp(k * dep - cz * vp.y, 0, s.m * G * 3.5); this.wow[i] = N; any = true; gN += N;
      const steer = i === 0 ? this.dr * Math.min(1.0, Math.atan((s.gear[1][2] - s.gear[0][2]) * (s.heavy ? 1.7 : 2.2) / Math.max(d.gs * KT, .5) ** 2)) : 0;
      const cs = Math.cos(steer), sn = Math.sin(steer), fx = fwd.x * cs - fwd.z * sn, fz = fwd.z * cs + fwd.x * sn;
      const vl = vp.x * fx + vp.z * fz, vs = -vp.x * fz + vp.z * fx;
      const Fl = -clamp(vl * 3, -1, 1) * N * (.013 + (i ? br * s.brake * mu : 0)), Fs = -clamp(vs * .7, -.75 * mu, .75 * mu) * N;
      _f.set(fx * Fl - fz * Fs, N, fz * Fl + fx * Fs); _F.add(_f); _M.add(_r.clone().cross(_f));
    } else this.wow = [0, 0, 0];
    // 接地判定
    if (any && !this.onGround) {
      const vs = this.vel.y / FT * 60;
      if (this.airTime > 4) {
        this.landing = { vs, ias: d.ias, pitch: d.pitch, roll: d.roll, x: this.pos.x, z: this.pos.z, gear: 1, g: 1, t: 0, runway: ground.runway, first: this.landing ? this.landing.first : vs };
        this.onTouch?.(this.landing);
      } else if (this.landing) this.bounces++;
      if (vs < -1500) this.crash('接地時の降下率が大きすぎました（' + Math.round(-vs) + ' ft/min）');
      else if (Math.abs(d.roll) > 14 && this.airTime > 4) this.crash('傾いたまま接地し、翼が地面に触れました');
    }
    if (any && ground.water) this.crash('水面に突っ込みました');
    this.onGround = any; this.airTime = any ? 0 : this.airTime + dt;
    for (const h of s.hull) { _r.set(h[0], h[1], h[2]).applyQuaternion(this.q); if (this.pos.y + _r.y < gh - .15) { this.crash(ground.water ? '水面に墜落しました' : this.gear < .9 ? '脚を下ろさずに接地しました' : '地表に衝突しました'); break; } }
    // 積分
    const acc = _F.multiplyScalar(1 / s.m); this.vel.addScaledVector(acc, dt);
    if (any && this.park && this.vel.length() < .3) this.vel.multiplyScalar(.8);
    this.pos.addScaledVector(this.vel, dt);
    _M.applyQuaternion(_iq); om.x += _M.x / s.Iyy * dt; om.y += _M.y / s.Izz * dt; om.z += _M.z / s.Ixx * dt;
    const wl = om.length(); if (wl > 1e-7) { _dq.setFromAxisAngle(_r.copy(om).multiplyScalar(1 / wl), wl * dt); this.q.multiply(_dq).normalize(); }
    // 計器値
    const e2 = this.euler(); this._vs += (this.vel.y - this._vs) * Math.min(1, dt * 3);
    d.tas = V / KT; d.ias = V * Math.sqrt(sigma) / KT; d.gs = Math.hypot(this.vel.x, this.vel.z) / KT; d.alt = (this.pos.y + s.gear[1][1]) / FT; d.ra = ra / FT; d.vs = this._vs / FT * 60;
    d.hdg = wrap360(e2.hdg * R2D); d.pitch = e2.pitch * R2D; d.roll = e2.roll * R2D; d.trk = d.gs > 3 ? wrap360(Math.atan2(this.vel.x, -this.vel.z) * R2D) : d.hdg;
    d.alpha = alpha * R2D; d.beta = beta * R2D; d.mach = mach; d.g += ((aero + gN) / (s.m * G) - d.g) * Math.min(1, dt * 6); d.gamma = Math.atan2(this.vel.y, Math.max(d.gs * KT, 1)) * R2D; d.acc = acc.dot(fwd);
    if (this.landing) { this.landing.t += dt; if (this.landing.t < 1.5) this.landing.g = Math.max(this.landing.g, d.g); }
    if (!any && d.ias > s.vmo * 1.25) this.crash('速度超過により機体が破損しました');
  }
  crash(why) { if (!this.crashed) { this.crashed = why; this.onCrash?.(why); } }
}
