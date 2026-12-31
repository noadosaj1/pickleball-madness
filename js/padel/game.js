// The padel test court: a machine feeds balls, the player lets them come off the walls and hits
// them back. No browser code, so it can be tested headless.
import { BALL, COURT, PHYS, RACKET, setCourt } from './court.js';
import { makeBall, outside, predict, solveShot, solveShotOver, stepBall } from './physics.js';
import { EYE, PLANE, PlayerPaddle } from '../paddle.js';
import { SwingReader, sideways } from '../swing.js';
import { V, clamp, copy, len, lerp, norm, smooth, sub } from '../vec.js';

const WALK = 4.3, ACCEL = 24, BRAKE = 30, REACH = BALL.r + RACKET.thick / 2;
const HELP = { reach: 1.5, front: 0.5, behind: -0.5, hold: 0.24, drift: 0.9, area: 0.6, edge: 0.85, arm: 1.5, near: 0.08, miss: 0.25, late: 0.1 };   // as in ../game.js
export const MACHINE = V(0, 0.95, -7.2);
export const TYPES = ['back', 'side', 'fence', 'open'];

// A padel racket is thick, with a soft foam middle: the ball sinks in and springs off, so gentle
// swings already carry far, and a slow swipe straight up from the back of the court is a lob.
// Up high and near the net, a fast swipe is a smash. The topspin makes it kick up off the turf, over
// the glass or all the way back to your own side.
export const SMASH = { y: 1.75, z: 6.5, speed: 6 };
export function smash(p, tx, speed, tz = -6.6, spin = 190) {
  const ux = tx - p.x, uz = tz - p.z, dist = Math.hypot(ux, uz), w = V(uz / dist * spin, 0, -ux / dist * spin);
  return { ...solveShotOver(p, tx, tz, 0.1, dist / speed, w), w, smash: true };
}
const DEPTH = [[1.2, 2.4], [2, 4], [3, 5.6], [5, 7], [9, 7.9], [13, 8.4], [17, 8.9]];
const curve = x => { let [x0, y0] = DEPTH[0]; for (const [x1, y1] of DEPTH) { if (x <= x1) return x1 === x0 ? y1 : lerp(y0, y1, clamp((x - x0) / (x1 - x0), 0, 1)); x0 = x1; y0 = y1; } return y0; };
export function planShot({ p, swing, wide = 0, side = 1 }) {
  const { dir, peak: s } = swing, t = sideways(dir), poor = smooth(0.35, 1.25, wide), hard = Math.min(s, 13);
  const e = swing.eta - 0.05, off = Math.sign(e) * Math.max(0, Math.abs(e) - 0.05), pull = clamp(-side * off * 3, -0.7, 0.7);
  const lob = smooth(0.8, 0.97, dir.y) * (1 - smooth(2.5, 4.5, s)) * smooth(3, 6, p.z);
  const W = COURT.halfW, tx = clamp((t === 0 ? p.x * 0.45 : lerp(p.x * 0.45, Math.sign(t) * (W - 0.6), Math.abs(t))) + pull, -W + 0.4 - 0.6 * poor, W - 0.4 + 0.6 * poor);
  if (p.y > SMASH.y && p.z < SMASH.z && s > SMASH.speed) return smash(p, tx, 21 + hard * 0.65 - 4 * poor);
  const tz = lerp(curve(s), 8, lob) * (1 - 0.3 * poor);
  let vh = (8 + 0.95 * hard) * (1 - 0.25 * poor), margin = 0.25 + 0.7 * smooth(0.45, 1, dir.y) * (1 - 0.7 * smooth(4, 10, s)) + 2 * lob - 0.45 * poor;
  if (dir.y < -0.2) margin = Math.min(margin, 0.16);
  if (p.y > 1.35 && dir.y < 0.1) { vh *= 1.35; margin = Math.min(margin, 0.12); }                     // overhead
  const spin = dir.y >= 0 ? (18 + 4 * hard * dir.y) * (1 - 0.7 * lob) : -(18 + 5 * hard * -dir.y);
  const ux = tx - p.x, uz = -tz - p.z, dist = Math.hypot(ux, uz), w = V(uz / dist * spin, -t * 14, -ux / dist * spin);
  return { ...solveShotOver(p, tx, -tz, margin, Math.max(0.28, dist / vh), w), w };
}

