// Web Speech API: 管制官/パイロットの音声合成と、復唱の音声認識
export class Voice {
  constructor(sound) { this.snd = sound; this.enabled = true; this.pilot = true; this.syn = window.speechSynthesis; this.v = []; const f = () => { const all = this.syn?.getVoices() || []; this.v = all.filter(v => /^en/i.test(v.lang)); const pref = this.v.filter(v => !/novelty|albert|bells|boing|bubbles|cellos|zarvox|trinoids|whisper|jester|organ|superstar|wobble|bad news|good news|bahh|fred|junior|kathy|ralph/i.test(v.name)); if (pref.length) this.v = pref; }; f(); if (this.syn) this.syn.onvoiceschanged = f; const R = window.SpeechRecognition || window.webkitSpeechRecognition; this.canListen = !!R; this.R = R; this.cur = null; }
  available() { return !!(this.syn && this.v.length); }
  speak({ who, say, key, urgent }, end) {
    this.snd.squelch(true); const fin = () => { if (!fin.d) { fin.d = 1; this.snd.squelch(false); end?.(); } }; if (!this.enabled || !this.available() || who === 'me' && !this.pilot) { setTimeout(() => this.snd.squelch(false), Math.min(9000, 900 + say.split(' ').length * 340)); return false; }
    let h = 0; for (const c of key || '') h = h * 31 + c.charCodeAt(0) >>> 0; if (this.syn.speaking || this.syn.pending) this.syn.cancel(); const u = new SpeechSynthesisUtterance(say.replace(/niner/g, 'niner').replace(/ILS/g, 'I L S').replace(/QNH/g, 'Q N H')); u.lang = 'en-US'; u.voice = who === 'me' ? this.v[0] : this.v[(1 + h % Math.max(1, this.v.length - 1)) % this.v.length]; u.rate = urgent ? 1.25 : who === 'me' ? 1.12 : 1.08 + (h % 7) * .02; u.pitch = who === 'me' ? 1 : .82 + (h % 9) * .05; u.volume = 1; u.onend = u.onerror = fin; this.cur = u; this.syn.speak(u); return true;
  }
  call(t) { if (!this.enabled || !this.available()) return; if (this.syn.speaking) return; const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.voice = this.v[0]; u.rate = 1.25; u.pitch = .7; this.syn.speak(u); }
  stop() { try { this.syn?.cancel(); } catch { } }
  // 押している間 (短押しなら話し終わるまで) 聞き取る。onEnd(texts, err): texts は認識候補を確からしい順に並べたもの
  listen({ lang, onReady, onText }, onEnd) {
    if (!this.R || this.rec) return false; const me = this.rec = { held: true, free: false, texts: [], tries: 0 }; let quiet, dead;
    const fin = err => { if (this.rec !== me) return; clearTimeout(quiet); clearTimeout(dead); this.rec = null; try { me.r.abort(); } catch { } onEnd(me.texts, err); };
    me.stop = (ms = 0) => { if (me.stopping) return; me.stopping = true; setTimeout(() => { if (this.rec !== me) return; try { me.r.stop(); } catch { } dead = setTimeout(() => fin(me.texts.length ? null : 'no-speech'), 2500); }, ms); };
    const go = () => {
      const r = me.r = new this.R(); r.lang = lang === 'ja' ? 'ja-JP' : 'en-US'; r.interimResults = true; r.continuous = true; r.maxAlternatives = 5; let err = null; const mine = () => this.rec === me && me.r === r;
      r.onstart = r.onaudiostart = () => mine() && !me.ready && (me.ready = true, onReady?.());
      r.onresult = e => { if (!mine()) return; const n = Math.max(...[...e.results].map(q => q.length)), t = []; for (let k = 0; k < Math.min(5, n); k++) { const x = [...e.results].map(q => (q[k] || q[0]).transcript.trim()).join(' ').trim(); if (x && !t.includes(x)) t.push(x); } if (t.length) { me.texts = t; onText(t[0]); } clearTimeout(quiet); if (me.free) quiet = setTimeout(() => me.stop(), 1400); };
      r.onerror = e => { err = e.error; if (mine() && err !== 'no-speech' && err !== 'aborted') fin(err); };
      r.onend = () => { if (!mine()) return; if (!me.texts.length && !me.stopping && (me.held || me.free) && me.tries++ < 2) { me.ready = false; try { go(); return; } catch { } } fin(me.texts.length ? null : err || 'no-speech'); }; r.start();
    };
    try { go(); } catch { this.rec = null; return false; } me.max = setTimeout(() => me.stop(), 15000); return true;
  }
  // 短く押しただけなら、離しても話し終わるまで聞き続ける。長押しなら語尾が切れないよう少し待って止める
  release(tap) { const m = this.rec; if (!m) return; m.held = false; if (tap) { m.free = true; setTimeout(() => this.rec === m && !m.texts.length && m.stop(), 7000); } else m.stop(m.texts.length ? 500 : 900); }
}
