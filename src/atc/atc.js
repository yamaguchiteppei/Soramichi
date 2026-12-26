import { m, hdg, altv, freq, rwy, num, plain, qnh, letter, wind, jHdg, jAlt } from './phrases.js';
import { clamp, wrap180, wrap360, hdgTo, NM, FT, KT, R2D } from '../core/geo.js';

const FAC = { dlv: ['Delivery', 'デリバリー'], gnd: ['Ground', 'グランド'], twr: ['Tower', 'タワー'], dep: ['Departure', 'ディパーチャー'], app: ['Approach', 'アプローチ'], ctl: ['Control', 'コントロール'] };
const OTHERS = [['Hikari 214', 'Hikari two one four'], ['Nagisa 78', 'Nagisa seven eight'], ['Kaede 631', 'Kaede six three one'], ['Suzuran 305', 'Suzuran three zero five'], ['Pacific Heron 9', 'Pacific Heron niner'], ['Yamabiko 42', 'Yamabiko four two']].map(([t, s]) => ({ t, s }));

export class ATC {
  /** p: {ac, ap, dep, dst, wx, callsign, cruise, mva, rand, events, onLog, onSpeak, onTraffic, onFinish, sideOf} */
  constructor(p) {
    Object.assign(this, p); const j = this.ac.spec.heavy; this.c = p.callsign; this.jet = j;
    this.t = 0; this.options = null; this.talk = null; this.flags = {}; this.asg = { hdg: null, alt: null, spd: null }; this.stage = 'clearance'; this.req = [];
    this.stats = { ok: 0, wrong: 0, again: 0, slow: 0, dev: 0, viol: [] }; this.auto = false; this.lastLog = null; this.idle = 0; this.sq = '2' + [0, 0, 0].map(() => Math.floor(this.rand() * 8)).join('');
    const a = this.dep.ap, b = this.dst.ap; this.same = a.id === b.id;
    this.com = a.f.dlv; this.stby = null; this.fac = this.F(a, 'dlv');
    this.Aint = Math.ceil((Math.max(b.elev, 0) + (j ? 2200 : 1300)) / 1000) * 1000; if (!j && this.Aint < 2000) this.Aint = 2000;
    this.Sint = (this.Aint - b.elev) / 318 * NM + 300;
    this.cos = [this.main(), this.monitor(), this.side(), this.chatter()];
    this.lineAlong = 25;
  }
  F(ap, k) { const [e, jn] = FAC[k]; const f = k === 'ctl' ? 132.3 : ap.f[k]; const en = k === 'ctl' ? (ap.lon < 133 ? 'Fukuoka' : ap.lat > 41 ? 'Sapporo' : 'Tokyo') : ap.en; return { k, f, en: `${en} ${e}`, ja: `${k === 'ctl' ? { Fukuoka: '福岡', Sapporo: '札幌', Tokyo: '東京' }[en] : ap.ja}${jn}` }; }
  // ---- 進行管理 ----
  update(dt) {
    this.t += dt; if (this.ac.crashed || this.done) { this.options = null; return; }
    if (this.talk) { this.talk.left -= dt; if (this.talk.left <= 0) this.talk = null; this.idle = 0; } else this.idle += dt;
    for (const c of this.cos) c.next();
  }
  *sleep(s) { const e = this.t + s; while (this.t < e) yield; }
  *until(f) { while (!f()) yield; }
  *tx(who, msg, ja, o = {}) {
    if (this.silent) return;
    while (this.talk) yield; const words = msg.s.split(/\s+/).length, talk = this.talk = { left: 1 + words * .36, who };
    const e = { who, name: o.name || (who === 'atc' ? this.fac.en : who === 'me' ? this.c.t : ''), freq: this.com, text: msg.t, ja, t: this.t, urgent: o.urgent };
    this.onLog?.(e); const done = this.onSpeak?.({ who, say: msg.s, urgent: o.urgent, key: o.key || (who === 'atc' ? this.fac.en : who) }, () => { if (this.talk === talk) talk.left = Math.min(talk.left, .25); });
    if (done) talk.left = 4 + words * .75; // 音声の終了通知を優先
    while (this.talk === talk) yield; yield* this.sleep(.35);
  }
  *atc(msg, ja, o) { if (msg) this.lastAtc = [msg, ja]; yield* this.tx('atc', msg, ja, o); }
  *ask(opts, o = {}) {
    if (this.silent) return 0;
    while (this.options) yield; const list = opts.map((x, i) => ({ ...x, i }));
    if (o.shuffle) for (let i = list.length - 1; i > 0; i--) { const k = Math.floor(this.rand() * (i + 1)); [list[i], list[k]] = [list[k], list[i]]; }
    if (o.again) list.push({ msg: m`${this.c}, say again.`, ja: 'もう一度お願いします', i: -1 });
    this.choice = null; const my = this.options = { list, best: 0, kind: o.kind }; let t0 = this.t, warned = 0;
    while (this.choice === null) {
      if (o.abort && o.abort()) { if (this.options === my) this.options = null; return -9; }
      if (this.auto && this.t - t0 > 1.1) { this.choice = 0; break; }
      if (this.t - t0 > 28 + warned * 20 && o.nag !== false && !this.talk) { warned++; this.stats.slow++; yield* this.tx('atc', m`${this.c}, ${this.fac.en}, how do you read?`, '聞こえますか？ 応答してください'); }
      yield;
    }
    const pick = list.find(x => x.i === this.choice); this.options = null; this.choice = null; yield* this.tx('me', pick.msg, pick.ja); return pick.i;
  }
  choose(i) { if (this.options && !this.talk) this.choice = i; else if (this.options) this.choice = i; }
  // 指示 → 復唱 → 正誤判定
  *instruct(...a) { this.busy = true; const r = yield* this._instruct(...a); this.busy = false; return r; }
  *_instruct(msg, ja, rb, wrongs = [], o = {}) {
    if (this.silent) return true;
    yield* this.atc(msg, ja, o);
    for (; ;) {
      const r = yield* this.ask([{ msg: rb[0], ja: rb[1] }, ...wrongs.map(w => ({ msg: w[0], ja: w[1] }))], { shuffle: true, again: true, kind: 'readback', abort: o.abort });
      if (r === -9) return false; if (r === 0) { this.stats.ok++; this.onReadback?.(true); return true; }
      if (r === -1) { this.stats.again++; yield* this.atc(msg, ja); continue; }
      this.stats.wrong++; this.onReadback?.(false); yield* this.tx('atc', m`${this.c}, negative. I say again,`, '復唱が違います。もう一度言います'); yield* this.atc({ t: msg.t.replace(/^[^,]*, /, ''), s: msg.s.replace(/^[^,]*, /, '') }, ja);
    }
  }
  *handoff(ap, k, o = {}) {
    if (this.silent) { this.fac = this.F(ap, k); this.com = this.fac.f; return; }
    const n = this.F(ap, k), bad = freq(+(n.f + (this.rand() < .5 ? .1 : -.1) + .1 * Math.floor(this.rand() * 3)).toFixed(3));
    const f = freq(n.f); this.stby = null; if (bad.v === f.v) { bad.t = '121.35'; bad.s = 'one two one decimal three five'; }
    const pre = o.pre || '', preJ = o.preJ || '';
    if (n.f === this.com) { this.fac = n; return; }
    yield* this.instruct(m`${this.c}, ${pre} contact ${n.en}, ${f}.`, `${preJ}${n.ja}（${f.t}）に連絡してください`, [m`${f}, ${this.c}.`, `${f.t}に連絡します`], [[m`${bad}, ${this.c}.`, `${bad.t}に連絡します`]], o);
    this.stby = n; this.tuneAt = this.t; let nag = 0;
    while (this.stby) { if (this.auto && this.t - this.tuneAt > 1) this.swap(); if (this.t - this.tuneAt > 40 + nag * 30 && !this.talk) { nag++; yield* this.tx('atc', m`${this.c}, contact ${n.en} ${f}.`, `${n.ja}（${f.t}）へ周波数を切り替えてください`); } if (this.ac.landing && k === 'app') return; yield; }
    yield* this.sleep(.8);
  }
  swap() { if (!this.stby) return false; const o = this.com; this.com = this.stby.f; this.fac = this.stby; this.stby = null; this.prevCom = o; this.idle = 0; this.onTune?.(this.com); return true; }
  // ---- 本編 ----
  *main() {
    const { c, dep, dst, ac } = this, d = ac.d, A = dep.ap, B = dst.ap;
    if (this.course === 'landing') return yield* this.arrive(true);
    if (this.silent || this.course === 'takeoff') return yield* this.quick();
    yield* this.sleep(2.5);
    const L = letter(this.wx.info), init = altv(this.jet ? Math.max(4000, Math.ceil((A.elev + 3000) / 1000) * 1000) : Math.max(2000, Math.ceil((A.elev + 1500) / 1000) * 1000)), sq = num(this.sq), R = rwy(dep.id);
    this.init = init.v; this.stage = 'clearance';
    yield* this.ask([{ msg: m`${this.fac.en}, ${c}, request clearance to ${B.en}, information ${L}.`, ja: `${B.ja}空港への飛行承認をお願いします（ATIS情報 ${L.t} 受信済み）` }], { nag: false });
    yield* this.sleep(1.2);
    const w1 = altv(init.v + 1000), sq2 = num(String(this.sq).slice(0, 2) + String(this.sq)[3] + String(this.sq)[2] === String(this.sq) ? '2077' : String(this.sq).slice(0, 2) + String(this.sq)[3] + String(this.sq)[2]);
    yield* this.instruct(m`${c}, ${this.fac.en}, cleared to ${B.en} Airport via radar vectors, maintain ${init}, squawk ${sq}.`, `${B.ja}空港まで飛行を承認。レーダー誘導、${jAlt(init)}を維持、スコーク ${sq.t}`,
      [m`Cleared to ${B.en} via radar vectors, maintain ${init}, squawk ${sq}, ${c}.`, `${B.ja}まで承認、${jAlt(init)}維持、スコーク ${sq.t}`],
      [[m`Cleared to ${B.en} via radar vectors, maintain ${w1}, squawk ${sq}, ${c}.`, `${B.ja}まで承認、${jAlt(w1)}維持、スコーク ${sq.t}`], [m`Cleared to ${B.en} via radar vectors, maintain ${init}, squawk ${sq2}, ${c}.`, `${B.ja}まで承認、${jAlt(init)}維持、スコーク ${sq2.t}`]]);
    this.asg.alt = init.v; this.onAssign?.({ alt: init.v }); this.squawkSet = this.sq;
    yield* this.handoff(A, 'gnd', { pre: 'readback is correct,', preJ: '復唱は正確です。' });
    this.stage = 'taxi';
    yield* this.ask([{ msg: m`${this.fac.en}, ${c}, request taxi, information ${L}.`, ja: '地上走行の許可をお願いします' }], { nag: false }); yield* this.sleep(.8);
    const Q = qnh(this.wx.dep.qnh), wrongR = rwy(dep.opp);
    yield* this.instruct(m`${c}, ${this.fac.en}, runway ${R}, taxi to holding point Alfa one, QNH ${Q}.`, `使用滑走路 ${R.t}、停止位置A1まで地上走行してください。QNH ${Q.t}`,
      [m`Runway ${R}, taxi to holding point Alfa one, QNH ${Q}, ${c}.`, `滑走路${R.t}、A1まで走行、QNH ${Q.t}`],
      [[m`Runway ${wrongR}, taxi to holding point Alfa one, QNH ${Q}, ${c}.`, `滑走路${wrongR.t}、A1まで走行、QNH ${Q.t}`], [m`Cleared for takeoff runway ${R}, ${c}.`, `滑走路${R.t}、離陸します`]]);
    this.flags.taxiOk = true; yield* this.handoff(A, 'twr'); this.stage = 'holdshort';
    yield* this.ask([{ msg: m`${this.fac.en}, ${c}, holding short of runway ${R}, ready for departure.`, ja: `滑走路${R.t}手前、離陸準備完了` }], { nag: false }); yield* this.sleep(.8);
    const wd = () => { const w = this.wx.surface(dep.ap); return wind(w.dir, w.kt); };
    if (this.rand() < .6) {
      const o = OTHERS[Math.floor(this.rand() * OTHERS.length)];
      yield* this.instruct(m`${c}, runway ${R}, line up and wait, traffic crossing downfield.`, `滑走路${R.t}に入って待機。前方で他機が横断中です`,
        [m`Runway ${R}, line up and wait, ${c}.`, `滑走路${R.t}に入って待機します`], [[m`Runway ${R}, cleared for takeoff, ${c}.`, `滑走路${R.t}、離陸します`], [m`Holding short of runway ${R}, ${c}.`, `滑走路${R.t}の手前で待機します`]]);
      this.flags.lineupOk = true; this.stage = 'lineup'; yield* this.until(() => this.lined() || !ac.onGround); yield* this.sleep(4 + this.rand() * 6);
    }
    const w = wd();
    yield* this.instruct(m`${c}, ${w}, runway ${R}, cleared for takeoff.`, `${windJ(w)}、滑走路${R.t}、離陸を許可します`, [m`Runway ${R}, cleared for takeoff, ${c}.`, `滑走路${R.t}、離陸します`],
      [[m`Runway ${R}, line up and wait, ${c}.`, `滑走路${R.t}に入って待機します`], [m`Runway ${wrongR}, cleared for takeoff, ${c}.`, `滑走路${wrongR.t}、離陸します`]], { abort: () => !ac.onGround });
    this.flags.lineupOk = this.flags.takeoffOk = true; this.stage = 'takeoff'; this.asg.hdg = dep.hdg + this.mv;
    yield* this.until(() => !ac.onGround && d.ra > (this.jet ? 900 : 600)); this.airborneAt = this.t; this.stage = 'departure';
    yield* this.handoff(A, 'dep');
    yield* this.ask([{ msg: m`${this.fac.en}, ${c}, leaving ${altv(Math.max(Math.round(d.alt / 100) * 100, 100))} for ${init}.`, ja: `${Math.round(d.alt / 100) * 100}ft通過、${jAlt(init)}へ上昇中` }]); yield* this.sleep(.7);
    yield* this.arrive();
  }
  // 滑走路上から始める短縮版 (管制なし・離陸練習)
  *quick() {
    const { c, dep, ac } = this, d = ac.d, A = dep.ap, R = rwy(dep.id), init = this.jet ? Math.max(4000, Math.ceil((A.elev + 3000) / 1000) * 1000) : Math.max(2000, Math.ceil((A.elev + 1500) / 1000) * 1000);
    this.init = this.asg.alt = init; this.asg.hdg = dep.hdg + this.mv; this.asg.t = this.t; this.fac = this.F(A, 'twr'); this.com = this.fac.f; this.flags.taxiOk = this.flags.lineupOk = true; this.onAssign?.({ alt: init, hdg: this.asg.hdg });
    if (!this.silent) {
      this.stage = 'lineup'; yield* this.sleep(2); const w0 = this.wx.surface(A), w = wind(w0.dir, w0.kt), opp = rwy(dep.opp); yield* this.ask([{ msg: m`${this.fac.en}, ${c}, runway ${R}, ready for departure.`, ja: `滑走路${R.t}、離陸準備完了` }], { nag: false }); yield* this.sleep(.8);
      yield* this.instruct(m`${c}, ${w}, runway ${R}, cleared for takeoff.`, `${windJ(w)}、滑走路${R.t}、離陸を許可します`, [m`Runway ${R}, cleared for takeoff, ${c}.`, `滑走路${R.t}、離陸します`], [[m`Runway ${R}, line up and wait, ${c}.`, `滑走路${R.t}に入って待機します`], [m`Runway ${opp}, cleared for takeoff, ${c}.`, `滑走路${opp.t}、離陸します`]], { abort: () => !ac.onGround });
    }
    this.flags.takeoffOk = true; this.stage = 'takeoff'; yield* this.until(() => !ac.onGround && d.ra > (this.jet ? 900 : 600)); this.airborneAt = this.t; this.stage = 'departure';
    if (this.course === 'takeoff') { yield* this.until(() => d.ra > (this.jet ? 1500 : 1000)); return yield* this.end(); }
    this.fac = this.F(A, 'dep'); this.com = this.fac.f; yield* this.arrive();
  }
  *end() { this.done = true; this.stage = 'done'; this.onFinish?.(); for (; ;) yield; }
  // 誘導・進入・着陸 (direct: 最終進入コース上から開始)
  *arrive(direct) {
    const { c, dst, ac } = this, d = ac.d, B = dst.ap; let first = `${this.fac.en}, radar contact.`, res;
    if (direct) { this.airborneAt = 0; this.fac = this.F(B, 'twr'); this.com = this.fac.f; this.flags.taxiOk = this.flags.lineupOk = this.flags.takeoffOk = true; this.arrival = this.apprOk = true; this.asg.alt = this.Aint; this.asg.hdg = dst.hdg + this.mv; }
    else { this.route = this.buildRoute(); this.stage = 'enroute'; }
    for (let n = 0; n < 6; n++) {
      if (!direct || n) { res = yield* this.vectors(first); first = ''; if (res === 'landed') break; }
      res = yield* this.final(n, direct && !n); if (res === 'landed') break;
      this.stage = 'goaround'; this.route = this.buildRoute(true);
    }
    // ---- 着陸後 ----
    this.stage = 'rollout'; this.flags.landed = true;
    if (this.silent || this.course === 'landing') { yield* this.until(() => d.gs < 20 && ac.onGround); return yield* this.end(); }
    yield* this.until(() => d.gs < 45 && ac.onGround); const g = this.F(B, 'gnd');
    if (this.fac.k !== 'twr') { this.fac = this.F(B, 'twr'); this.com = this.fac.f; }
    this.flags.landed = true; const dirn = this.dst.side > 0 ? 'right' : 'left', bn = dirn === 'right' ? 'left' : 'right';
    yield* this.instruct(m`${c}, turn ${dirn} next taxiway, contact Ground ${freq(g.f)}.`, `次の誘導路を${dirn === 'right' ? '右' : '左'}へ。グランド（${g.f}）に連絡してください`, [m`Turn ${dirn} next taxiway, ${freq(g.f)}, ${c}.`, `次を${dirn === 'right' ? '右' : '左'}、${g.f}`], [[m`Turn ${bn} next taxiway, ${freq(g.f)}, ${c}.`, `次を${bn === 'right' ? '右' : '左'}、${g.f}`]]);
    this.stby = g; this.tuneAt = this.t; while (this.stby) { if (this.auto && this.t - this.tuneAt > 1) this.swap(); yield; }
    const spot = num(3 + Math.floor(this.rand() * 20)); yield* this.sleep(.6);
    yield* this.ask([{ msg: m`${this.fac.en}, ${c}, runway vacated, request taxi to spot.`, ja: '滑走路を離脱、スポットまでの走行許可をお願いします' }], { nag: false });
    yield* this.instruct(m`${c}, ${this.fac.en}, taxi to spot ${spot} via Alfa.`, `誘導路A経由で${spot.t}番スポットへ`, [m`Taxi to spot ${spot} via Alfa, ${c}.`, `A経由で${spot.t}番スポットへ`], [[m`Taxi to spot ${num(+spot.t + 2)} via Alfa, ${c}.`, `A経由で${+spot.t + 2}番スポットへ`]]);
    yield* this.atc(m`${c}, welcome to ${B.en}. Good day.`, `${B.ja}へようこそ。お疲れさまでした`);
    yield* this.end();
  }
  lined() { const L = this.dep.local(this.ac.pos.x, this.ac.pos.z); return Math.abs(L.l) < 12 && Math.abs(wrap180(this.dep.hdg - this.ac.d.hdg)) < 12 && this.ac.d.gs < 4; }
  // 最終進入座標系(s=手前, l=右)で誘導経路を組み立てる
  buildRoute(ga) {
    const { dst, ac } = this, S = this.Sint, L = this.jet ? 10500 : 5200, q = dst.local(ac.pos.x, ac.pos.z), pt = (s, l) => ({ ...dst.at(dst.disp - s, l), s, l });
    const straight = q.s > S + 9000 && Math.abs(q.l) < (q.s - S) * .9; let sg = Math.sign(q.l) || 1;
    if (!straight) { if (Math.abs(q.l) < 5000 && this.sideOf) sg = this.sideOf; if (ga && this.sideOf) sg = this.sideOf; }
    const gate = pt(S + (this.jet ? 8500 : 5000), sg * (this.jet ? 3600 : 1900)), r = [];
    if (!straight) {
      if (q.s < S - 3000) r.push(pt(clamp(q.s + (Math.abs(q.l) > L * .6 ? 6000 : 3000), -6000, S), sg * L));
      r.push(pt(S + (this.jet ? 12000 : 8000), sg * L));
    } else if (q.s > S + 45000) r.push(pt(S + 26000, sg * 9000));
    r.push(gate); this.sg = sg; this.wp = 0; return r;
  }
  distToGo() { const { ac, route, wp } = this; if (!route) return 1e9; let x = ac.pos.x, z = ac.pos.z, D = 0; for (let i = wp; i < route.length; i++) { D += Math.hypot(route[i].x - x, route[i].z - z); x = route[i].x; z = route[i].z; } return D + (this.jet ? 8500 : 4500); }
  minSafe() { const { ac, route, wp } = this; let h = this.mva(ac.pos.x, ac.pos.z); const p = route?.[wp]; if (p) { const D = Math.hypot(p.x - ac.pos.x, p.z - ac.pos.z), n = Math.min(Math.ceil(D / 2500), 9); for (let i = 1; i <= n; i++) { const t = Math.min(1, i * 2500 / Math.max(D, 1)); h = Math.max(h, this.mva(ac.pos.x + (p.x - ac.pos.x) * t, ac.pos.z + (p.z - ac.pos.z) * t)); } } return Math.ceil((h / FT + 1000) / 1000) * 1000; }
  wantAlt() {
    const D = this.distToGo() / NM, A = this.Aint, ideal = A + Math.max(0, D - (this.jet ? 5 : 2)) * (this.jet ? 290 : 330), cur = this.asg.alt, safe = this.minSafe(); let w;
    if (D > (this.cruise - A) / (this.jet ? 290 : 330) + (this.jet ? 9 : 4) && !this.descending) w = this.cruise;
    else { this.descending = true; w = D > 38 && this.jet && cur > 8000 ? 7000 : cur === 7000 && D > 27 ? 7000 : A; if (cur < w) w = cur; if (this.route.length - this.wp <= 1) w = A; }
    return Math.max(w, Math.min(safe, 12000), 0);
  }
  *vectors(lead) {
    const { ac, dst, c } = this, d = ac.d; this.descending = false; this.stage = 'enroute'; let last = -99, lastWp = -1; this.arrival = false; this.apprOk = false;
    const total = this.distToGo(), B = dst.ap; let n = 0; this.flags.vectoring = true;
    for (; ;) {
      if (ac.landing && ac.onGround) return 'landed';
      const p = this.route[this.wp], D = Math.hypot(p.x - ac.pos.x, p.z - ac.pos.z), brg = hdgTo(ac.pos.x, ac.pos.z, p.x, p.z), v = Math.max(d.gs * KT, 30), lead_r = v * v / (9.8 * Math.tan(23 / R2D)) * .9 + v * 6;
      const isLast = this.wp === this.route.length - 1, passed = Math.abs(wrap180(brg - d.trk)) > 85 && D < 7000;
      if (D < lead_r || passed) { if (isLast) { this.flags.vectoring = false; return 'cleared'; } this.wp++; last = -99; continue; }
      const togo = this.distToGo(); if (togo < 62000) this.arrival = true;
      // 管制移管
      if (this.fac.k === 'dep' && (total - togo > total * .4 || togo < 60000) && this.t - last > 14 && n > 0 && last > 0) {
        const far = togo > 150000; yield* this.handoff(B, far ? 'ctl' : 'app', { abort: () => ac.landing });
        yield* this.checkin(); lead = this.fac.k === 'app' ? `${this.fac.en}, roger, expect ILS runway ${rwy(dst.id).s} approach.` : `${this.fac.en}, roger.`; last = -99; continue;
      }
      if (this.fac.k === 'ctl' && togo < 105000 && this.t - last > 14) { yield* this.handoff(B, 'app'); yield* this.checkin(); lead = `${this.fac.en}, roger, expect ILS runway ${rwy(dst.id).s} approach.`; last = -99; continue; }
      if (this.fac.k === 'twr') { yield* this.handoff(B, 'app'); yield* this.checkin(true); last = -99; }
      const want = hdg(brg + this.mv), alt = this.wantAlt(), dev = Math.abs(wrap180(want.v - (this.asg.hdg ?? 999))), dt = this.t - last;
      const canTurn = d.ra > (this.jet ? 1400 : 700), nh = canTurn && (this.asg.hdg === null || dev >= (D < 14000 ? 20 : 10)) && (dt > 28 || lastWp !== this.wp), na = alt !== this.asg.alt && dt > 12, ns = this.jet && this.arrival && togo < 42000 && this.asg.spd !== 210;
      if ((nh || na || ns) && dt > 9 || lead) {
        let wrongJ = '', parts = []; const T = [], H = nh || lead && canTurn ? want : null, AL = na || lead ? altv(alt) : null, tr = H ? wrap180(H.v - this.mv - d.hdg) : 0, dirn = Math.abs(tr) < 8 ? 'fly' : tr > 0 ? 'turn right' : 'turn left', dj = dirn === 'fly' ? '針路' : tr > 0 ? '右旋回、針路' : '左旋回、針路';
        const up = AL && AL.v > d.alt + 150 ? 'climb and maintain' : AL && AL.v < d.alt - 150 ? 'descend and maintain' : 'maintain', uj = up[0] === 'c' ? '上昇して' : up[0] === 'd' ? '降下して' : '';
        const mk = (h, a) => m`${h ? { t: `${dirn} heading ${h.t}`, s: `${dirn} heading ${h.s}` } : ''}${h && a ? ', ' : ''}${a ? { t: `${up} ${a.t}`, s: `${up} ${a.s}` } : ''}${ns && (h || a) ? ', ' : ''}${ns ? { t: 'reduce speed 210', s: 'reduce speed two one zero' } : ''}`;
        const mj = (h, a) => [h && `${dj}${jHdg(h)}`, a && `${uj}${jAlt(a)}を維持`, ns && '210ノットに減速'].filter(Boolean).join('、');
        const base = mk(H, AL), wr = []; if (H) { const h2 = hdg(H.v + (this.rand() < .5 ? 30 : -30)); wr.push([m`${cap(mk(h2, AL))}, ${c}.`, mj(h2, AL)]); } if (AL) { const a2 = altv(AL.v + (AL.v > 3000 && this.rand() < .5 ? -1000 : 1000)); wr.push([m`${cap(mk(H, a2))}, ${c}.`, mj(H, a2)]); }
        const leadT = lead ? lead.replace(/runway [a-z ]+ approach/, `runway ${dst.id} approach`) : '';
        this.asg.t = this.t; if (H) this.asg.hdg = H.v; if (AL) this.asg.alt = AL.v; if (ns) this.asg.spd = 210;
        yield* this.instruct(m`${c}, ${lead ? { t: leadT, s: lead } : ''} ${lead ? cap(base) : base}.`, `${lead ? (lead.includes('radar') ? 'レーダーで捕捉。' : lead.includes('ILS') ? `了解、滑走路${dst.id}へのILS進入を予定してください。` : '了解。') : ''}${mj(H, AL)}`, [m`${cap(base)}, ${c}.`, mj(H, AL)], wr, { abort: () => ac.landing });
        this.onAssign?.({ hdg: H?.v, alt: AL?.v, spd: ns ? 210 : undefined }); this.busy = false; lead = ''; last = this.t; lastWp = this.wp; n++;
      }
      yield;
    }
  }
  *checkin(ga) { const a = this.ac.d.alt, A = altv(this.asg.alt), cur = altv(Math.max(100, Math.round(a / 100) * 100)), on = Math.abs(a - A.v) < 250; yield* this.ask([{ msg: ga ? m`${this.fac.en}, ${this.c}, going around, ${on ? '' : { t: `${cur.t} for`, s: `${cur.s} for` }} ${A}.` : on ? m`${this.fac.en}, ${this.c}, maintaining ${A}.` : m`${this.fac.en}, ${this.c}, leaving ${cur} for ${A}.`, ja: on ? `${jAlt(A)}を維持中` : `${Math.round(a / 100) * 100}ft通過、${jAlt(A)}へ` }], { abort: () => this.ac.landing }); yield* this.sleep(.6); }
  established() { const i = this.dst.ils(this.ac.pos.x, this.ac.pos.y, this.ac.pos.z); return Math.abs(i.loc) < 1.6 && Math.abs(wrap180(this.dst.hdg - this.ac.d.trk)) < 18 && i.s > 0; }
  *final(attempt, direct) {
    const { ac, dst, c } = this, d = ac.d, R = rwy(dst.id); let q = dst.local(ac.pos.x, ac.pos.z); this.stage = 'intercept'; this.arrival = true;
    const sg = Math.sign(q.l) || this.sg, ang = clamp(Math.ceil((Math.atan2(Math.abs(q.l), Math.max(q.s - this.Sint - 1500, 500)) * R2D + 4) / 10) * 10, 30, 60), H = hdg(dst.hdg + this.mv - sg * ang), A = altv(this.asg.alt), mi = Math.max(1, Math.round(q.s / NM)), tr = wrap180(H.v - this.mv - d.hdg), dirn = Math.abs(tr) < 8 ? 'fly' : tr > 0 ? 'turn right' : 'turn left', dj = dirn === 'fly' ? '針路' : tr > 0 ? '右旋回、針路' : '左旋回、針路';
    this.apprOk = true; this.asg.hdg = H.v; this.asg.t = this.t; if (this.jet) this.asg.spd = 180; const H2 = hdg(H.v + 180), sp = this.jet ? { t: ' Reduce speed 180.', s: ' Reduce speed one eight zero.' } : '';
    const early = () => ac.landing || q.s < 1500; if (direct) this.asg.hdg = dst.hdg + this.mv; else this.onAssign?.({ hdg: H.v, app: true, spd: this.jet ? 180 : undefined });
    if (!direct) yield* this.instruct(m`${c}, ${num(mi)} miles from touchdown, ${dirn} heading ${H}, maintain ${A} until established on localizer, cleared ILS runway ${R} approach.${sp}`, `接地点まで${mi}マイル。${dj}${jHdg(H)}、ローカライザーに乗るまで${jAlt(A)}を維持。滑走路${R.t}へのILS進入を許可${this.jet ? '。180ノットに減速' : ''}`,
      [m`Heading ${H}, maintain ${A} until established, cleared ILS runway ${R} approach, ${c}.`, `針路${jHdg(H)}、会合まで${jAlt(A)}維持、ILS ${R.t}進入許可`],
      [[m`Heading ${H2}, maintain ${A} until established, cleared ILS runway ${R} approach, ${c}.`, `針路${jHdg(H2)}、${jAlt(A)}維持、ILS ${R.t}進入許可`], [m`Heading ${H}, descend at our discretion, cleared to land runway ${R}, ${c}.`, `針路${jHdg(H)}、任意に降下、${R.t}に着陸します`]], { abort: early });
    let warned = false;
    while (!direct && !this.established()) {
      q = dst.local(ac.pos.x, ac.pos.z); if (ac.landing && ac.onGround) return 'landed';
      if (this.flags.ga) break;
      const through = q.l * sg < -900, late = q.s < 6000 || q.s > 60000 || Math.abs(q.l) > 14000;
      if (through && !warned) { warned = true; const h = hdg(dst.hdg + this.mv + sg * 30); this.stats.dev++; this.asg.hdg = h.v; this.onAssign?.({ hdg: h.v, app: true }); yield* this.instruct(m`${c}, you are passing through the localizer, turn ${sg > 0 ? 'right' : 'left'} heading ${h} to re-intercept.`, `ローカライザーを通り過ぎています。${sg > 0 ? '右' : '左'}旋回、針路${jHdg(h)}で再会合してください`, [m`${sg > 0 ? 'Right' : 'Left'} heading ${h} to re-intercept, ${c}.`, `${jHdg(h)}で再会合します`], [], { abort: early }); }
      if (late) { yield* this.instruct(m`${c}, approach clearance cancelled, climb and maintain ${altv(this.Aint)}, expect vectors for another approach.`, `進入許可を取り消します。${this.Aint}ftへ上昇し、再誘導に備えてください`, [m`Climb and maintain ${altv(this.Aint)}, ${c}.`, `${this.Aint}ftへ上昇します`], [], { abort: early }); this.apprOk = false; this.onAssign?.({ app: false, alt: this.Aint, hdg: this.dst.hdg + this.mv }); this.stats.dev++; return 'again'; }
      yield;
    }
    this.stage = 'final'; let landOk = false; this.flags.landOk = false;
    if (!this.flags.ga) {
      yield* this.handoff(dst.ap, 'twr', { abort: () => ac.landing }); const mm = () => Math.max(1, Math.round(dst.local(ac.pos.x, ac.pos.z).s / NM));
      if (!ac.landing) yield* this.ask([{ msg: m`${this.fac.en}, ${c}, ILS runway ${R} approach, ${num(mm())} miles.`, ja: `滑走路${R.t}へILS進入中、残り${mm()}マイル` }], { abort: () => ac.landing });
      const w = this.wx.surface(dst.ap), W = wind(w.dir, w.kt); const event = this.events && !this.silent && attempt === 0 && this.rand() < .18;
      if (dst.local(ac.pos.x, ac.pos.z).s > 9000 && this.rand() < .7 && !ac.landing) {
        yield* this.instruct(m`${c}, ${this.fac.en}, continue approach, traffic on the runway, ${W}.`, `進入を継続。先行機が滑走路上にいます。${windJ(W)}`, [m`Continue approach, ${c}.`, '進入を継続します'], [[m`Cleared to land, ${c}.`, '着陸します']], { abort: () => ac.landing });
        yield* this.until(() => ac.landing || this.flags.ga || dst.local(ac.pos.x, ac.pos.z).s < 6800);
      }
      if (!ac.landing && !this.flags.ga) { const w2 = rwy(dst.opp); this.flags.landOk = true; yield* this.instruct(m`${c}, runway ${R}, cleared to land, ${W}.`, `滑走路${R.t}、着陸を許可します。${windJ(W)}`, [m`Runway ${R}, cleared to land, ${c}.`, `滑走路${R.t}、着陸します`], [[m`Runway ${w2}, cleared to land, ${c}.`, `滑走路${w2.t}、着陸します`], [m`Continue approach, ${c}.`, '進入を継続します']], { abort: () => ac.landing }); }
      const trig = 350 + this.rand() * 300;
      while (!(ac.landing && ac.onGround) && !this.flags.ga) {
        if (event && d.ra < trig && !ac.landing) { this.flags.ga = true; this.flags.gaOrder = true; this.flags.landOk = false; yield* this.instruct(m`${c}, go around, go around. Vehicle on the runway.`, '復行してください！ 滑走路上に車両がいます', [m`Going around, ${c}.`, '復行します'], [[m`Cleared to land, ${c}.`, '着陸します']], { urgent: true, abort: () => ac.landing }); }
        const q2 = dst.local(ac.pos.x, ac.pos.z); if (q2.s < -dst.ldLen - 400 && !ac.onGround) { this.flags.ga = true; } if (this.jet ? d.vs > 900 && d.ra < 2500 && d.ra > 40 && q2.s < 9000 : d.vs > 500 && d.ra < 900 && d.ra > 30 && q2.s < 4000) { this._cl = (this._cl || 0) + 1; if (this._cl > 400) this.flags.ga = true; } else this._cl = 0; yield;
      }
      if (!this.flags.ga) return 'landed';
    }
    // ---- 復行 ----
    this.apprOk = false; this.stage = 'goaround'; const A2 = altv(this.Aint), H3 = hdg(dst.hdg + this.mv);
    this.asg.hdg = H3.v; this.asg.alt = A2.v; this.asg.t = this.t; this.asg.spd = null; this.onAssign?.({ hdg: H3.v, alt: A2.v, app: false, ga: true });
    if (!this.flags.gaOrder) yield* this.ask([{ msg: m`${this.fac.en}, ${c}, going around.`, ja: '復行します' }], { abort: () => ac.landing });
    yield* this.instruct(m`${c}, roger, fly runway heading, climb and maintain ${A2}.`, `了解。滑走路方位で${jAlt(A2)}まで上昇してください`, [m`Runway heading, climb and maintain ${A2}, ${c}.`, `滑走路方位、${jAlt(A2)}まで上昇します`], [], { abort: () => ac.landing && ac.onGround });
    this.flags.ga = this.flags.gaOrder = false; ac.landing = null; yield* this.until(() => d.ra > 900 || ac.onGround); return 'again';
  }
  // ---- 監視 ----
  viol(k, ja) { this.stats.viol.push(ja); this.onViolation?.(ja); }
  *monitor() {
    const { ac, dep, c } = this, d = ac.d; let inc = false, to = false, altBad = 0, hdgBad = 0, low = 0, land = false, lastA = 0;
    for (; ;) {
      yield; if (this.talk || this.silent) continue;
      if (ac.onGround && !ac.landing) {
        const L = dep.local(ac.pos.x, ac.pos.z), on = Math.abs(L.l) < dep.width / 2 + 6 && L.along > -80;
        if (on && !this.flags.lineupOk && !inc) { inc = true; this.viol('inc', '許可なく滑走路に進入'); yield* this.tx('atc', m`${c}, hold position! You are not cleared to enter the runway.`, '停止してください！ 滑走路への進入は許可されていません', { urgent: true, name: this.F(dep.ap, 'twr').en }); }
        if (on && d.gs > 60 && !this.flags.takeoffOk && !to) { to = true; this.viol('to', '許可なく離陸滑走を開始'); yield* this.tx('atc', m`${c}, stop immediately! You are not cleared for takeoff.`, '直ちに停止！ 離陸は許可されていません', { urgent: true }); }
        continue;
      }
      if (ac.landing && !land && ac.onGround) { land = true; if (!this.flags.landOk) this.viol('ld', '着陸許可なしで着陸'); }
      if (ac.landing || this.options) { altBad = hdgBad = 0; continue; }
      const el = this.t - (this.asg.t || 0);
      if (this.asg.alt && this.stage !== 'final' && this.stage !== 'intercept' && this.stage !== 'goaround' && el > 20) {
        const e = this.asg.alt - d.alt; if (Math.abs(e) < 200) this.capt = this.asg.alt;
        const bust = this.capt === this.asg.alt && Math.abs(e) > 350, lazy = this.capt !== this.asg.alt && el > 50 && Math.abs(e) > 400 && d.vs * Math.sign(e) < 150;
        altBad = bust || lazy ? altBad + 1 : 0; if (altBad > 600 && this.t - lastA > 40) { altBad = 0; lastA = this.t; this.stats.dev++; this.viol('alt', '指示高度からの逸脱'); const A = altv(this.asg.alt); yield* this.tx('atc', m`${c}, check altitude. ${bust ? 'Maintain' : e > 0 ? 'Climb and maintain' : 'Descend and maintain'} ${A}.`, `高度を確認してください。${jAlt(A)}です`); }
      }
      if (this.asg.hdg !== null && this.flags.vectoring && el > 35) { hdgBad = Math.abs(wrap180(this.asg.hdg - this.mv - d.hdg)) > 28 ? hdgBad + 1 : 0; if (hdgBad > 900) { hdgBad = 0; this.stats.dev++; this.viol('hdg', '指示針路からの逸脱'); const H = hdg(this.asg.hdg); yield* this.tx('atc', m`${c}, confirm heading ${H}?`, `針路${jHdg(H)}を確認してください`); this.asg.t = this.t; } }
      if (this.stage === 'final' || this.stage === 'intercept') { const i = this.dst.ils(ac.pos.x, ac.pos.y, ac.pos.z); low = i.gs < -1.1 && d.ra < 1300 && i.s > 3000 ? low + 1 : 0; if (low > 200 && this.t - lastA > 30) { low = 0; lastA = this.t; this.viol('low', '進入経路より低すぎる'); yield* this.tx('atc', m`${c}, low altitude alert, check your altitude immediately.`, '低高度警報！ 直ちに高度を確認してください', { urgent: true }); } }
    }
  }
  request(k) { if (this.req.length < 2) this.req.push(k); }
  available() {
    const r = []; if (this.done || this.ac.crashed) return r; const air = !this.ac.onGround; if (this.lastAtc) r.push(['again', 'もう一度言ってください', 'Say again']);
    r.push(['check', '無線の感度を確認', 'Radio check']); if (air || this.stage !== 'done') r.push(['wx', '目的地の気象を確認', 'Request weather']);
    if (this.flags.vectoring && !this.descending) r.push(['higher', '1,000ft高い高度を要求', 'Request higher'], ['lower', '1,000ft低い高度を要求', 'Request lower']);
    if (this.stage === 'final' && !this.flags.ga) r.push(['ga', '復行する', 'Going around']);
    if (this.flags.vectoring && !this.emg) r.push(['mayday', '緊急事態を宣言', 'Declare emergency']); return r;
  }
  *side() {
    const { c, ac } = this; let tr = false;
    for (; ;) {
      yield; if (this.options || this.talk || this.stby || this.silent) continue;
      if (this.flags.vectoring && !tr && this.airborneAt && this.t - this.airborneAt > 110 && this.idle > 7 && ac.d.ra > 2000) {
        tr = true; const T = this.onTraffic?.() || null; if (T) { const L = T.type || 'Boeing 737'; const dirs = ['northbound', 'eastbound', 'southbound', 'westbound'], dj = ['北', '東', '南', '西'], di = Math.round(T.hdg / 90) % 4; this.stats.ok += 0;
          yield* this.atc(m`${c}, traffic ${plain(T.clock)} o'clock, ${num(T.nm)} miles, ${dirs[di]}, ${L}, ${altv(T.alt)}.`, `他機情報：${T.clock}時方向、${T.nm}マイル、${dj[di]}行き、${T.alt.toLocaleString()}ft`);
          const r = yield* this.ask([{ msg: m`Looking out, ${c}.`, ja: '探しています' }, { msg: m`Traffic in sight, ${c}.`, ja: '視認しました' }]); if (r === 1) yield* this.atc(m`${c}, roger, maintain visual separation.`, '了解。目視間隔を維持してください'); }
      }
      const k = this.req.shift(); if (!k) continue; const say = (a, b) => this.atc(a, b);
      if (k === 'again' && this.lastAtc) { const l = this.lastAtc; yield* this.tx('me', m`${c}, say again.`, 'もう一度お願いします'); yield* this.atc(...l); }
      if (k === 'check') { yield* this.tx('me', m`${this.fac.en}, ${c}, radio check.`, '感度いかがですか'); yield* say(m`${c}, ${this.fac.en}, read you five by five.`, '感度良好です'); }
      if (k === 'wx') { const w = this.wx.surface(this.dst.ap), W = wind(w.dir, w.kt), Q = qnh(this.wx.dst.qnh); yield* this.tx('me', m`${this.fac.en}, ${c}, request ${this.dst.ap.en} weather.`, `${this.dst.ap.ja}の気象をお願いします`); yield* say(m`${c}, ${this.dst.ap.en} ${W}, ${this.wx.visT}, ${this.wx.skyT}, QNH ${Q}.`, `${this.dst.ap.ja}：${windJ(W)}、${this.wx.visJ}、${this.wx.skyJ}、QNH ${Q.t}`); }
      if (k === 'higher' || k === 'lower') {
        const a = altv(this.asg.alt + (k === 'higher' ? 1000 : -1000)); yield* this.tx('me', m`${this.fac.en}, ${c}, request ${a}.`, `${jAlt(a)}を要求します`);
        if (a.v >= this.minSafe() && a.v >= this.Aint && a.v <= (this.jet ? 24000 : 9000)) { this.cruise = this.asg.alt = a.v; this.asg.t = this.t; this.onAssign?.({ alt: a.v }); const up = k === 'higher' ? 'climb' : 'descend'; yield* this.instruct(m`${c}, approved, ${up} and maintain ${a}.`, `承認します。${jAlt(a)}を維持してください`, [m`${up[0].toUpperCase() + up.slice(1)} and maintain ${a}, ${c}.`, `${jAlt(a)}を維持します`]); }
        else yield* say(m`${c}, unable due to ${k === 'lower' ? 'terrain' : 'traffic'}, maintain ${altv(this.asg.alt)}.`, `${k === 'lower' ? '地形' : '他機'}のため承認できません。現在の高度を維持してください`);
      }
      if (k === 'ga') { this.flags.ga = true; }
      if (k === 'mayday') { this.emg = true; yield* this.tx('me', m`Mayday, mayday, mayday, ${c}, declaring an emergency, request priority landing at ${this.dst.ap.en}.`, `メーデー、メーデー、メーデー。緊急事態を宣言、${this.dst.ap.ja}への優先着陸を要求します`); yield* say(m`${c}, roger mayday, you are number one. Emergency equipment is standing by. Expect vectors ILS runway ${rwy(this.dst.id)}.`, `メーデー了解。最優先で誘導します。消防隊が待機中です`); }
    }
  }
  *chatter() {
    let next = 25 + this.rand() * 25;
    for (; ;) {
      yield; if (this.silent || this.idle < next || this.options || this.talk || this.stby || this.stage === 'final' || this.quiet) continue; next = 22 + this.rand() * 45;
      const o = OTHERS[Math.floor(this.rand() * OTHERS.length)], k = this.fac.k, h = hdg(this.rand() * 360), a = altv((3 + Math.floor(this.rand() * 9)) * 1000), R = rwy((this.arrival ? this.dst : this.dep).id), s = num(2 + Math.floor(this.rand() * 30)); let A, B, ja, jb;
      if (k === 'gnd') { A = m`${o}, taxi to spot ${s} via Bravo.`; B = m`Spot ${s} via Bravo, ${o}.`; ja = `他機：B経由で${s.t}番スポットへ`; jb = '他機：復唱'; }
      else if (k === 'dlv') { A = m`${o}, readback is correct, monitor Ground.`; B = m`Monitor Ground, ${o}.`; ja = '他機：復唱は正確です'; jb = '他機：グランドをモニターします'; }
      else if (k === 'twr') { A = m`${o}, turn left Alfa four, contact Ground.`; B = m`Left Alfa four, ${o}.`; ja = '他機：A4を左へ'; jb = '他機：復唱'; }
      else if (this.rand() < .5) { A = m`${o}, turn right heading ${h}, vectors for spacing.`; B = m`Right heading ${h}, ${o}.`; ja = `他機：間隔設定のため右旋回、針路${jHdg(h)}`; jb = '他機：復唱'; }
      else { A = m`${o}, climb and maintain ${a}.`; B = m`Climb and maintain ${a}, ${o}.`; ja = `他機：${jAlt(a)}へ上昇`; jb = '他機：復唱'; }
      yield* this.tx('atc', A, ja, { name: this.fac.en }); if (!this.options) yield* this.tx('other', B, jb, { name: o.t, key: o.t });
    }
  }
}
const windJ = w => { const x = /wind (\d+) at (\d+)/.exec(w.t); return x ? `風 ${x[1]}度 ${x[2]}ノット` : '風は静穏'; };
const cap = x => ({ t: x.t[0].toUpperCase() + x.t.slice(1), s: x.s });
