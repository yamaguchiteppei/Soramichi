// 交信文の生成。表示用(t)と読み上げ用(s)を同時に組み立てる。
const DG = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'niner'];
const ABC = 'Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey X-ray Yankee Zulu'.split(' ');
export const phon = ch => ABC[ch.toUpperCase().charCodeAt(0) - 65];
export const digits = s => String(s).split('').map(c => /\d/.test(c) ? DG[+c] : c === '.' ? 'decimal' : /[a-z]/i.test(c) ? phon(c) : '').join(' ');
const thousand = a => { const k = Math.floor(a / 1000), h = Math.round(a % 1000 / 100); return (k ? digits(k) + ' thousand' : '') + (h ? (k ? ' ' : '') + digits(h) + ' hundred' : ''); };
const pad = (n, w) => String(Math.round(n)).padStart(w, '0');
export const hdg = h => { const v = pad((Math.round(h / 10) * 10 + 359) % 360 + 1, 3); return { t: v, s: digits(v), v: +v }; };
export const altv = a => a >= 14000 ? { t: 'flight level ' + a / 100, s: 'flight level ' + digits(a / 100), v: a } : { t: a.toLocaleString('en-US'), s: thousand(a), v: a };
export const freq = f => ({ t: String(f), s: digits(f), v: f });
export const rwy = id => ({ t: id, s: digits(id.replace(/[LRC]/, '')) + ({ L: ' left', R: ' right', C: ' center' }[id.slice(-1)] || ''), v: id });
export const num = n => ({ t: String(n), s: digits(n), v: n });
export const plain = n => ({ t: String(n), s: String(n), v: n });
export const qnh = q => ({ t: q.toFixed(2).replace('.', ''), s: digits(q.toFixed(2).replace('.', '')), v: q });
export const letter = l => ({ t: phon(l), s: phon(l), v: l });
export const wind = (d, k) => k < 2 ? { t: 'wind calm', s: 'wind calm' } : { t: `wind ${pad(d || 360, 3)} at ${k}`, s: `wind ${digits(pad(d || 360, 3))} at ${digits(k)}` };
export const m = (st, ...v) => { let t = '', s = ''; st.forEach((x, i) => { t += x; s += x; if (i < v.length) { const e = v[i]; if (e && e.t !== undefined) { t += e.t; s += e.s; } else { t += e ?? ''; s += e ?? ''; } } }); return { t: tidy(t), s: tidy(s) }; };
const tidy = x => x.replace(/\s+/g, ' ').replace(/ ,/g, ',').trim();
export const jHdg = h => String(h.v).padStart(3, '0') + '度', jAlt = a => a.v >= 14000 ? `FL${a.v / 100}` : a.v.toLocaleString() + 'ft';
