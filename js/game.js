// The whole simulation, with no rendering or browser code, so it can be tested
// headless. main.js feeds it input and listens to the events it emits.
import { COURT, PADDLE, PHYS } from './constants.js';
import { V, copy, clamp, dot, mad, smooth, lerp, sub } from './vec.js';
import { REACH, hitPaddle, makeBall, solveShot, stepBall } from './physics.js';
import { PLANE, PlayerPaddle } from './paddle.js';
import { Match, Rally, inCourt } from './rules.js';
import { AI } from './ai.js';

const WALK = 4.3, ACCEL = 24, BRAKE = 30;
const FEET = 0.12;
// Forgiveness for the player's swing. It decides only whether a swing meets the
// ball; the paddle angle, direction and speed of that swing still make the shot.
const EASY = {
  reach: 0.17,             // metres around the paddle that still count as a hit
  early: 0.13,             // a swing this many seconds ago still counts
  behind: 0.32,            // a late swing can still catch a ball this far past the paddle
  swing: 1.3,              // slower than this is not a swing, just a held paddle
};
export const SERVE_Y = 0.8;
export const MACHINE = V(0, 0.95, -6.1);

export class Game {
  constructor(emit = () => {}, rng = Math.random) {
    this.out = emit; this.rng = rng;
    this.player = { x: 1.4, z: 7.1, vx: 0, vz: 0 };
    this.paddle = new PlayerPaddle();
    this.ai = new AI(rng);
    this.ball = makeBall();
    this.ballOn = false;
    this.phase = 'idle'; this.mode = 'idle'; this.t = 0;
    this.clock = 0; this.best = null; this.near = null; this.soft = 0; this.landing = null;
    this.match = null; this.rally = null; this.drill = null;
    this.hand = 1; this.volleyT = 9;
    this.onBall = (type, d) => this.ballEvent(type, d);
    this.stats = this.newStats();
  }
  newStats() { return { rallies: 0, longest: 0, hits: 0, top: 0, balls: 0, good: 0, streak: 0, best: 0 }; }
  setHand(h) { this.hand = h; this.paddle.hand = h; }

  startMatch(first = 'player') {
    this.mode = 'match'; this.drill = null; this.match = new Match(first); this.stats = this.newStats();
    this.beginPoint(true);
  }
  // Practice and tutorial: 'free' (no ball), 'serve', or 'feed' (ball machine).
  startDrill(kind, opts = {}) {
    this.mode = 'drill'; this.match = null; this.drill = { kind, type: 'mixed', pace: 1, ...opts };
    if (!opts.keepStats) this.stats = this.newStats();
    this.beginPoint(true);
  }
  stop() { this.mode = 'idle'; this.phase = 'idle'; this.ballOn = false; this.rally = null; this.drill = null; this.match = null; this.ai.place(0, -6.9); }

  get playerServing() {
    return this.mode === 'match' ? this.match.server === 'player' : !!this.drill && this.drill.kind === 'serve';
  }
  get sx() { return this.mode === 'match' ? this.match.serveX : (this.drill && this.drill.sx) || 1; }

  beginPoint(first) {
    this.phase = 'setup'; this.t = 0; this.ballOn = false; this.rally = null; this.landing = null; this.near = null; this.soft = 0;
    const L = COURT.halfL, p = this.player;
    let to;
    if (this.playerServing) to = { x: this.sx * 1.25, z: L + 0.45 };
    else if (this.mode === 'match') to = { x: -this.sx * 1.55, z: L + 0.15 };
    else to = { x: 0, z: { dink: 2.7, volley: 2.75 }[this.drill.type] || L - 0.1 };
    this.glide = { fx: first ? to.x : p.x, fz: first ? to.z : p.z, tx: to.x, tz: to.z, dur: first ? 0.35 : 0.8 };
    p.vx = p.vz = 0;
    if (this.mode === 'match') {
      const s = this.sx;
      this.ai.place(this.playerServing ? -s * 1.5 : s * 1.3, this.playerServing ? -6.95 : -L - 0.4);
      if (first) { this.ai.x = this.ai.goal.x; this.ai.z = this.ai.goal.z; this.ai.vx = this.ai.vz = 0; }
    }
    this.out('setup', {});
  }

