// A match between two devices. No browser code and no network: it is handed a send function.
//
// Both devices run the same simulation and both players see themselves at the near end, so
// everything that crosses over is turned around the middle of the court. Each player's own
// swings are judged on their own screen. After a hit the ball belongs to the other side:
// only that device decides whether it was in, out or missed. The host keeps the score.
import { V, clamp, copy, cross, lerpV, mad, norm } from './vec.js';
import { makePose } from './paddle.js';
import { other } from './rules.js';

const EVERY = 8;                                            // steps between two position messages (30 per second)
const round = x => Math.round(x * 1000) / 1000;
const pack = a => [round(-a.x), round(a.y), round(-a.z)];     // turned for the other side
const ok = a => Array.isArray(a) && a.length === 3 && a.every(x => Number.isFinite(x) && Math.abs(x) < 200);
const vec = a => V(a[0], a[1], a[2]);
const swap = s => ({ player: s.ai, ai: s.player });
const flip = r => ({ ...r, winner: other(r.winner), loser: other(r.loser) });

// The friend, in the place of the computer rival. It only follows what the other device reports.
export class Remote {
  constructor() {
    this.x = 0; this.z = -7; this.vx = this.vz = 0; this.held = null; this.fast = 0;
    this.pose = this.prev = makePose(V(-0.3, 1, -6), V(0, 0, 1), -0.5, V(), 1); this.to = null;
  }
  place(x, z) { this.goal = { x, z }; this.held = null; }
  startServe() {} watch() {} afterHit() {}
  readyPose() { return this.pose; }
  heldBall() { return this.held ? copy(this.held) : mad(this.pose.p, V(0, 0, 1), 0.12); }
  hear(m) {
    if (![m.p, m.u, m.f, m.q, m.v].every(ok)) return;
    this.to = { p: vec(m.p), u: vec(m.u), n: vec(m.f), at: vec(m.q), v: vec(m.v), age: 0 };
    this.held = ok(m.b) ? vec(m.b) : null;
  }
  update(dt) {
    const t = this.to; if (!t) return;
    t.age += dt; this.fast -= dt;
    const k = 1 - Math.exp(-dt * (this.fast > 0 ? 70 : 28)), on = Math.min(t.age, 0.12), body = 1 - Math.exp(-dt * 14);
    this.x += (t.at.x + t.v.x * on - this.x) * body; this.z += (t.at.z + t.v.z * on - this.z) * body; this.vx = t.v.x; this.vz = t.v.z;
    const p = lerpV(this.pose.p, mad(t.p, t.v, on), k), n = norm(lerpV(this.pose.n, t.n, k)), u = norm(lerpV(this.pose.u, t.u, k));
    this.prev = this.pose; this.pose = { p, n, u, w: cross(n, u), v: V(), facing: 1 };
  }
}

export class Duel {
  constructor(game, send, { host, sets }) {
    this.game = game; this.send = send; this.host = host; this.sets = sets;
    this.remote = new Remote(); this.n = 0; this.tick = 0; this.rate = 1; this.rtt = 0.06;
    this.mine = this.theirs = false; this.settled = true; this.struck = null;
    this.busy = this.held = 0;                              // the point whose replay we are, or the friend is, still watching
  }
  // Sets the match up and waits. Play starts once both sides have called ready().
  begin() { this.n = this.busy = this.held = 0; this.mine = this.theirs = false; this.settled = true; this.game.startDuel(this, this.host ? 'player' : 'ai', this.sets); }
  ready() { this.mine = true; this.send({ t: 'ready' }); this.start(); }
  get waiting() { return this.game.phase === 'wait'; }
  start() { if (this.host && this.mine && this.theirs && this.waiting) { this.advance(); } }

  // The host moves both devices on: to the next point, or to the end of the match.
  advance() { if (this.watching) return; this.send({ t: 'next', n: this.n + 1 }); this.go(this.n + 1); }
  go(n) { this.n = n; this.settled = false; this.struck = null; this.rate = 1; if (this.waiting) this.game.beginPoint(true); else this.game.next(true); }