// Where to meet a ball: the best point of its path between the first bounce and the second.
// Balls off a wall are met after it. Null when it never comes to a comfortable height.
export function bestSpot({ path, walls }, early = false) {
  let best = null, low = Infinity;
  for (const q of path) {
    if (q.n !== 1 || (!early && q.w < walls.length) || q.y < 0.45 || q.y > 1.7 || q.z > 8.5 || q.z < 1) continue;
    const cost = Math.abs(q.y - 0.9) + 0.25 * Math.max(0, q.z - 8.1); if (cost < low) { low = cost; best = q; }
  }
  return best;
}

// A ball that really does what its type says. Tries random ones through the real physics until one fits.
export function feedShot(type, pace, rng) {
  for (let i = 0; i < 120; i++) {
    const s = rng() < 0.5 ? -1 : 1, u = rng();
    const [x, z, T] = {
      back: [(rng() * 2 - 1) * 1.7, 5.4 + u * 2.4, 1.3 + rng() * 0.25], side: [s * (2 + rng() * 0.8), 5 + u * 2.6, 1.2 + rng() * 0.3],
      fence: [s * (2.1 + rng() * 0.7), 2 + u * 3.2, 1.05 + rng() * 0.3], open: [(rng() * 2 - 1) * 1.6, 3.2 + u * 1.6, 1.25 + rng() * 0.15],
    }[type], from = V(type === 'side' || type === 'fence' ? -s * 1.9 : 0, MACHINE.y, MACHINE.z);
    const w = V(-6, 0, 0), { v, clear } = solveShot(from, x, z, T / pace, w); if (clear < 0.12) continue;
    const ball = { p: copy(from), v, w }, plan = predict(ball), { walls, bounces } = plan, spot = bestSpot(plan), first = walls[0];
    if (!spot || walls.length > 2 || (first && first.t < bounces[0].t)) continue;
    const back = d => d && d.kind === 'glass' && Math.abs(d.n.z) > 0;
    const ok = type === 'back' ? walls.length === 1 && back(first) : type === 'side' ? first && first.kind === 'glass' && first.n.x !== 0 && Math.abs(spot.x) < 2.4
      : type === 'fence' ? first && first.kind === 'fence' && walls.length === 1 : !walls.length || first.t > spot.t;
    if (ok && (type === 'open' || spot.t > first.t)) return { ball, plan, spot };
  }
  return null;
}

export class PadelGame {
  constructor(emit = () => {}, rng = Math.random) {
    this.out = emit; this.rng = rng; this.player = { x: 0, z: 8.2, vx: 0, vz: 0 }; this.paddle = new PlayerPaddle(); this.swing = new SwingReader();
    this.ball = makeBall(); this.ballOn = false; this.phase = 'idle'; this.t = this.clock = 0; this.hand = 1; this.type = 'mix'; this.pace = 1; this.count = 0;
    this.machineX = 0; this.mx = 0.3; this.my = 0.9; this.care = 0; this.shot = null; this.onBall = (type, d) => this.event(type, d);
    this.reset();
  }
  reset() { this.stats = { balls: 0, good: 0, streak: 0, best: 0, walls: 0 }; }
  setHand(h) { this.hand = this.paddle.hand = h; }
  start(type = 'mix', pace = 1) {
    setCourt('singles');
    this.type = type; this.pace = pace; this.count = 0; this.reset(); Object.assign(this.player, { x: 0, z: { fence: 6.2, open: 7 }[type] || 9, vx: 0, vz: 0 }); this.wait(1.4);
  }
  wait(t) { this.phase = 'wait'; this.t = 0; this.feedIn = t; this.ballOn = false; this.clearPlan(); this.shot = null; this.line(); }
  clearPlan() { this.plan = null; this.spot = null; this.landing = null; this.wallAt = null; }
  // Chooses the next ball early, so the machine can roll to its place first.
  line() {
    const type = this.type === 'mix' ? TYPES[[0, 0, 1, 2, 0, 3, 1][this.count % 7]] : this.type;
    this.next = null; for (let k = 0; !this.next && k < 6; k++) this.next = feedShot(type, this.pace * (1 - k * 0.05), this.rng);
    this.next ||= feedShot('open', 1, this.rng); this.kind = type;
  }
  feed() {
    const { ball } = this.next; this.ball = { p: copy(ball.p), v: copy(ball.v), w: copy(ball.w) }; this.ballOn = true; this.count++;
    this.r = { last: 'machine', n: 0, w: 0, wall: null, net: false, result: null }; this.phase = 'rally'; this.t = this.sinceHit = 0; this.look();
    this.out('feed', { p: copy(ball.p), type: this.kind });
  }
  // Follow the ball ahead of time, for the marks on the court and the help of the racket.
  look() {
    const p = this.plan = predict(this.ball), c = this.clock; for (const l of [p.path, p.walls, p.bounces]) for (const q of l) q.t += c;
    if (this.r.n) for (const q of p.path) q.n += this.r.n;
    const b = p.bounces[0]; this.landing = !this.r.n && b && b.z > 0 ? b : null; this.spot = bestSpot(p) || bestSpot(p, true);
    this.wallAt = this.spot ? p.walls.filter(w => w.t < this.spot.t).at(-1) || null : null;
    // Where to stand for it: a racket's length behind the ball, on the side with more room.
    if (this.spot) { const s = this.spot, side = s.x * this.hand > COURT.halfW - 1.5 ? 1 : s.x * this.hand < 1.1 - COURT.halfW ? -1 : s.x * this.hand < -0.5 ? -1 : 1; this.stand = { x: clamp(s.x - side * this.hand * 0.55, 0.3 - COURT.halfW, COURT.halfW - 0.3), z: clamp(s.z + PLANE, 1.2, 9.6) }; }
  }