  ready() {
    this.t = 0;
    if (this.playerServing) {
      this.phase = 'serve'; this.ballOn = true; this.ball.v = V(); this.ball.w = V();
      this.rally = new Rally('player', this.sx);
      this.armed = false;
      this.floatBall();
      this.out('serve', { who: 'player' });
    } else if (this.mode === 'match') {
      this.phase = 'aiServe'; this.rally = new Rally('ai', this.sx);
      this.ball.v = V(); this.ball.w = V(); this.ballOn = true;
      this.ai.startServe(this.sx);
      this.out('serve', { who: 'ai' });
    } else if (this.drill.kind === 'feed') { this.phase = 'waitFeed'; this.feedIn = 0.7; }
    else this.phase = 'free';
  }

  // The serve ball floats on the paddle plane and follows the player.
  floatBall() {
    const p = this.player;
    this.ball.p = V(p.x + 0.3 * this.hand, SERVE_Y + 0.015 * Math.sin(this.t * 2.6), p.z - PLANE - REACH - 0.02);
  }

  releaseAiServe(p) { this.ball.p = p; this.ball.v = V(); this.ball.w = V(); this.phase = 'rally'; }

  feed() {
    const d = this.drill, r = this.rng;
    const type = d.type === 'mixed' ? ['drive', 'drive', 'dink', 'volley', 'lob'][Math.floor(r() * 5)] : d.type;
    const S = {
      drive: [1.7, 3.7, 4.9, 1.05], forehand: [0, 4, 4.8, 1.05], backhand: [0, 4, 4.8, 1.05],
      dink: [1.3, 1.3, 1.9, 1.15], volley: [0.8, 6.0, 6.5, 0.95], lob: [1.4, 4.6, 5.8, 1.75],
    }[type];
    let x = (r() * 2 - 1) * S[0];
    if (type === 'forehand') x = this.player.x + this.hand * 0.6;
    if (type === 'backhand') x = this.player.x - this.hand * 0.6;
    x = clamp(x, -2.7, 2.7);
    const { v } = solveShot(MACHINE, x, S[1] + r() * (S[2] - S[1]), S[3] / (type === 'lob' ? 1 : d.pace));
    this.ball.p = copy(MACHINE); this.ball.v = v; this.ball.w = V(-8, 0, 0); this.ballOn = true;
    this.rally = new Rally('ai', 1);
    this.rally.hits = 4; this.rally.last = 'ai'; this.sinceHit = 0;
    this.phase = 'rally'; this.t = 0;
    this.predictLanding();
    this.out('feed', { p: copy(MACHINE) });
  }

  ballEvent(type, d) {
    const r = this.rally;
    if (type === 'hit') {
      const inK = d.who === 'player' ? this.player.z < COURT.kitchen + FEET : this.ai.z > -COURT.kitchen - FEET;
      const over = !!r.result, volley = r.hits > 0 && r.bounces === 0;
      if (!over && !d.again) { r.hit(d.who, inK); this.volleyT = 0; }
      this.landing = null;
      if (d.who === 'ai' && !over) this.predictLanding();
      if (d.who === 'player' && !d.again && this.paddle.speed < EASY.swing) this.soft = 0.1;
      if (d.who === 'player') { this.stats.hits += d.again ? 0 : 1; this.stats.top = Math.max(this.stats.top, Math.hypot(d.out.x, d.out.y, d.out.z)); this.ai.watch(); }
      else this.ai.afterHit();
      this.sinceHit = 0;
      this.out('hit', { ...d, volley });
    } else {
      if (type === 'bounce') { this.landing = null; if (!r.result && r.hits > 0) r.bounce(d.p); }
      else { if (!r.result) r.net(); if (r.last === 'ai' && r.bounces === 0) this.recheck = true; }
      this.out(type, d);
    }
    this.checkResult();
  }

  checkResult() {
    const r = this.rally;
    if (!r || this.phase !== 'rally') return;
    if (this.mode === 'drill' && r.hits > (this.drill.kind === 'serve' ? 0 : 4) && r.bounces === 1 && !r.result) {
      r.result = { winner: 'player', loser: 'ai', code: 'in', msg: this.drill.kind === 'serve' ? 'Good serve' : 'In' };
    }
    if (!r.result) return;
    this.phase = 'dead'; this.t = 0;
    const res = { ...r.result, server: r.server, hits: r.hits };
    const st = this.stats;
    if (this.mode === 'match') {
      st.rallies++; st.longest = Math.max(st.longest, r.hits);
      res.outcome = this.match.award(res.winner);
      res.score = { ...this.match.score };
    } else {
      st.balls++;
      if (res.winner === 'player') { st.good++; st.streak++; st.best = Math.max(st.best, st.streak); } else st.streak = 0;
    }
    this.out('result', res);
  }

