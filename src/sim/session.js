// 1フライトの状態一式 (描画から独立しており Node でも実行できる)
import { Vector3 } from 'three';
import { Geo, makeRunway, rng, distKm, FT, KT, wrap180, hdgTo } from '../core/geo.js';
import { byId } from '../data/airports.js';
import { Aircraft, SPECS } from './aircraft.js';
import { Autopilot, Copilot } from './autopilot.js';
import { Weather, cruiseAlt, CALLSIGN } from './world.js';
import { ATC } from '../atc/atc.js';

export class Session {
  constructor(o) {
    this.o = o; const A = byId(o.from), B = byId(o.to); this.geo = o.geo || new Geo((A.lat + B.lat) / 2, (A.lon + B.lon) / 2);
    this.km = distKm(A, B); this.mv = (A.mv + B.mv) / 2; this.dep = makeRunway(A, this.geo, o.depEnd ?? A.pref); this.dst = A === B && o.dstEnd === undefined ? this.dep : makeRunway(B, this.geo, o.dstEnd ?? B.pref);
    const seed = o.seed ?? Math.floor(Math.random() * 1e9); this.rand = rng(seed); this.spec = SPECS[o.aircraft]; this.ac = new Aircraft(this.spec); this.ap = new Autopilot(this.ac, this.mv); this.ap.ils = this.dst;
    this.wx = new Weather(o.weather, this.dep, this.dst, seed); this.ground = o.ground || ((x, z) => ({ h: 0, water: false }));
    this.env = { wind: (p, v) => this.wx.wind(p, v), ground: this.ground, wet: !!this.wx.wet }; this.copilot = new Copilot(this.ac, this.ap); this.time = 0; this.acc = 0; this.follow = true;
    this.cs = CALLSIGN[o.aircraft]; this.traffic = null; this.max = { alt: 0, bank: 0, g: 1 };
    this.placeStart();
    this.atc = new ATC({ ac: this.ac, ap: this.ap, dep: this.dep, dst: this.dst, wx: this.wx, mv: this.mv, callsign: this.cs, cruise: cruiseAlt(this.km, this.spec.heavy), mva: o.mva || (() => 0), sideOf: o.sideOf, rand: this.rand, events: o.events, onAssign: a => this.assign(a), onTraffic: () => this.spawnTraffic() });
    this.atc.auto = !!o.autoRadio; this.ap.alt = 4000; this.ap.hdg = this.dep.hdg + this.mv; this.ap.spd = this.spec.v2 + 12;
  }
  placeStart() {
    const rw = this.dep, h = this.spec.heavy, p = rw.at(25, rw.side * (h ? 128 : 95)), g = this.ground(p.x, p.z).h; this.ac.place(p.x, g - this.spec.gear[1][1] - this.spec.comp * .6, p.z, rw.hdg - rw.side * 90); this.ac.park = true;
  }
  assign(a) { // ATC指示をオートパイロットに反映
    const ap = this.ap; this.last = { ...a }; if (!this.follow && !this.copilot.on) return;
    if (a.hdg !== undefined && a.hdg !== null) { ap.setHdg(a.hdg); if (a.app !== true && ap.lat === 'LOC') ap.lat = 'HDG'; } if (a.alt) { ap.alt = a.alt; if (ap.vert === 'VS') ap.vert = 'ALT'; } if (a.spd) ap.spd = a.spd; if (a.app !== undefined && ap.on) ap.armApp(a.app); if (a.ga) { this.ac.spoiler = this.ac.armed = false; ap.flare = false; if (ap.on) { ap.lat = 'HDG'; ap.vert = 'ALT'; } }
  }
  spawnTraffic() {
    const a = this.ac, clock = [10, 11, 1, 2][Math.floor(this.rand() * 4)], nm = 5 + Math.floor(this.rand() * 3), br = (a.d.hdg + clock * 30) * Math.PI / 180, alt = Math.round((a.d.alt + (this.rand() < .5 ? 1000 : -1000)) / 1000) * 1000, D = nm * 1852;
    if (alt < 2500) return null; const hdg = Math.round(((a.d.hdg + 180 + (this.rand() - .5) * 80) % 360) / 90) * 90 % 360, v = 125, r = hdg * Math.PI / 180;
    this.traffic = { pos: new Vector3(a.pos.x + Math.sin(br) * D, alt * FT, a.pos.z - Math.cos(br) * D), vel: new Vector3(Math.sin(r) * v, 0, -Math.cos(r) * v), hdg, t: 0 }; return { clock, nm, hdg, alt, type: 'Boeing 737' };
  }
  copilotCtx() { const a = this.atc; return { takeoffOk: a.flags.takeoffOk && !(a.options && a.stage === 'lineup'), lineupOk: a.flags.lineupOk, lineAlong: 25, dep: this.dep, dst: this.dst, approach: a.apprOk && !a.flags.ga, arrival: a.arrival, speed: a.asg.spd || (a.arrival ? this.spec.vDown : 0) }; }
  step(dt) {
    this.acc += dt; const h = 1 / 120; let n = 0;
    while (this.acc >= h && n++ < 60) {
      this.acc -= h; this.wx.t += h; this.copilot.update(h, this.copilotCtx()); this.ap.update(h); this.ac.step(h, this.env); this.time += h;
      if (n % 2) this.atc.update(h * 2); if (this.traffic) { this.traffic.pos.addScaledVector(this.traffic.vel, h); this.traffic.t += h; if (this.traffic.t > 300) this.traffic = null; }
    }
    const d = this.ac.d; if (!this.ac.onGround) { this.max.alt = Math.max(this.max.alt, d.alt); this.max.bank = Math.max(this.max.bank, Math.abs(d.roll)); this.max.g = Math.max(this.max.g, d.g); }
  }
  canSkip() { const a = this.atc; return a.flags.vectoring && !a.busy && !a.options && !a.stby && a.fac.k !== 'twr' && a.wp < a.route.length - 1 + (a.distToGo() > 45000 ? 1 : 0) && a.distToGo() > 32000; }
  skip() { // 最終進入の手前へ移動
    const a = this.atc, ac = this.ac, r = a.route, p = r[r.length - 1], dst = this.dst, back = this.spec.heavy ? 9000 : 4500, q = { ...dst.at(dst.disp - p.s - back * .55, p.l + a.sg * back * .8) };
    const alt = Math.max(a.Aint, a.minSafe()), v = (this.spec.heavy ? 205 : 95) * KT; a.wp = r.length - 1; const h = hdgTo(q.x, q.z, p.x, p.z);
    ac.place(q.x, alt * FT - this.spec.gear[1][1], q.z, h, v * 1.05, 3); ac.flapIdx = ac.flap = this.spec.heavy ? 2 : 0; ac.gearDown = !this.spec.gearRetract; ac.gear = ac.gearDown ? 1 : 0; ac.throttle = .4; ac.n1 = [.4, .4]; ac.airTime = 10; ac.onGround = false; ac.spoiler = false;
    if (a.fac.k !== 'app') { a.fac = a.F(dst.ap, 'app'); a.com = a.fac.f; a.onTune?.(a.com); } a.asg = { hdg: null, alt: alt, spd: null, t: a.t }; a.arrival = a.descending = true;
    this.ap.on = false; ac.cmd = null; this.ap.engage(true); this.ap.setAT(true); this.ap.thrI = .35; this.ap.setHdg(h + this.mv); this.ap.alt = alt; this.ap.spd = this.spec.heavy ? 200 : 95; this.ap._al = undefined; this.ap._i = 0; this.skipped = true;
  }
}
