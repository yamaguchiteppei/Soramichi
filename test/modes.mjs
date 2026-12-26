// 管制なし・離陸練習・着陸練習の自動テスト
import { Session } from '../src/sim/session.js';
let bad = 0; const run = o => {
  const s = new Session({ autoRadio: true, events: true, ...o }); const g = (x, z) => { let b = 1e12, h = 0; for (const r of [s.dep, s.dst]) { const L = r.local(x, z), D = Math.hypot(L.l, Math.max(-L.along, L.along - r.len, 0)); if (D < b) { b = D; h = r.elevAt(L.along); } } return { h, water: false }; }; s.ground = s.env.ground = g; s.placeStart(); s.copilot.on = true; let n = 0, fin = 0; s.atc.onLog = () => n++; s.atc.onFinish = () => fin++;
  const fps = o.fps || 60; while (s.time < 4500 && !s.ac.crashed && !s.atc.done) s.step(1 / fps); const l = s.ac.landing, q = l && s.dst.local(l.x, l.z), ok = s.atc.done && fin === 1 && (!o.silent || n === 0); if (!ok) bad++; console.log(ok ? 'OK ' : 'NG ', o.course || 'full', o.silent ? '無線なし' : '無線あり', o.gap || '', o.from, o.to, o.aircraft, o.weather, `${(s.time / 60).toFixed(1)}分`, s.ac.crashed || '', l ? `vs${l.vs.toFixed(0)} s${(-q.s).toFixed(0)} l${q.l.toFixed(1)}` : '', `roll ${s.roll.maxL.toFixed(1)}m ${s.roll.vlof.toFixed(0)}kt p${s.roll.pitch.toFixed(0)} b${s.roll.bank.toFixed(0)}`, '交信', n);
};
let i = 0; const W = ['clear', 'fair', 'cloudy', 'rain'];
for (const aircraft of ['jet', 'prop']) for (const silent of [true, false]) for (const [from, to] of [['RJBE', 'RJBE'], ['RJTT', 'RJTT'], ['RJOA', 'RJOA'], ['ROAH', 'ROAH']]) { run({ course: 'takeoff', silent, from, to, aircraft, weather: W[i % 4], seed: i++ }); for (const gap of ['far', 'near']) run({ course: 'landing', gap, silent, from, to, aircraft, weather: W[i % 4], seed: i++ }); }
for (const aircraft of ['jet', 'prop']) for (const [from, to] of [['RJBB', 'RJBE'], ['RJNS', 'RJNS'], ['RJFK', 'RJFT']]) run({ silent: true, from, to, aircraft, weather: W[i % 4], seed: i++, fps: 144 });
console.log('失敗', bad);