  // Would touching the ball in the air be a fault right now?
  volleyFault() {
    const r = this.rally;
    return r.bounces === 0 && (r.hits <= 2 || this.player.z < COURT.kitchen + FEET);
  }

  // The strongest moment of the current or most recent swing.
  trackSwing() {
    const pd = this.paddle, b = this.best;
    this.rising = pd.speed > (this.lastSpeed || 0) * 1.002; this.lastSpeed = pd.speed;
    if (!b || this.clock - b.t > EASY.early || pd.speed >= b.speed) this.best = { t: this.clock, speed: pd.speed, pose: pd.pose };
  }

  // A swing that passes close to the ball, a little early or a little late,
  // still hits it. Returns true while it is in charge of the contact.
  easyHit() {
    const r = this.rally, b = this.ball, best = this.best;
    const push = r.last === 'player' && this.soft > 0;       // swinging on through a soft block
    if (this.phase !== 'rally' || (r.last === 'player' && !push) || best.speed < EASY.swing || this.volleyFault()) { this.near = null; return false; }
    const pose = this.paddle.pose, d = sub(b.p, pose.p);
    const a = dot(d, pose.u), c = dot(d, pose.w), h = dot(d, pose.n);
    const A = PADDLE.halfLen + EASY.reach, C = PADDLE.halfWid + EASY.reach;
    const inside = Math.abs(a) < A && Math.abs(c) < C && h < 0.06 && h > -EASY.behind;
    if (inside) this.near = { a, c, h, t: this.near ? this.near.t : this.clock };
    const n = this.near;
    if (!n) return true;
    // While the swing is still speeding up, wait for it as long as the ball allows.
    if (inside && this.rising && h > -EASY.behind * 0.7 && this.clock - n.t < 0.07) return true;
    this.near = null; this.soft = 0;
    const off = { a: n.a * PADDLE.halfLen / A * 0.75, c: n.c * PADDLE.halfWid / C * 0.75 };
    const hit = hitPaddle(b, best.pose, off, 1, 0);
    if (!hit.impact) return true;
    // How far the drawn paddle has to move for the contact to look right.
    const ga = n.a - clamp(n.a, -PADDLE.halfLen, PADDLE.halfLen), gc = n.c - clamp(n.c, -PADDLE.halfWid, PADDLE.halfWid);
    const snap = mad(mad(mad(V(), pose.u, ga), pose.w, gc), pose.n, n.h - REACH);
    this.ballEvent('hit', { p: copy(b.p), speed: hit.impact, q: hit.q, edge: 0, who: 'player', out: copy(b.v), snap, again: push });
    return true;
  }

  // Where the ball will land on the player's side, for the marker on the court.
  predictLanding() {
    const b = { p: copy(this.ball.p), v: copy(this.ball.v), w: copy(this.ball.w) };
    this.landing = null;
    for (let i = 1, done = false; i < 900 && !done; i++) {
      stepBall(b, PHYS.dt, [], (type, d) => {
        if (type !== 'bounce' || done) return;
        done = true;
        if (d.p.z > 0) this.landing = { x: d.p.x, z: d.p.z, at: this.clock + i * PHYS.dt };
      });
    }
  }

  movePlayer(dt, input) {
    const p = this.player;
    if (this.phase === 'setup') {
      const g = this.glide, k = smooth(0, g.dur, this.t);
      p.x = lerp(g.fx, g.tx, k); p.z = lerp(g.fz, g.tz, k); p.vx = p.vz = 0;
      return;
    }
    let mx = input.move.x, mz = input.move.z;
    const m = Math.hypot(mx, mz);
    if (m > 1) { mx /= m; mz /= m; }
    const ex = mx * WALK - p.vx, ez = mz * WALK - p.vz, e = Math.hypot(ex, ez);
    const lim = (m > 0.01 ? ACCEL : BRAKE) * dt, k = e > lim ? lim / e : 1;
    p.vx += ex * k; p.vz += ez * k;
    p.x += p.vx * dt; p.z += p.vz * dt;
    let x0 = -5.6, x1 = 5.6, z0 = 0.5, z1 = 10.5;
    if (this.phase === 'serve') {
      // Feet stay behind the baseline, between the centre line and the sideline.
      const a = COURT.line / 2 + 0.16, b = COURT.halfW - 0.1;
      [x0, x1] = this.sx > 0 ? [a, b] : [-b, -a];
      z0 = COURT.halfL + FEET + 0.03; z1 = COURT.halfL + 1.8;
    }
    if (p.x < x0 || p.x > x1) { p.x = clamp(p.x, x0, x1); p.vx = 0; }
    if (p.z < z0 || p.z > z1) { p.z = clamp(p.z, z0, z1); p.vz = 0; }
  }