  event(type, d) {
    const r = this.r, over = !!r.result, mine = r.last === 'player';
    if (type === 'bounce') {
      r.n++;
      if (!over && mine) this.end(d.p.z < 0, d.p.z < 0 ? (r.wall ? 'Off the wall and in' : 'In') : r.net ? 'Into the net' : 'Too short');
      else if (!over && r.n === 2) this.end(false, 'Bounced twice');
      if (!mine) this.landing = null;
    } else if (type === 'wall') {
      r.w++; if (!mine) r.wall = d.kind;
      // Against your own glass is allowed in padel. The far walls and the fences are not, before a bounce.
      if (!over && mine && !r.n && (d.p.z < 0 || d.kind === 'fence')) this.end(false, d.kind === 'glass' ? 'Hit the glass first' : 'Hit the fence first');
    } else { r.net = true; if (!mine) this.recheck = true; }
    this.out(type, d);
  }
  end(good, msg) {
    const st = this.stats, r = this.r; r.result = { good, msg, wall: r.wall }; this.phase = 'dead'; this.t = 0; st.balls++;
    if (good) { st.good++; st.streak++; st.best = Math.max(st.best, st.streak); if (r.wall) st.walls++; } else st.streak = 0;
    this.out('result', r.result);
  }

  // The ball reaches the racket from the front, or from behind once it has come off the back glass.
  get dir() { return this.ball.v.z < 0 ? -1 : 1; }
  lead() { return this.dir * (this.player.z - PLANE - this.ball.p.z); }          // metres before it gets there
  get live() { return this.phase === 'rally' && this.r.last !== 'player' && this.r.last !== 'mate'; }
  get playable() { return this.live; }                                            // may the player hit it now?
  eta() { return this.live ? this.lead() / Math.max(1.5, Math.abs(this.ball.v.z)) : 0; }

