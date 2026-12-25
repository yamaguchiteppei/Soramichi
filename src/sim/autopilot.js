import { clamp, wrap180, wrap360, wrapPi, D2R, R2D, FT, KT, NM, lerp, G } from '../core/geo.js';

export class Autopilot {
  constructor(ac, mv) {
    this.ac = ac; this.mv = mv; this.on = false; this.at = false; this.lat = 'HDG'; this.vert = 'ALT'; this.arm = false;
    this.hdg = 0; this.alt = 3000; this.spd = 200; this.vs = 0; this.ils = null; this.thrI = 0; this._g = 0; this.flare = false; this.th = null;
  }
  engage(on) { if (on === this.on) return; this.on = on; if (on) { const d = this.ac.d; this.lat = 'HDG'; this.vert = 'ALT'; this.flare = false; this._ga = d.gamma; } else { this.ac.cmd = null; this.lat = 'HDG'; this.vert = 'ALT'; this.arm = false; } }
  setAT(on) { this.at = on; this.thrI = this.ac.throttle; }
  setHdg(mag) { this.hdg = wrap360(mag); if (this.lat !== 'HDG' && this.lat !== 'LOC') this.lat = 'HDG'; }
  armApp(on) { this.arm = on; if (!on && (this.lat === 'LOC' || this.vert === 'GS')) { this.lat = 'HDG'; this.vert = 'ALT'; } }
  update(dt) {
    const a = this.ac, d = a.d, s = a.spec;
    if (this.at) this.autothrottle(dt);
    if (!this.on || a.onGround && !this.flare) { if (!this.on) return; a.cmd = { bank: 0, pitchRate: 0, yaw: 0 }; return; }
    const i = this.ils ? this.ils.ils(a.pos.x, a.pos.y + s.gear[1][1], a.pos.z) : null;
    const V = Math.max(d.gs * KT, 20);
    if (this.arm && i && i.s > 0) {
      const course = this.ils.hdg, inter = Math.abs(wrap180(d.trk - course));
      const lead = V * V / (G * Math.tan(22 * D2R)) * (1 - Math.cos(inter * D2R)) + V * 2.5;
      if (this.lat !== 'LOC' && inter < 100 && Math.abs(i.loc) < 12 && Math.abs(i.l) < Math.max(lead, 40) && i.s < 42000) this.lat = 'LOC';
      if (this.lat === 'LOC' && this.vert !== 'GS' && i.gs > -.1 && i.gs < (s.heavy ? 1.1 : 2.5) && Math.abs(i.loc) < 2) this.vert = 'GS';
    }
    // 横
    let bank;
    if (this.lat === 'LOC' && i) {
      const course = this.ils.hdg, near = clamp(i.s / 4000, .25, 1);
      const want = course - clamp(i.l * lerp(.055, .024, near), -32, 32), e = wrap180(want - d.trk);
      bank = clamp(e * lerp(1.5, 1.3, near), -25, 25); if (d.ra < 60) bank = clamp(bank, -5, 5);
    } else bank = clamp(wrap180(this.hdg - this.mv - d.hdg) * 1.3, -25, 25);
    // 縦
    let gam;
    if (this.vert === 'GS' && i) {
      const dh = Math.max(i.s + 300, 0) * Math.tan(3 * D2R) - i.h; gam = -3 + clamp(dh * lerp(.18, .05, clamp(i.s / 5000, 0, 1)), -2.2, 2.4);
      const fl = s.heavy ? 48 : 22;
      if (d.ra < fl || this.flare) { this.flare = true; const vt = -clamp(d.ra * FT * (s.heavy ? .165 : .24) + .35, .4, 5); gam = Math.atan2(vt, V) * R2D; }
    } else if (this.vert === 'VS') { gam = Math.atan2(this.vs * FT / 60, V) * R2D; if ((this.alt - d.alt) * Math.sign(this.vs) < Math.abs(d.vs) * .12) this.vert = 'ALT'; }
    else {
      const e = this.alt - d.alt, maxC = s.heavy ? 2600 : 750, maxD = s.heavy ? 2000 : 700; let vs = clamp(e * 5.5, -maxD, maxC);
      if (vs > 0 && d.ias < this.spd - 8) vs *= clamp(1 - (this.spd - 8 - d.ias) / 22, .12, 1);
      gam = Math.atan2(vs * FT / 60, V) * R2D;
    }
    const rate = this.flare ? 3.2 : .9; this._ga += clamp(gam - this._ga, -rate * dt, rate * dt);
    if (Math.abs(this._ga - d.gamma) > 6) this._ga = d.gamma;
    this._al = this._al === undefined ? d.alpha : this._al + (d.alpha - this._al) * Math.min(1, dt * .8);
    this._i = clamp((this._i || 0) + (this._ga - d.gamma) * dt * .15, -2, 2);
    let th = this._ga + this._al + (this._ga - d.gamma) * .5 + this._i; th = clamp(th, -12, 18); if (this.flare) th = clamp(th, 0, s.heavy ? 7 : 8);
    a.cmd = { bank: bank * D2R, pitchRate: clamp((th - d.pitch) * (this.flare ? 1.3 : .8), -2.5, 2.5) * D2R, yaw: 0 };
    if (this.flare && i && d.ra < 18) { const cr = wrap180(this.ils.hdg - d.hdg); a.cmd.yaw = clamp(cr * .45, -1, 1); a.cmd.bank = clamp(-i.l * .3 - cr * .15, -3, 3) * D2R; }
  }
  autothrottle(dt) {
    const a = this.ac, d = a.d;
    if (this.flare) { a.throttle = Math.max(0, a.throttle - dt * .22); return; }
    const e = this.spd - d.ias, ac = (d.acc || 0) / KT; this._ac = (this._ac || 0) + (ac - (this._ac || 0)) * dt * 2;
    const want = clamp(e * .22, -1.4, 2.2), er = want - this._ac;
    this.thrI = clamp(this.thrI + er * dt * .085, 0, 1); a.throttle = clamp(this.thrI + er * .055, 0, 1);
  }
}

