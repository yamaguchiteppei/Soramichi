import { Session } from '../src/sim/session.js';
const run = (from, to, aircraft, weather, seed, opt = {}) => {
  const s = new Session({ from, to, aircraft, weather, seed, autoRadio: true, events: opt.events });
  { const g = (x, z) => { let b = 1e12, h = 0; for (const r of [s.dep, s.dst]) { const L = r.local(x, z), D = Math.hypot(L.l, Math.max(-L.along, L.along - r.len, 0)); if (D < b) { b = D; h = r.elevAt(L.along); } } return { h, water: false }; }; s.ground = s.env.ground = g; s.placeStart(); }
  s.copilot.on = true; let last = 0; const log = [];
  s.atc.onLog = e => { log.push(e); if (opt.v) console.log(`${(s.time / 60).toFixed(1)}m [${e.name}] ${e.text}  |${e.ja}`); };
  while (s.time < 4800 && !s.ac.crashed && !s.atc.done) {
    s.step(1 / 30); const d = s.ac.d;
    if (opt.v && s.time - last > 15) { last = s.time; const L = s.dst.ils(s.ac.pos.x, s.ac.pos.y, s.ac.pos.z); console.log(`   t${s.time.toFixed(0)} ias${d.ias.toFixed(0)} alt${d.alt.toFixed(0)} vs${d.vs.toFixed(0)} hdg${(d.hdg + s.mv).toFixed(0)} p${d.pitch.toFixed(1)} r${d.roll.toFixed(0)} a${d.alpha.toFixed(1)} thr${s.ac.throttle.toFixed(2)} f${s.ac.flapIdx} g${s.ac.gear.toFixed(0)} ${s.ap.on ? s.ap.lat + '/' + s.ap.vert : '-'} s${(L.s / 1000).toFixed(1)} l${(L.l / 1000).toFixed(2)} gs${L.gs.toFixed(2)} wp${s.atc.wp} ${s.atc.stage}`); }
    if (opt.skip && s.canSkip() && s.time > 200) { s.skip(); opt.skip = false; if (opt.v) console.log('SKIP'); }
  }
  const l = s.ac.landing, q = l && s.dst.local(l.x, l.z);
  console.log(from, to, aircraft, weather, seed, s.ac.crashed || (s.atc.done ? 'OK' : 'TIMEOUT ' + s.atc.stage), `${(s.time / 60).toFixed(1)}min`, l ? `td vs${l.vs.toFixed(0)} s${(-q.s).toFixed(0)} l${q.l.toFixed(1)} pitch${l.pitch.toFixed(1)} ias${l.ias.toFixed(0)} b${s.ac.bounces}` : '', 'viol', s.atc.stats.viol.join('/'), 'n', log.length);
};
const a = process.argv.slice(2);
if (a[0] === 'all') { const R = [['RJBB','RJBE'],['RJTT','RJAA'],['RJBE','RJBE'],['RJNS','RJTT'],['RJFF','RJFR'],['RJFK','RJFT'],['RJCC','RJCH'],['RJOO','RJOT'],['ROAH','ROAH'],['RJOA','RJOM'],['RJFU','RJFO'],['RJGG','RJNS'],['RJAA','RJSS'],['RJOK','RJBB']]; let i = 0; for (const [f, t] of R) for (const ac of ['jet', 'prop']) run(f, t, ac, ['clear', 'fair', 'cloudy', 'rain'][i % 4], 100 + i++, { events: i % 3 === 0 }); }
else run(a[0], a[1], a[2] || 'jet', a[3] || 'fair', +(a[4] || 1), { v: true, skip: a[5] === 'skip', events: a[5] === 'ev' });