  // input: { move: {x, z}, target: {x, y} } with the target on the paddle plane.
  step(input) {
    const dt = PHYS.dt;
    if (this.phase === 'idle') return;
    this.t += dt; this.volleyT += dt; this.clock += dt; this.soft -= dt;
    const pd = this.paddle;
    this.movePlayer(dt, input);
    pd.holdDepth = this.phase === 'serve' || this.phase === 'setup';
    pd.step(dt, input.target, this.player, V(this.player.vx, 0, this.player.vz));
    this.trackSwing();
    if (this.mode === 'match') this.ai.update(dt, this);

    if (this.phase === 'setup' && this.t >= this.glide.dur) this.ready();
    else if (this.phase === 'serve') { this.floatBall(); this.tryServe(); }
    else if (this.phase === 'aiServe') this.ball.p = this.ai.heldBall();
    else if (this.phase === 'waitFeed') { this.feedIn -= dt; if (this.feedIn <= 0) this.feed(); }
    else if (this.phase === 'rally' || this.phase === 'dead') {
      const r = this.rally, list = [];
      const easy = r.hits > 0 && this.ball.p.z > 0 && this.easyHit();
      if (!easy && r.hits > 0 && r.last !== 'player' && this.ball.p.z > -0.1) list.push({ prev: pd.prev, cur: pd.pose, who: 'player' });
      if (this.mode === 'match' && r.last !== 'ai' && (r.hits > 0 || r.server === 'ai')) list.push({ prev: this.ai.prev, cur: this.ai.pose, who: 'ai' });
      stepBall(this.ball, dt, list, this.onBall);
      if (this.recheck) { this.recheck = false; this.predictLanding(); }     // clipped the net cord
      this.sinceHit = (this.sinceHit || 0) + dt;
      if (this.phase === 'rally') this.watchRally();
      else if (this.t > (this.mode === 'match' ? 2.3 : 1.3)) this.next();
    }
  }

  watchRally() {
    const r = this.rally, w = r.lastVolley;
    if (w && this.volleyT < 0.4 && !r.result) {
      const inK = w === 'player' ? this.player.z < COURT.kitchen + FEET : this.ai.z > -COURT.kitchen - FEET;
      if (inK) r.kitchenMomentum(w);
    }
    if (r.hits === 0 && this.t > 4) { this.ready(); return; }           // the AI missed its own toss
    if (r.hits > 0 && this.sinceHit > 6 && !r.result) r.fault(r.last, 'net', 'Into the net');
    this.checkResult();
  }

  // The floating ball is struck when the rising paddle sweeps up to its height.
  tryServe() {
    const pd = this.paddle, b = this.ball, a = pd.prev.p, c = pd.pose.p;
    if (c.y < b.p.y - 0.02) this.armed = true;
    if (!this.armed || pd.vy < 0.7 || !(a.y <= b.p.y && c.y >= b.p.y)) return;
    const f = (b.p.y - a.y) / (c.y - a.y || 1);
    const dx = b.p.x - (a.x + (c.x - a.x) * f);
    if (Math.abs(dx) > 0.14 + EASY.reach * 0.7) { this.armed = false; return; }
    const pose = pd.pose;
    const o = dx * 0.5, off = { a: o * pose.u.x, c: o * pose.w.x };
    const hit = hitPaddle(b, pose, off, 1, 0);
    if (!hit.impact) return;
    this.phase = 'rally'; this.t = 0;
    this.ballEvent('hit', { p: copy(b.p), speed: hit.impact, q: hit.q, edge: 0, who: 'player', out: copy(b.v) });
  }

  next() {
    if (this.mode === 'match') {
      if (this.match.winner) { this.phase = 'over'; this.ballOn = false; this.out('matchEnd', { winner: this.match.winner, score: this.match.score, stats: this.stats }); return; }
      this.beginPoint();
    } else if (this.drill.kind === 'feed') {
      this.phase = 'waitFeed'; this.feedIn = 0.5; this.ballOn = false;
      this.out('feedSoon', {});
    } else {
      if (this.drill.alternate) this.drill.sx = -(this.drill.sx || 1);
      this.beginPoint();
    }
  }
}
