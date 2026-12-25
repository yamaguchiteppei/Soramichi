// ワーカープールとリクエスト優先度つきキュー
import WORKER from 'worker:./worker.js';
export class Pool {
  constructor(n) { const url = URL.createObjectURL(new Blob([WORKER], { type: 'text/javascript' })); this.w = []; this.id = 0; this.cb = new Map(); this.q = []; this.active = 0; this.max = n * 4; this.stats = { ok: 0, err: 0 }; for (let i = 0; i < n; i++) { const w = new Worker(url); w.load = 0; w.onmessage = e => { const { id, r, err } = e.data, c = this.cb.get(id); this.cb.delete(id); w.load--; if (err) { this.stats.err++; c.rej(new Error(err)); } else { this.stats.ok++; c.res(r); } }; this.w.push(w); } }
  call(fn, m, w) { w = w || this.w.reduce((a, b) => a.load <= b.load ? a : b); w.load++; return new Promise((res, rej) => { const id = ++this.id; this.cb.set(id, { res, rej }); w.postMessage({ id, fn, m }); }); }
  all(fn, m) { return Promise.all(this.w.map(w => this.call(fn, m, w))); }
  enqueue(fn, m, prio) { return new Promise((res, rej) => { this.q.push({ fn, m, prio, res, rej }); }); }
  clear() { this.q.forEach(j => j.rej(new Error('cancel'))); this.q = []; }
  pump() { if (!this.q.length || this.active >= this.max) return; this.q.forEach(j => j.p = j.prio()); this.q.sort((a, b) => a.p - b.p); while (this.q.length && this.active < this.max) { const j = this.q.shift(); if (j.p > 1e8) { j.rej(new Error('cancel')); continue; } this.active++; this.call(j.fn, j.m).then(j.res, j.rej).finally(() => { this.active--; }); } }
}
