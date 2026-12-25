// Web Speech API: 管制官/パイロットの音声合成と、復唱の音声認識
const W2N = { zero: 0, oh: 0, one: 1, won: 1, two: 2, to: 2, too: 2, tree: 3, three: 3, four: 4, for: 4, fower: 4, five: 5, fife: 5, six: 6, seven: 7, eight: 8, ate: 8, nine: 9, niner: 9 };
export class Voice {
  constructor(sound) { this.snd = sound; this.enabled = true; this.pilot = true; this.syn = window.speechSynthesis; this.v = []; const f = () => { const all = this.syn?.getVoices() || []; this.v = all.filter(v => /^en/i.test(v.lang)); const pref = this.v.filter(v => !/novelty|albert|bells|boing|bubbles|cellos|zarvox|trinoids|whisper|jester|organ|superstar|wobble|bad news|good news|bahh|fred|junior|kathy|ralph/i.test(v.name)); if (pref.length) this.v = pref; }; f(); if (this.syn) this.syn.onvoiceschanged = f; const R = window.SpeechRecognition || window.webkitSpeechRecognition; this.canListen = !!R; this.R = R; this.cur = null; }
  available() { return !!(this.syn && this.v.length); }
  speak({ who, say, key, urgent }, end) {
    this.snd.squelch(true); const fin = () => { if (!fin.d) { fin.d = 1; this.snd.squelch(false); end?.(); } }; if (!this.enabled || !this.available() || who === 'me' && !this.pilot) { setTimeout(() => this.snd.squelch(false), Math.min(9000, 900 + say.split(' ').length * 340)); return false; }
    let h = 0; for (const c of key || '') h = h * 31 + c.charCodeAt(0) >>> 0; if (this.syn.speaking || this.syn.pending) this.syn.cancel(); const u = new SpeechSynthesisUtterance(say.replace(/niner/g, 'niner').replace(/ILS/g, 'I L S').replace(/QNH/g, 'Q N H')); u.lang = 'en-US'; u.voice = who === 'me' ? this.v[0] : this.v[(1 + h % Math.max(1, this.v.length - 1)) % this.v.length]; u.rate = urgent ? 1.25 : who === 'me' ? 1.12 : 1.08 + (h % 7) * .02; u.pitch = who === 'me' ? 1 : .82 + (h % 9) * .05; u.volume = 1; u.onend = u.onerror = fin; this.cur = u; this.syn.speak(u); return true;
  }
  call(t) { if (!this.enabled || !this.available()) return; if (this.syn.speaking) return; const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.voice = this.v[0]; u.rate = 1.25; u.pitch = .7; this.syn.speak(u); }
  stop() { try { this.syn?.cancel(); } catch { } }
  listen(onText, onEnd) { if (!this.R || this.rec) return false; const r = this.rec = new this.R(); r.lang = 'en-US'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 3; let best = ''; r.onresult = e => { best = ''; for (const q of e.results) best += ' ' + q[0].transcript; onText(best.trim()); }; const fin = err => { if (this.rec !== r) return; this.rec = null; onEnd(best.trim(), err); }; r.onerror = e => fin(e.error); r.onend = () => fin(); try { r.start(); } catch { this.rec = null; return false; } this.snd.squelch(true); return true; }
  release() { this.snd.squelch(false); try { this.rec?.stop(); } catch { } }
}
export const norm = s => { let t = s.toLowerCase().replace(/[^a-z0-9. ]/g, ' ').replace(/(\d)[.,](\d)/g, '$1$2').split(/\s+/).filter(Boolean).flatMap(w => /^\d+$/.test(w) ? w.split('') : w in W2N ? [String(W2N[w])] : w === 'decimal' || w === 'point' || w === 'and' || w === 'the' ? [] : [w]); const o = []; for (const w of t) { if (w === 'thousand') o.push('0', '0', '0'); else if (w === 'hundred') o.push('0', '0'); else o.push(w); } return o; };
// 認識文と選択肢の一致度 (数字は順序つき、単語は集合で比較)
export function match(text, options) {
  const T = norm(text), n = T.filter(w => /\d/.test(w)).join(''), W = new Set(T.filter(w => !/\d/.test(w))); let best = null;
  const lcs = (a, b) => { let p = new Array(b.length + 1).fill(0); for (const x of a) { const q = [0]; for (let j = 0; j < b.length; j++) q.push(x === b[j] ? p[j] + 1 : Math.max(p[j + 1], q[j])); p = q; } return p[b.length]; };
  for (const o of options) { const O = norm(o.msg.s), m = O.filter(w => /\d/.test(w)).join(''), U = [...new Set(O.filter(w => !/\d/.test(w)))]; const ws = U.length ? U.filter(w => W.has(w)).length / U.length : 0, ns = m.length ? 2 * lcs(n, m) / Math.max(1, n.length + m.length) : ws; const s = ns * .62 + ws * .38; if (!best || s > best.s) best = { o, s }; } return best && best.s > .34 ? best : null;
}