// 副操縦士: 地上走行から着陸まで自動で操縦・形態変更を行う
export class Copilot {
  constructor(ac, ap) { this.ac = ac; this.ap = ap; this.on = false; this.phase = null; this.path = null; this.dep = null; this.onAir = 0; }
  update(dt, ctx) {
    if (!this.on) return; const a = this.ac, d = a.d, s = a.spec, ap = this.ap, st = a.stick, t = ctx;
    if (a.crashed) return;
    if (a.onGround && !a.landing && a.airTime === 0) {
      if (!t.takeoffOk && !t.lineupOk) { a.park = true; a.throttle = 0; st.yaw = 0; return; }
      if (a.flapIdx !== s.toFlap) a.flapIdx = s.toFlap;
      const rw = t.dep, L = rw.local(a.pos.x, a.pos.z), he = wrap180(rw.hdg - d.hdg), lined = Math.abs(L.l) < 5 && Math.abs(he) < 3.5;
      if (!lined && d.ias < 40) {
        a.park = false; const back = t.taxiPts; let tx, tz;
        const look = 34; if (Math.abs(L.l) > 34 && Math.abs(he) > 50) { const p = rw.at(t.lineAlong - 6, L.l - Math.sign(L.l) * 25); tx = p.x; tz = p.z; } else { const p = rw.at(L.along + look * (s.heavy ? 1.15 : .7), 0); tx = p.x; tz = p.z; }
        const e = wrap180(Math.atan2(tx - a.pos.x, -(tz - a.pos.z)) * R2D - d.hdg); st.yaw = clamp(e / 18, -1, 1);
        const v = Math.abs(e) > 15 ? 7 : 10; a.throttle = clamp((v - d.gs) * .05 + (s.heavy ? .14 : .2), 0, .42); a.brake = d.gs > v + 3 ? .3 : 0; return;
      }
      if (!t.takeoffOk) { st.yaw = 0; a.throttle = 0; a.brake = 1; if (d.gs < 1) a.park = true; return; }
      a.park = false; a.brake = 0; ap.setAT(false); a.throttle = Math.min(1, a.throttle + dt * .35);
      st.yaw = clamp(-L.l * .05 + he * .12 - a.om.y * -R2D * .05, -1, 1) * clamp(1.2 - d.ias / 180, .35, 1);
      st.pitch = d.ias > s.vr ? clamp((s.heavy ? 9 : 8) - d.pitch, 0, 1) * .75 : 0; return;
    }
    st.pitch = 0; st.yaw = 0; st.roll = 0;
    if (a.onGround && a.landing) {
      const rw = t.dst, L = rw.local(a.pos.x, a.pos.z), he = wrap180(rw.hdg - d.hdg); ap.engage(false); ap.setAT(false); a.throttle = 0; a.cmd = null;
      st.yaw = clamp(-L.l * .04 + he * .12, -1, 1) * clamp(1.2 - d.ias / 150, .3, 1); a.spoiler = true; st.pitch = d.gs > 25 ? -.25 : 0; a.rev = d.gs > 65 && s.heavy; if (a.rev) a.throttle = .75;
      a.brake = d.gs > 12 ? (d.gs < 110 ? .55 : .2) : .8; return;
    }
    if (a.landing && !a.onGround && d.ra < 60 && t.approach) { const rw = t.dst, L = rw.local(a.pos.x, a.pos.z), he = wrap180(rw.hdg - d.trk); a.throttle = 0; a.cmd = { bank: clamp(he * 1.2 - L.l * .4, -5, 5) * D2R, pitchRate: clamp(3 - d.pitch, -1.5, 1.5) * D2R, yaw: 0 }; return; }
    if (!ap.on && d.ra > (s.heavy ? 80 : 60)) { ap.engage(true); ap.setAT(true); }
    if (!ap.on) { a.cmd = { bank: clamp(wrap180(t.dep.hdg - d.trk) * 1, -10, 10) * D2R, pitchRate: clamp((s.heavy ? 12 : 8) - d.pitch, -2, 2.5) * D2R, yaw: 0 }; }
    if (d.ra > 60 && d.vs > 200 && s.gearRetract && !this.landingCfg) a.gearDown = false;
    const i = t.dst.ils(a.pos.x, a.pos.y, a.pos.z), final = t.approach && i.s > 0 && Math.abs(i.loc) < 4 && Math.abs(wrap180(t.dst.hdg - d.trk)) < 50;
    this.landingCfg = final && (ap.vert === 'GS' || i.s < 14 * 1000); let v;
    if (d.ra < 900 && !t.approach) v = s.v2 + (s.heavy ? 12 : 6);
    else v = t.speed || (d.alt < 10000 ? s.vClimb : s.vCruise);
    if (this.landingCfg) v = i.s > 9500 && s.heavy ? 165 : s.vApp + 4;
    ap.spd = v; ap.arm = !!t.approach || ap.lat === 'LOC';
    const V = d.ias; let f = 0;
    if (s.heavy) f = this.landingCfg ? (i.s > 9500 ? (V < 202 ? 3 : 2) : V < 172 ? 5 : V < 182 ? 4 : V < 202 ? 3 : 2) : V < 172 ? 3 : V < 200 ? 2 : V < 222 && t.arrival ? 1 : V < 215 && !t.arrival ? 1 : 0;
    else f = this.landingCfg ? (V < 83 ? 3 : V < 88 ? 2 : V < 106 ? 1 : 0) : 0;
    if (!a.onGround && !t.arrival && s.heavy && V < 165) f = Math.max(f, 2);
    while (f > 0 && V > s.fMax[f] - 3) f--; a.flapIdx = f;
    if (s.gearRetract && this.landingCfg) a.gearDown = true; a.armed = !!this.landingCfg; { const ex = V - ap.spd; a.spoiler = !this.landingCfg && !a.onGround && !!t.arrival && s.heavy && (a.spoiler ? ex > 6 : ex > 28); }
  }
}