  // As in ../game.js: a swipe becomes a hit when the drawn racket meets the ball. There is one
  // difference: without a swipe the racket never touches it, so a ball can always be let through.
  swingHit() {
    const b = this.ball, sw = this.swing, s = sw.cur;
    if (this.shot) return this.meet();
    if (!this.playable || !s || !s.dir || s.used || s.len < 0.05) return;
    const lead = this.lead(), dx = b.p.x - this.player.x;
    if (lead < HELP.behind || lead > 2.4 || Math.abs(dx) > HELP.reach || b.p.y > 2.6) return;
    if (!sw.active && this.clock - s.peakT > HELP.hold) return;
    if (s.dir.y < -0.55 && b.p.y < 1.35) return;                                  // taking the racket back
    if (lead > HELP.front && s.dir.x * dx > 0 && Math.abs(s.dir.x) > 0.75) return;
    if (lead > (sw.active ? HELP.front : 0.2)) return;
    if (sw.active && sw.rising && this.clock - s.t0 < 0.07 && lead > -0.3) return;
    s.used = true;
    this.shot = { ...s, ready: this.clock, wide: Math.hypot(dx - this.paddle.x, b.p.y - this.paddle.y), side: Math.sign(dx - 0.05 * this.hand) || 1, gap: 9 };
    this.meet();
  }
  meet() {
    const s = this.shot, b = this.ball, q = this.paddle.pose; if (!this.live) { this.shot = null; return; }
    const x = b.p.x - q.p.x, y = b.p.y - q.p.y, a = Math.max(0, Math.abs(x * q.u.x + y * q.u.y) - RACKET.halfLen), c = Math.max(0, Math.abs(x * q.w.x + y * q.w.y) - RACKET.halfWid);
    const face = Math.hypot(a, c), depth = b.p.z - q.p.z, ahead = this.swing.active ? x * s.dir.x + y * s.dir.y : 0;
    const last = this.lead() < -0.38 || (this.r.n > 0 && b.p.y + b.v.y * 0.012 < BALL.r) || this.clock - s.ready > HELP.late;
    const met = face < 0.01 && (Math.abs(depth) < 0.1 || ahead < 0.04), past = face > s.gap + 1e-4 && ahead < 0; s.gap = face;
    if (!last && !met && !(past && face < HELP.near)) return;
    this.shot = null; if (face < lerp(0.08, HELP.miss, this.care)) this.strike(s);
  }
  strike(s) {
    const b = this.ball, shot = planShot({ p: b.p, swing: s, wide: s.wide, side: s.side }), d = sub(shot.v, b.v), speed = len(d) * 0.72, r = this.r;
    b.v = shot.v; b.w = shot.w; r.last = 'player'; r.n = r.w = 0; r.net = false; this.sinceHit = 0; this.clearPlan();
    this.struck('player', shot);
    this.out('hit', { who: 'player', smash: !!shot.smash, p: copy(b.p), speed, q: smooth(0.35, 1.3, s.wide), out: copy(b.v), n: norm(d), wall: r.wall, timing: Math.abs(s.eta - 0.05) < 0.1 ? 0 : Math.sign(s.eta - 0.05) });
  }

  struck() {}                                               // a match keeps count here

