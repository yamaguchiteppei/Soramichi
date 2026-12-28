// 音声認識の結果と、画面に出ている応答候補の照合。発音のゆれ・聞き落とし・複数の認識候補に対応する
const D = { zero: 0, oh: 0, one: 1, two: 2, tree: 3, three: 3, four: 4, fower: 4, five: 5, fife: 5, six: 6, seven: 7, eight: 8, nine: 9, niner: 9 };
const NEAR = { o: 0, won: 1, wan: 1, to: 2, too: 2, for: 4, fore: 4, ate: 8, sex: 6, sics: 6, nein: 9, fight: 5 }; // 数字の隣にあるときだけ数字とみなす
const TEN = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const STOP = new Set(['a', 'an', 'the', 'and', 'of', 'at', 'on', 'in', 'is', 'it', 'decimal', 'point', 'degrees', 'degree', 'feet', 'knots', 'please', 'uh', 'um', 'to', 'for', 'our', 'via', 'until']);
const isN = t => t && t.n !== undefined;
// 英文 → 数字のかたまり {n:'120'} と単語 {w:'cleared'} の並び
export function tokens(s) {
  s = ' ' + s.toLowerCase().replace(/(\d)[,](\d{3})/g, '$1$2').replace(/(\d)\.(\d)/g, '$1$2').replace(/\b(\d+)([lrc])\b/g, (_, a, b) => `${a} ${{ l: 'left', r: 'right', c: 'center' }[b]}`).replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2').replace(/take[ -]off/g, 'takeoff').replace(/line[ -]?up/g, 'lineup').replace(/air ?speed/g, 'speed').replace(/\ball right\b/g, 'right').replace(/write/g, 'right').replace(/[^a-z0-9 ]/g, ' ') + ' ';
  const W = s.split(/\s+/).filter(Boolean), num = w => /^\d+$/.test(w) || w in D || w in TEN, out = []; let v = null;
  const add = x => { out.push({ n: x }); v = null; };
  W.forEach((w, i) => {
    let x = /^\d+$/.test(w) ? w : w in D ? String(D[w]) : null; const p = W[i - 1], q = W[i + 1];
    if (x === null && w in NEAR && (p && num(p) && (!q || num(q) || q in NEAR) || q && num(q) && p && (num(p) || p in NEAR))) x = String(NEAR[w]);
    if (x === null && w in TEN) { const t = TEN[w]; x = t >= 20 && q in D && D[q] ? String(t / 10) : String(t); }
    if (x !== null) return add(x);
    if ((w === 'thousand' || w === 'hundred') && isN(out[out.length - 1])) { const m = w === 'thousand' ? 1000 : 100, L = out.pop(); let a = +L.n * m, k = out[out.length - 1]; if (w === 'hundred' && k?.th) { out.pop(); out.push({ n: String(+k.n + a) }); } else out.push({ n: String(a), th: m === 1000 }); return; }
    if ((w === 'decimal' || w === 'point' || w === 'and') && isN(out[out.length - 1])) return; if (w && !STOP.has(w)) out.push({ w });
  });
  const r = []; for (const t of out) { const l = r[r.length - 1]; if (isN(t) && isN(l) && !l.th && !t.th) l.n += t.n; else r.push({ ...t }); } return r;
}
// 日本語なまり・誤認識に寄せた音のキー (l/r、b/v、th/s、c/k などを同一視)
const key = w => w.replace(/ph/g, 'f').replace(/th/g, 's').replace(/ck|c(?![ei])|q/g, 'k').replace(/c/g, 's').replace(/l/g, 'r').replace(/v/g, 'b').replace(/z/g, 's').replace(/y/g, 'i').replace(/[aeiou]+/g, 'a').replace(/(.)\1+/g, '$1');
const lev = (a, b) => { let p = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; };
const sim = (a, b) => { if (a === b) return 1; const n = Math.max(a.length, b.length), x = 1 - lev(a, b) / n, A = key(a), B = key(b), y = (1 - lev(A, B) / Math.max(A.length, B.length)) * .92; const s = Math.max(x, y); return s < .6 ? 0 : s; };
const lcs = (a, b) => { let p = new Array(b.length + 1).fill(0); for (const x of a) { const q = [0]; for (let j = 0; j < b.length; j++) q.push(x === b[j] ? p[j] + 1 : Math.max(p[j + 1], q[j])); p = q; } return p[b.length]; };
const numHit = (n, S) => { let h = 0; for (const s of S) { if (s === n || n.length > 1 && s.includes(n)) return 1; const z = x => x.replace(/^0+|0+$/g, ''); if (z(s) && z(s) === z(n)) h = Math.max(h, .85); h = Math.max(h, n.length > 1 ? (lcs(n, s) / Math.max(n.length, Math.min(s.length, n.length + 2))) ** 3 * .8 : 0); } return h; };
const FW = '０１２３４５６７８９';
const jnorm = s => { s = s.toLowerCase().replace(/[０-９]/g, c => FW.indexOf(c)).replace(/(\d),(\d)/g, '$1$2').replace(/(\d)[.点](\d)/g, '$1$2').replace(/ゼロ|まる|マル/g, '0').replace(/いち番/g, '1番').replace(/〇/g, '0'); s = s.replace(/[一二三四五六七八九](?=[0-9一二三四五六七八九千百度番ノフ])|(?<=[0-9])[一二三四五六七八九]/g, c => '一二三四五六七八九'.indexOf(c) + 1).replace(/(\d)千(\d)百/g, '$1$200').replace(/(\d)千/g, '$1000').replace(/(\d)百/g, '$100').replace(/(\d)\s+(?=\d)/g, '$1'); return s.replace(/フィート|ノット|ft/g, '').replace(/ライト|右側/g, 'r').replace(/レフト|左側/g, 'l').replace(/[\s、。,.（）()]/g, ''); };
const SYN = [[/着陸(を)?(許可|支障なし)/g, '着陸します'], [/離陸(を)?(許可|支障なし)/g, '離陸します'], [/ランウェイ/g, '滑走路'], [/進路|方位/g, '針路'], [/周波数/g, ''], [/リクエスト/g, 'お願いします'], [/もう一回|もういちど|繰り返して/g, 'もう一度']];
const jset = s => { s = jnorm(s); for (const [a, b] of SYN) s = s.replace(a, b); const N = s.match(/\d+/g) || [], t = s.replace(/\d+/g, '#'), B = new Set(); for (let i = 0; i < t.length - 1; i++) { const g = t.slice(i, i + 2); if (!/[#]/.test(g)) B.add(g); } return { N, B }; };
// 「2番」「number two」のように番号だけを言った場合
const NUM = { one: 1, won: 1, two: 2, to: 2, too: 2, three: 3, tree: 3, four: 4, for: 4, いち: 1, に: 2, さん: 3, よん: 4, 一: 1, 二: 2, 三: 3, 四: 4 };
const byNo = (t, n) => { t = t.toLowerCase().replace(/[.,!。、]/g, '').trim(); const m = /^(?:number|option|select|choice|no)\s+(\d|\w+)$/.exec(t) || /^(\d|いち|に|さん|よん|[一二三四])\s*番?(?:です|目|を?選択)?$/.exec(t); if (!m) return -1; const k = /^\d$/.test(m[1]) ? +m[1] : NUM[m[1]] || 0; return k >= 1 && k <= n ? k - 1 : -1; };
// texts: 認識候補 (確からしい順)。戻り値: { o, s } 決定 / { amb } 似た候補が残り決められない / null
export function match(texts, options, lang = 'en') {
  texts = (Array.isArray(texts) ? texts : [texts]).map(t => t.trim()).filter(Boolean); if (!texts.length || !options.length) return null;
  for (const t of texts) { const k = byNo(t, options.length); if (k >= 0) return { o: options[k], s: 1 }; }
  const ja = lang === 'ja', P = options.map(o => { if (ja) { const j = jset(o.ja); return [...j.N.map(n => ({ n })), ...[...j.B].map(b => ({ b }))]; } return tokens(o.msg.s); }), id = t => t.n ?? t.w ?? t.b, cnt = {};
  for (const p of P) for (const k of new Set(p.map(id))) cnt[k] = (cnt[k] || 0) + 1;
  const w = t => (isN(t) ? 2 : t.b ? .5 : t.w === 'aozora' ? .5 : 1) * (options.length > 1 && cnt[id(t)] === options.length ? .35 : 1);
  let best = null, all = options.map(o => ({ o, s: 0 }));
  texts.forEach((t, r) => {
    let S, N, hit; if (ja) { const j = jset(t); N = j.N; hit = x => j.B.has(x.b) ? 1 : 0; S = j.B.size; } else { const T = tokens(t); N = T.filter(isN).map(x => x.n); const W = T.filter(x => !isN(x)).map(x => x.w), J = W.slice(1).map((x, i) => W[i] + x); hit = x => Math.max(0, ...W.map(y => sim(x.w, y)), ...J.map(y => sim(x.w, y) * .95)); S = W.length; }
    P.forEach((p, i) => { let a = 0, b = 0; for (const x of p) { const k = w(x); b += k; a += k * (isN(x) ? numHit(x.n, N) : hit(x)); }
      const own = p.filter(isN).map(x => x.n), bad = N.filter(n => n.length > 1 && !own.some(m => m.includes(n) || n.includes(m) && m.length > 1)).length; const s = a / Math.max(.1, b) - Math.min(.3, bad * .15) - r * .02; if (s > all[i].s) all[i].s = s; });
  });
  const q = [...all].sort((a, b) => b.s - a.s); best = q[0]; const min = options.length === 1 ? .22 : .34; if (best.s < min) return null; if (q[1] && best.s - q[1].s < .05) return { amb: q.filter(x => best.s - x.s < .05).map(x => x.o) }; return best;
}
