// The line to a friend: a direct connection between two browsers (WebRTC, through PeerJS).
// PeerJS's public server only introduces the two devices to each other by code. To move to
// a server of our own later, replace this file: the game only uses send() and the events.
const PREFIX = 'pickleball-madness-1-', LETTERS = 'BCDFGHJKLMNPQRSTVWXZ', LENGTH = 5;
const LOST = 12, AWAY = 120;                                  // seconds of silence before giving up, and while paused
export const tidyCode = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, LENGTH);
export const fullCode = s => s.length === LENGTH;
export const newCode = (rnd = n => crypto.getRandomValues(new Uint32Array(1))[0] % n) => Array.from({ length: LENGTH }, () => LETTERS[rnd(LETTERS.length)]).join('');

let library = null;
function loadPeer() {
  return library ||= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = './lib/peerjs.min.js'; s.onload = () => ok(window.Peer);
    s.onerror = () => { library = null; s.remove(); no(new Error('offline')); }; document.head.append(s);
  });
}

// on(type, detail): 'code' (host: share this), 'open', 'message', 'trying' (guest: nobody there
// yet), 'lost' (the friend is gone), 'failed' ('offline' or 'blocked').
export class Link {
  constructor(on) { this.on = (...a) => { if (!this.closed) on(...a); }; this.closed = false; this.rtt = 0.08; this.quiet = false; this.timers = new Set(); }
  later(f, s) { const t = setTimeout(() => { this.timers.delete(t); if (!this.closed) f(); }, s * 1000); this.timers.add(t); return t; }

  async open(id) {
    let Peer; try { Peer = await loadPeer(); } catch { this.on('failed', 'offline'); return; }
    if (this.closed) return;
    const p = this.peer = new Peer(id, { debug: 0 });
    p.on('error', e => this.trouble(e.type));
    p.on('disconnected', () => { if (!this.conn) this.later(() => this.wake(), 1.5); });
    // Sharing the code means leaving the browser for a moment, and phones cut the line then.
    this.seen = () => { if (!document.hidden) this.wake(); }; document.addEventListener('visibilitychange', this.seen);
    return p;
  }
  wake() { const p = this.peer; if (!this.closed && !this.conn && p && p.disconnected && !p.destroyed && !document.hidden) p.reconnect(); }
  trouble(type) {
    if (type === 'peer-unavailable') { this.trying = null; this.on('trying'); this.later(() => this.call(), 2.5); return; }
    if (type === 'unavailable-id') { this.drop(); if (this.shown) this.later(() => this.host(this.code), 2); else this.host(); return; }   // code in use, or our own old line
    if (this.conn || type === 'webrtc') return;
    // No line to the introduction server. Keep trying for a while before saying so.
    if (this.peer && !this.peer.destroyed && this.shown) return;
    this.on('failed', type === 'browser-incompatible' ? 'blocked' : 'offline');
  }
  drop() { if (this.seen) document.removeEventListener('visibilitychange', this.seen); if (this.peer) { const p = this.peer; this.peer = null; p.destroy(); } }

  async host(code) {
    this.code = code || newCode();
    const p = await this.open(PREFIX + this.code); if (!p) return;
    p.on('open', () => { this.shown = true; this.on('code', this.code); });
    p.on('connection', c => {
      if (this.conn) { c.on('open', () => { c.send({ t: 'full' }); setTimeout(() => c.close(), 500); }); return; }
      this.use(c);
    });
  }
  async join(code) {
    this.code = code;
    const p = await this.open(undefined); if (!p) return;
    p.on('open', () => { this.shown = true; this.call(); });
  }
  call() {
    if (this.conn || this.trying || !this.peer) return;
    if (this.peer.disconnected) { this.wake(); this.later(() => this.call(), 2); return; }
    const c = this.trying = this.peer.connect(PREFIX + this.code, { reliable: true, serialization: 'json' });
    if (!c) { this.trying = null; this.later(() => this.call(), 2); return; }
    this.use(c);
    this.later(() => { if (this.trying === c && !this.conn) { this.trying = null; c.close(); if (++this.tries >= 2) this.on('failed', 'blocked'); else this.call(); } }, 14);
  }
  tries = 0;
  use(c) {
    c.on('open', () => {
      if (this.closed || (this.conn && this.conn !== c)) { c.close(); return; }
      this.conn = c; this.trying = null; this.heard = performance.now(); this.on('open'); this.beat();
    });
    c.on('data', m => {
      if (this.conn !== c || !m || typeof m !== 'object') return;
      this.heard = performance.now();
      if (m.t === 'ping') this.send({ t: 'pong', at: m.at });
      else if (m.t === 'pong') { const r = (performance.now() - m.at) / 1000; if (r >= 0 && r < 3) this.rtt += (r - this.rtt) * 0.3; }
      else this.on('message', m);
    });
    c.on('close', () => { if (this.conn === c) this.gone(); });
  }
  beat() {
    if (this.closed || !this.conn) return;
    const now = performance.now(); if (now - this.beaten > 4000) this.heard = now;      // this device was asleep itself
    this.beaten = now;
    if (now - this.heard > (this.quiet ? AWAY : LOST) * 1000) { this.gone(); return; }
    this.send({ t: 'ping', at: performance.now() }); this.later(() => this.beat(), 1);
  }
  gone() { this.on('lost'); this.close(); }
  send(m) { if (this.conn && this.conn.open) this.conn.send(m); }
  close() {
    if (this.closed) return;
    const p = this.peer, bye = this.conn && this.conn.open; if (bye) this.conn.send({ t: 'bye' });
    this.closed = true; for (const t of this.timers) clearTimeout(t);
    if (this.seen) document.removeEventListener('visibilitychange', this.seen);
    if (p) setTimeout(() => p.destroy(), bye ? 300 : 0);           // let the goodbye get out first
  }
}