  // The next time the ball crosses the plane of the racket. After a wall counts more than before it.
  crossing() {
    if (!this.live || !this.plan) return null;
    const z = this.player.z - PLANE, P = this.plan.path; let hit = null;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i]; if (b.t < this.clock - 0.02 || (a.z - z) * (b.z - z) > 0) continue;
      if (b.y < 2.3 && Math.abs(b.x - this.player.x) < 2 && (b.y > 0.25 || !hit) && (b.n || !this.mustBounce)) hit = b;
    }
    return hit;
  }
  moveArm(dt) {
    const pd = this.paddle, p = this.player, b = this.ball, sw = this.swing, s = this.shot || sw.cur, goal = this.crossing(), wait = goal ? goal.t - this.clock : 9;
    const m = 1 - Math.exp(-dt * 5); this.mx += (pd.x - this.mx) * m; this.my += (pd.y - this.my) * m;
    const front = p.z - PLANE - b.p.z, lead = this.lead(), near = this.live && lead < 0.9 && lead > -0.6;
    const swinging = !!this.shot || (near && this.playable && s && s.dir && !s.used && (sw.active || this.clock - s.peakT < HELP.hold));
    const spot = this.nearBall(goal, wait, swinging ? s : null), want = smooth(HELP.edge, HELP.area, spot.d);
    this.care += (want - this.care) * (1 - Math.exp(-dt / (want < this.care ? 0.05 : 0.1)));
    let x = 0, y = 0, z = 0, w = 7, top = 2.4, acc = 26;
    if (swinging) {
      const k = clamp((lead - 0.2) / Math.max(3, Math.abs(b.v.z)), 0, 0.1);
      let ex = b.p.x + b.v.x * k - p.x - pd.x - pd.ox, ey = b.p.y + b.v.y * k - pd.y - pd.oy;
      if (sw.active) { const own = clamp(ex * s.dir.x + ey * s.dir.y, 0, 0.2); ex -= s.dir.x * own; ey -= s.dir.y * own; }
      x = (pd.ox + ex) * this.care; y = (pd.oy + ey) * this.care; z = clamp(-front + REACH + pd.depth, this.shot ? -0.4 : 0, 0.5) * this.care;
      w = 50; top = 8; acc = 280;
    } else if (goal) {
      const k = this.care * HELP.drift * smooth(1.3, 0.35, wait); x = (spot.x - this.mx) * k; y = (spot.y - this.my) * k;
      const d = Math.hypot(x, y), rest = d > 0 ? Math.max(0, d - 0.05) / d : 0; x *= rest; y *= rest;
      w = lerp(8, 16, smooth(0.5, 0.15, wait)); top = 3; acc = 40;
    }
    const d = Math.hypot(x, y); if (d > HELP.arm) { x *= HELP.arm / d; y *= HELP.arm / d; }
    pd.ease(dt, clamp(pd.x + x, -HELP.reach, HELP.reach) - pd.x, y, z, w, top, acc);
  }
  nearBall(goal, wait, swing) {
    const pd = this.paddle, p = this.player, b = this.ball, best = { d: 9, x: pd.x, y: pd.y }; if (!this.live) return best;
    let ax = pd.x, ay = pd.y, bx = pd.x, by = pd.y;
    if (swing) {
      const hx = pd.x - swing.x0, hy = pd.y - swing.y0, h = Math.min(1, 0.5 / (Math.hypot(hx, hy) + 1e-6)), on = this.swing.active ? 0.2 : 0;
      ax -= hx * h; ay -= hy * h; bx += swing.dir.x * on; by += swing.dir.y * on;
    }
    const lx = bx - ax, ly = by - ay, l = lx * lx + ly * ly, D = PLANE + EYE.back, near = D / Math.max(p.z + EYE.back - b.p.z, D);
    // Once it has gone past, only the spot where it comes back counts.
    const behind = goal && this.wallAt && b.p.z > p.z - PLANE && !swing, sx = (b.p.x - p.x) * near, sy = EYE.y + (b.p.y - EYE.y) * near, n = goal ? 8 : 0, from = behind ? 1 : 0.7 * smooth(0.4, 0.15, wait);
    for (let i = 0; i <= n; i++) {
      const u = n && from + (1 - from) * i / n, x = n ? lerp(sx, goal.x - p.x, u) : sx, y = n ? lerp(sy, goal.y, u) : sy;
      const t = l > 1e-6 ? clamp(((x - ax) * lx + (y - ay) * ly) / l, 0, 1) : 0, d = Math.hypot(ax + lx * t - x, ay + ly * t - y);
      if (d < best.d) { best.d = d; best.x = x; best.y = y; }
    }
    return best;
  }

  movePlayer(dt, move) {
    const p = this.player; let { x, z } = move; const m = Math.hypot(x, z); if (m > 1) { x /= m; z /= m; }
    const ex = x * WALK - p.vx, ez = z * WALK - p.vz, e = Math.hypot(ex, ez), lim = (m > 0.01 ? ACCEL : BRAKE) * dt, k = e > lim ? lim / e : 1;
    p.vx += ex * k; p.vz += ez * k; p.x += p.vx * dt; p.z += p.vz * dt;
    const X = COURT.halfW - 0.3, Z = COURT.halfL - 0.4;                          // the walls stop you too
    if (Math.abs(p.x) > X) { p.x = clamp(p.x, -X, X); p.vx = 0; }
    if (p.z < 1.1 || p.z > Z) { p.z = clamp(p.z, 1.1, Z); p.vz = 0; }
  }

  // input: { move: {x, z}, target: {x, y} } with the target on the plane of the racket.
  step(input) {
    if (this.phase === 'idle') return;
    const dt = PHYS.dt, pd = this.paddle; this.t += dt; this.clock += dt;
    this.moveArm(dt); this.movePlayer(dt, input.move);
    pd.step(dt, input.target, this.player, V(this.player.vx, 0, this.player.vz));
    this.swing.update(this.clock, pd.x, pd.y, pd.vx, pd.vy, this.eta());
    if (this.phase === 'wait') {
      this.machineX += (this.next.ball.p.x - this.machineX) * (1 - Math.exp(-dt * 7));
      if (this.t > this.feedIn) this.feed();
      return;
    }
    this.swingHit(); stepBall(this.ball, dt, this.onBall);
    if (this.recheck) { this.recheck = false; if (this.live) this.look(); }
    this.sinceHit += dt; const r = this.r;
    if (!r.gone && outside(this.ball.p)) { r.gone = true; this.out('gone', { p: copy(this.ball.p) }); if (!r.result) this.end(false, r.last === 'player' ? 'Out of the court' : 'Missed'); }
    if (!r.result && this.sinceHit > 6) this.end(false, r.net ? 'Into the net' : 'Missed');
    if (this.phase === 'dead' && this.t > 1.5) this.wait(0.8);
  }
}