  // A replay runs on each device by itself. The next point waits until both have seen it.
  watch(on) { this.busy = on ? this.n : 0; this.send({ t: 'watch', n: this.n, on }); }
  get watching() { return !!this.n && (this.busy === this.n || this.held === this.n); }

  // --- Called by the game ---
  hit(d) { this.struck = d; }
  afterStep() {
    const g = this.game, s = this.struck;
    if (s) {
      this.struck = null;
      const b = g.ball, away = Math.abs(b.p.z - this.remote.z) / Math.max(3, Math.abs(b.v.z));
      // The answer needs a round trip. The ball flies that much slower on the way over, so
      // that it is just reaching the friend when their hit arrives.
      this.rate = clamp(away / (away + this.rtt), 0.7, 1);
      this.send({ t: 'hit', n: this.n, k: g.rally.hits, a: !!s.again, p: pack(b.p), v: pack(b.v), w: pack(b.w), s: round(s.speed), q: round(s.q) });
      this.tick = 0;
    }
    if (this.tick++ % EVERY) return;
    const p = g.player, q = g.paddle.pose;
    this.send({ t: 's', q: pack(V(p.x, 0, p.z)), v: pack(V(p.vx, 0, p.vz)), p: pack(q.p), u: pack(q.u), f: pack(q.n), b: g.phase === 'serve' ? pack(g.ball.p) : 0 });
  }
  // This device has seen how the rally ended.
  claim(r) { if (this.host) this.settle(r); else this.send({ t: 'claim', n: this.n, r: flip(r) }); }
  settle(r) {
    if (this.settled) return;
    this.settled = true;
    const g = this.game, m = g.match, outcome = m.award(r.winner);
    this.send({ t: 'point', n: this.n, r: flip(r), o: outcome, m: { score: swap(m.score), sets: swap(m.sets), past: m.past.map(swap), server: other(m.server), first: other(m.first), winner: m.winner && other(m.winner) } });
    g.settle(r, outcome);
  }

  // --- Called for every message about the match ---
  receive(m) {
    const g = this.game;
    if (m.t === 'ready') { this.theirs = true; this.start(); return; }
    if (m.t === 's') { this.remote.hear(m); return; }
    if (m.t === 'next' && !this.host && Number.isInteger(m.n)) { this.go(m.n); return; }
    if (m.n !== this.n || !g.match) return;
    if (m.t === 'hit') this.theirHit(m);
    else if (m.t === 'watch') this.held = m.on ? this.n : 0;
    else if (m.t === 'claim' && this.host && good(m.r)) this.settle(clean(m.r));
    else if (m.t === 'point' && !this.host && good(m.r) && !this.settled) {
      this.settled = true; Object.assign(g.match, m.m); g.settle(clean(m.r), String(m.o));
    }
  }
  theirHit(m) {
    const g = this.game; if (![m.p, m.v, m.w].every(ok)) return;
    if (g.phase === 'setup') g.ready();
    const r = g.rally, b = g.ball; if (!r) return;
    b.p = vec(m.p); b.v = vec(m.v); b.w = vec(m.w); g.ballOn = true; this.remote.fast = 0.12;
    if (g.phase !== 'dead') {
      g.phase = 'rally'; g.t = 0; g.shot = null; g.sinceHit = 0; r.bounces = 0; r.last = 'ai'; r.lastVolley = null; r.touchedNet = false;
      if (Number.isInteger(m.k)) r.hits = m.k;
      g.predictLanding();
    }
    g.out('hit', { p: copy(b.p), speed: +m.s || 5, q: +m.q || 0, edge: 0, who: 'ai', out: copy(b.v), again: !!m.a });
  }
}
const good = r => r && ['player', 'ai'].includes(r.winner);
const clean = r => ({ winner: r.winner, loser: other(r.winner), code: String(r.code).slice(0, 30), msg: String(r.msg).slice(0, 60), hits: Number.isInteger(r.hits) ? r.hits : 0 });
