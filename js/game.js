// The whole simulation, with no rendering or browser code, so it can be tested
// headless. main.js feeds it input and listens to the events it emits.
import { BALL, COURT, PADDLE, PHYS } from './constants.js';
import { V, copy, clamp, len, smooth, lerp, sub } from './vec.js';
import { REACH, makeBall, solveShot, stepBall } from './physics.js';
import { EYE, PLANE, PlayerPaddle } from './paddle.js';
import { SWING, SwingReader, faceFor, planShot } from './swing.js';
import { Match, Rally, inCourt } from './rules.js';
import { AI } from './ai.js';

const WALK = 4.3, ACCEL = 24, BRAKE = 30;
const FEET = 0.12;
// Help with reaching the ball. The player decides when and how to swing; the game
// bridges what a flat screen hides: exact depth and the last bit of reach.
const HELP = {
  reach: 1.45,             // metres to either side of the body
  front: 0.45,             // a swing meets the ball up to this far in front of the racket plane
  behind: -0.5,            // and this far behind it
  hold: 0.24,              // a swing finished this many seconds before the ball arrives still counts
  drift: 0.9,              // share of the way the racket drifts before the player swings
  area: 0.6,               // pointing this close to the ball gives full help,
  edge: 0.85,              // fading to none at this distance
  arm: 1.5,                // furthest the help can carry the racket from the mouse
  near: 0.08,              // close enough to the edge of the racket to pass for a touch
  miss: 0.25,              // still further than this from the racket's edge is a miss
  late: 0.1,               // longest a swing waits for the racket to meet the ball
};
export const SERVE_Y = 0.8;
export const MACHINE = V(0, 0.95, -6.1);

export class Game {
  constructor(emit = () => {}, rng = Math.random) {
    this.out = emit; this.rng = rng;
    this.player = { x: 1.4, z: 7.1, vx: 0, vz: 0 };
    this.paddle = new PlayerPaddle();
    this.ai = this.bot = new AI(rng);
    this.net = null; this.lag = 0;                          // a Duel while playing a friend, see duel.js
    this.ball = makeBall();
    this.ballOn = false;
    this.phase = 'idle'; this.mode = 'idle'; this.t = 0;
    this.clock = 0; this.soft = 0; this.landing = null; this.path = null; this.shot = null; this.care = 0; this.mx = 0.3; this.my = 0.9;
    this.swing = new SwingReader();
    this.match = null; this.rally = null; this.drill = null;
    this.hand = 1; this.volleyT = 9;
    this.onBall = (type, d) => this.ballEvent(type, d);
    this.stats = this.newStats();
  }
  newStats() { return { rallies: 0, longest: 0, hits: 0, top: 0, balls: 0, good: 0, streak: 0, best: 0 }; }
  setHand(h) { this.hand = h; this.paddle.hand = h; }

  startMatch(first = 'player', sets = 1) {
    this.mode = 'match'; this.drill = null; this.net = null; this.ai = this.bot; this.match = new Match(first, 11, sets); this.stats = this.newStats();
    this.beginPoint(true);
  }
  // Against a friend. Holds still until the duel starts the first point.
  startDuel(net, first, sets) {
    this.startMatch(first, sets); this.net = net; this.ai = net.remote; this.phase = 'wait';
  }
  // Practice and tutorial: 'free' (no ball), 'serve', or 'feed' (ball machine).
  startDrill(kind, opts = {}) {
    this.mode = 'drill'; this.net = null; this.ai = this.bot; this.match = null; this.drill = { kind, type: 'mixed', pace: 1, ...opts };
    if (!opts.keepStats) this.stats = this.newStats();
    this.beginPoint(true);
  }
  stop() { this.net = null; this.ai = this.bot; this.mode = 'idle'; this.phase = 'idle'; this.ballOn = false; this.rally = null; this.drill = null; this.match = null; this.ai.place(0, -6.9); }

  get playerServing() {
    return this.mode === 'match' ? this.match.server === 'player' : !!this.drill && this.drill.kind === 'serve';
  }
  get sx() { return this.mode === 'match' ? this.match.serveX : (this.drill && this.drill.sx) || 1; }

  beginPoint(first) {
    this.phase = 'setup'; this.t = 0; this.ballOn = false; this.rally = null; this.landing = null; this.path = null; this.soft = 0; this.shot = null;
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
      this.armed = false; this.pending = 0; this.serveY = undefined;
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
      if (this.net && !over) this.net.hit(d);
      this.landing = null; this.path = null;
      if (d.who === 'ai' && !over) this.predictLanding();
      if (d.who === 'player' && !d.swing) this.soft = 0.22;
      if (d.who === 'player') { this.stats.hits += d.again ? 0 : 1; this.stats.top = Math.max(this.stats.top, Math.hypot(d.out.x, d.out.y, d.out.z)); this.ai.watch(); }
      else this.ai.afterHit();
      this.sinceHit = 0;
      this.out('hit', { ...d, volley });
    } else {
      if (type === 'bounce') { this.landing = null; if (!r.result && r.hits > 0 && (!this.net || r.last === 'ai')) r.bounce(d.p); }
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
    if (this.net) this.net.claim({ ...r.result, hits: r.hits });
    else this.settle({ ...r.result, hits: r.hits });
  }
  // The rally is over. In a duel the host has already kept the score, and says what came of it.
  settle(result, outcome) {
    const r = this.rally, res = { ...result, server: r ? r.server : null }, st = this.stats;
    if (outcome) { this.phase = 'dead'; this.t = 0; if (r) r.result = result; }
    if (this.mode === 'match') {
      st.rallies++; st.longest = Math.max(st.longest, res.hits);
      res.outcome = outcome || this.match.award(res.winner);
      res.score = { ...(res.outcome === 'set' ? this.match.past.at(-1) : this.match.score) };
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

  // Seconds until the ball reaches the racket plane (negative once it has passed).
  eta() {
    if (this.phase !== 'rally' || !this.rally || this.rally.last !== 'ai') return 0;
    return (this.player.z - PLANE - this.ball.p.z) / Math.max(3, this.ball.v.z);
  }

  // Turns a swing into a hit when the ball is within reach. Returns true while a
  // swing is in charge, so that the plain racket collision stays out of its way.
  swingHit() {
    const r = this.rally, b = this.ball, p = this.player, pd = this.paddle, sw = this.swing, s = sw.cur;
    const push = r.last === 'player' && this.soft > 0;         // swinging on through a soft block
    if (this.shot) return this.meet();
    if (this.phase !== 'rally' || (r.last === 'player' && !push) || !s || !s.dir || s.used || s.len < 0.05 || (!push && this.volleyFault())) return false;
    const front = p.z - PLANE - b.p.z, dx = b.p.x - p.x;
    if (front < HELP.behind || front > 2.4 || Math.abs(dx) > HELP.reach || b.p.y > 2.45) return false;
    if (!sw.active && this.clock - s.peakT > HELP.hold) return false;
    // Taking the racket back: down while the ball is low, or outward while it is still coming.
    if (s.dir.y < -0.55 && b.p.y < 1.35) return false;
    if (front > HELP.front && s.dir.x * dx > 0 && Math.abs(s.dir.x) > 0.75) return false;
    if (front > (sw.active ? HELP.front : 0.2) && !push) return true;
    // Let a swing that is still speeding up show its direction and power first.
    if (sw.active && sw.rising && this.clock - s.t0 < 0.07 && front > -0.3) return true;
    // The shot is decided now, judged by the mouse before any help.
    s.used = true;
    this.shot = { ...s, ready: this.clock, wide: Math.hypot(dx - pd.x, b.p.y - pd.y), side: Math.sign(dx - 0.05 * this.hand) || 1, again: push, gap: 9 };
    return this.meet();
  }

  // Hits at the moment the drawn racket really meets the ball, on its own path.
  meet() {
    const s = this.shot, front = this.player.z - PLANE - this.ball.p.z, gap = this.gap();
    if (this.phase !== 'rally') { this.shot = null; return false; }
    const b = this.ball, dying = this.rally.bounces > 0 && b.p.y + b.v.y * 0.012 < BALL.r;     // about to bounce twice
    const last = front < -0.38 || dying || this.clock - s.ready > HELP.late;
    const met = gap.face < 0.01 && (Math.abs(gap.depth) < 0.1 || gap.ahead < 0.04), past = gap.face > s.gap + 1e-4 && gap.ahead < 0;
    s.gap = gap.face;
    if (!last && !met && !(past && gap.face < HELP.near)) return true;
    this.shot = null;
    // Too far away: the racket reached for it, if it was pointing there at all, and missed.
    if (gap.face < lerp(0.08, HELP.miss, this.care)) this.strike(s, s);
    return true;
  }

  // From the drawn racket to the ball: beyond the edge of the face, in depth, and
  // how much further along the swipe the ball still lies.
  gap() {
    const pd = this.paddle, q = pd.pose, b = this.ball.p, s = this.shot, x = b.x - q.p.x, y = b.y - q.p.y;
    const a = Math.max(0, Math.abs(x * q.u.x + y * q.u.y) - PADDLE.halfLen), c = Math.max(0, Math.abs(x * q.w.x + y * q.w.y) - PADDLE.halfWid);
    return { face: Math.hypot(a, c), depth: b.z - q.p.z, ahead: this.swing.active && s ? x * s.dir.x + y * s.dir.y : 0 };
  }

  strike(s, { side = 1, serveSide = 0, again = false }) {
    const b = this.ball, pd = this.paddle;
    s.used = true; this.soft = 0; this.shot = null;
    const wide = s.wide ?? Math.hypot(b.p.x - this.player.x - pd.x, b.p.y - pd.y);
    const shot = planShot({ p: b.p, swing: s, wide, side, serveSide }), n = faceFor(b, shot.v);
    const speed = len(sub(shot.v, b.v)) * 0.72;
    b.v = shot.v; b.w = shot.w;
    const timing = serveSide || Math.abs(s.eta - 0.05) < 0.1 ? 0 : Math.sign(s.eta - 0.05);
    this.ballEvent('hit', { p: copy(b.p), speed, q: smooth(0.35, 1.3, wide), edge: 0, who: 'player', out: copy(b.v), swing: true, n, timing, again });
  }

  // While a ball comes in, the racket drifts towards the spot where it will arrive.
  // The feet are the player's own: only the keys move them.
  lendAHand(dt) {
    const pd = this.paddle, p = this.player, r = this.rally;
    let goal = null, wait = 9;
    this.cushion = false;
    if (this.phase === 'rally' && r.last === 'ai' && this.path) {
      let hit = null;
      for (const q of this.path) {
        const left = q.t - this.clock;
        if (left < -0.02 || (q.n === 0 && (r.hits <= 2 || this.pathOut))) continue;
        if (q.z >= p.z - PLANE) { hit = q; break; }
      }
      if (hit && hit.n < 2 && hit.y < 2.3) { goal = hit; wait = hit.t - this.clock; }
    }
    this.moveArm(dt, goal, wait);
  }

  // Carries the racket towards the ball the way an arm would: it starts as soon as the
  // ball crosses the net, never jumps, and during a swipe it bends the path of that
  // swipe into the ball instead of placing the racket on it.
  moveArm(dt, goal, wait) {
    const pd = this.paddle, p = this.player, b = this.ball, sw = this.swing, s = this.shot || sw.cur;
    // A slow memory of the mouse, so that the help never cancels a movement of the hand.
    const m = 1 - Math.exp(-dt * 5);
    this.mx += (pd.x - this.mx) * m; this.my += (pd.y - this.my) * m;
    const front = p.z - PLANE - b.p.z, near = this.phase === 'rally' && this.rally.last === 'ai' && front < 0.9 && front > -0.6;
    const swinging = !!this.shot || (near && !(this.pathOut && !this.rally.bounces) && s && s.dir && !s.used && !this.volleyFault() && (sw.active || this.clock - s.peakT < HELP.hold));
    // Following the ball with the mouse can look like a swing: until a real one is
    // accepted, the racket must not bump the ball away.
    this.cushion = near && !this.shot && !this.volleyFault() && front > -0.28;
    // Help is for a racket that points at the ball. It fades in and out with a short delay,
    // so that coming near the ball at the last moment never locks on to it.
    const spot = this.nearBall(goal, wait, swinging ? s : null), want = smooth(HELP.edge, HELP.area, spot.d);
    this.care += (want - this.care) * (1 - Math.exp(-dt / (want < this.care ? 0.05 : 0.1)));
    let x = 0, y = 0, z = 0, w = 7, top = 2.4, acc = 26;
    if (swinging) {
      const k = clamp((front - 0.2) / Math.max(3, b.v.z), 0, 0.1);          // where the ball is about to be
      let ex = b.p.x + b.v.x * k - p.x - pd.x - pd.ox, ey = b.p.y + b.v.y * k - pd.y - pd.oy;
      if (sw.active) {
        // Along the swipe the hand does the work itself; only correct what it cannot reach.
        const al = ex * s.dir.x + ey * s.dir.y, own = clamp(al, 0, 0.2);
        ex -= s.dir.x * own; ey -= s.dir.y * own;
      }
      x = pd.ox + ex; y = pd.oy + ey;
      z = clamp(-front + REACH + pd.depth, this.shot ? -0.4 : 0, 0.45);   // forward only for a real swing
      x *= this.care; y *= this.care; z *= this.care;
      w = 50; top = 8; acc = 280;
    } else if (goal) {
      const k = this.care * HELP.drift * smooth(-0.4, 1.2, b.p.z) * smooth(1.3, 0.35, wait);
      x = (spot.x - this.mx) * k; y = (spot.y - this.my) * k;
      const d = Math.hypot(x, y), rest = d > 0 ? Math.max(0, d - 0.05) / d : 0; x *= rest; y *= rest;
      w = lerp(8, 16, smooth(0.5, 0.15, wait)); top = 3; acc = 40;
      // Without a swing yet, the racket gives way with the ball for a moment, so that a
      // slightly late swing still drives it instead of a dead racket blocking it.
      if (near && !this.volleyFault() && front < 0.5) {
        z = clamp(REACH + 0.03 - front + pd.depth, 0, 0.32 + pd.depth) * this.care;
        w = 30; top = 5.5; acc = 130;
      }
    }
    // Only as far as an arm goes.
    const d = Math.hypot(x, y); if (d > HELP.arm) { x *= HELP.arm / d; y *= HELP.arm / d; }
    x = clamp(pd.x + x, -HELP.reach, HELP.reach) - pd.x;
    pd.ease(dt, x, y, z, w, top, acc);
  }

  // The spot on the racket plane that the mouse points closest to, and how far off it is (d).
  // Pointing at the ball as it is seen counts, so does where it will arrive, and anything
  // between the two. In the last moments only where it arrives counts, so that a racket
  // which was near the ball in the distance is not dragged across the body at the end.
  nearBall(goal, wait, swing) {
    const pd = this.paddle, p = this.player, b = this.ball, best = { d: 9, x: pd.x, y: pd.y };
    if (this.phase !== 'rally' || this.rally.last !== 'ai') return best;
    let ax = pd.x, ay = pd.y, bx = pd.x, by = pd.y;
    if (swing) {                                            // the stretch the swipe covers, and just ahead
      const hx = pd.x - swing.x0, hy = pd.y - swing.y0, h = Math.min(1, 0.5 / (Math.hypot(hx, hy) + 1e-6)), on = this.swing.active ? 0.2 : 0;
      ax -= hx * h; ay -= hy * h; bx += swing.dir.x * on; by += swing.dir.y * on;
    }
    const lx = bx - ax, ly = by - ay, l = lx * lx + ly * ly, D = PLANE + EYE.back, near = D / Math.max(p.z + EYE.back - b.p.z, D);
    const sx = (b.p.x - p.x) * near, sy = EYE.y + (b.p.y - EYE.y) * near, n = goal ? 8 : 0, from = 0.7 * smooth(0.4, 0.15, wait);
    for (let i = 0; i <= n; i++) {
      const u = n && from + (1 - from) * i / n, x = n ? lerp(sx, goal.x - p.x, u) : sx, y = n ? lerp(sy, goal.y, u) : sy;
      const t = l > 1e-6 ? clamp(((x - ax) * lx + (y - ay) * ly) / l, 0, 1) : 0, d = Math.hypot(ax + lx * t - x, ay + ly * t - y);
      if (d < best.d) { best.d = d; best.x = x; best.y = y; }
    }
    return best;
  }

  // Follow the ball ahead of time: where it lands (for the marker on the court)
  // and the path it takes past the player.
  predictLanding() {
    const b = { p: copy(this.ball.p), v: copy(this.ball.v), w: copy(this.ball.w) };
    this.landing = null; this.path = []; this.pathOut = false;
    let n = this.rally.bounces;
    for (let i = 1; i < 900 && n < 2; i++) {
      stepBall(b, PHYS.dt, [], (type, d) => {
        if (type !== 'bounce' || ++n !== 1) return;
        if (d.p.z > 0) this.landing = { x: d.p.x, z: d.p.z, at: this.clock + i * PHYS.dt };
        this.pathOut = d.p.z > 0 && !inCourt(d.p);
      });
      if (i % 5 === 0 && b.p.z > 0.3 && n < 2) this.path.push({ t: this.clock + i * PHYS.dt, x: b.p.x, y: b.p.y, z: b.p.z, n });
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
    this.lendAHand(dt);
    this.movePlayer(dt, input);
    pd.holdDepth = this.phase === 'serve' || this.phase === 'setup';
    pd.step(dt, input.target, this.player, V(this.player.vx, 0, this.player.vz));
    this.swing.update(this.clock, pd.x, pd.y, pd.vx, pd.vy, this.eta());
    if (this.mode === 'match') this.ai.update(dt, this);

    if (this.phase === 'setup' && this.t >= this.glide.dur) this.ready();
    else if (this.phase === 'serve') { this.floatBall(); this.tryServe(); }
    else if (this.phase === 'aiServe') this.ball.p = this.ai.heldBall();
    else if (this.phase === 'waitFeed') { this.feedIn -= dt; if (this.feedIn <= 0) this.feed(); }
    else if (this.phase === 'rally' || this.phase === 'dead') {
      const r = this.rally, list = [];
      const swung = r.hits > 0 && this.ball.p.z > 0 && this.swingHit();
      if (!swung && !this.cushion && r.hits > 0 && r.last !== 'player' && this.ball.p.z > -0.1) list.push({ prev: pd.prev, cur: pd.pose, who: 'player' });
      if (this.mode === 'match' && !this.net && r.last !== 'ai' && (r.hits > 0 || r.server === 'ai')) list.push({ prev: this.ai.prev, cur: this.ai.pose, who: 'ai' });
      let n = 1;
      if (this.net && r.last === 'player' && !r.result) { this.lag += this.net.rate; n = Math.floor(this.lag); this.lag -= n; }
      if (n) stepBall(this.ball, dt, list, this.onBall);
      if (this.recheck) { this.recheck = false; this.predictLanding(); }     // clipped the net cord
      this.sinceHit = (this.sinceHit || 0) + dt;
      if (this.phase === 'rally') this.watchRally();
      else if (this.t > (this.mode === 'match' ? 2.3 : 1.3)) this.next();
    }
    if (this.net) this.net.afterStep();
  }

  watchRally() {
    const r = this.rally, w = r.lastVolley;
    if (w && this.volleyT < 0.4 && !r.result && !(this.net && w === 'ai')) {
      const inK = w === 'player' ? this.player.z < COURT.kitchen + FEET : this.ai.z > -COURT.kitchen - FEET;
      if (inK) r.kitchenMomentum(w);
    }
    if (r.hits === 0 && this.t > 4 && !this.net) { this.ready(); return; }           // the AI missed its own toss
    if (r.hits > 0 && this.sinceHit > 6 && !r.result && (!this.net || r.last === 'ai')) r.fault(r.last, 'net', 'Into the net');
    this.checkResult();
  }

  // The floating ball is struck by an upward swipe that passes its height nearby.
  tryServe() {
    const pd = this.paddle, b = this.ball, s = this.swing.cur, y = pd.y, was = this.serveY;
    this.serveY = y;
    if (y < b.p.y - 0.03) this.armed = true;
    if (!this.armed || was === undefined) return;
    const dx = b.p.x - this.player.x - pd.x;
    if (!this.pending) {
      if (!(was <= b.p.y && y >= b.p.y) || pd.vy < SWING.start * 0.8 || !s || !s.dir) return;
      if (Math.abs(dx) > 0.55) { this.armed = false; return; }
      this.pending = this.clock;
    }
    if (this.swing.rising && this.clock - this.pending < 0.04) return;   // read the full power
    this.pending = 0; this.armed = false; this.serveY = undefined;
    this.phase = 'rally'; this.t = 0;
    this.strike(s, { serveSide: this.sx });
  }

  next(told) {
    if (this.net && !told) { if (this.net.host && this.net.settled) this.net.advance(); return; }
    if (this.mode === 'match') {
      if (this.match.winner) { this.phase = 'over'; this.ballOn = false; this.out('matchEnd', { winner: this.match.winner, score: this.match.score, sets: this.match.sets, past: this.match.past, stats: this.stats }); return; }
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
