// A computer padel player: a rival, or the player's teammate. It sees the same flight of the ball
// that the physics will give, moves at human speed and makes human mistakes. All its thinking is
// done as if it stood on the far side, looking towards +z; a teammate is simply turned around.
import { BALL, COURT, PHYS, RACKET } from './court.js';
import { outside, solveShot, solveShotOver, stepBall } from './physics.js';
import { smash } from './game.js';
import { makePose } from '../paddle.js';
import { V, clamp, copy, gauss, len, lerp, lerpV, mad, mul, norm, smooth, sub } from '../vec.js';

// speed: metres per second. react: seconds before it moves. miss: chance to miss any ball, and wall: one off the
// glass or fence. error: size of its misjudgements. pace: speed of its drives. aim: where they go. net: how often it
// comes to the net. lob, big (smash out of the court) and trick (into the side fence): how often it tries those.
export const LEVELS = {
  easy: { speed: 2.7, react: 0.38, miss: 0.14, wall: 0.4, error: 2.3, pace: 9, aim: 'near', net: 0, lob: 0.05, big: 0, trick: 0 },
  medium: { speed: 3.3, react: 0.29, miss: 0.075, wall: 0.12, error: 1.6, pace: 11, aim: 'anywhere', net: 0.25, lob: 0.25, big: 0, trick: 0 },
  hard: { speed: 4.5, react: 0.16, miss: 0.018, wall: 0.03, error: 0.7, pace: 13.5, aim: 'corners', net: 0.85, lob: 0.18, big: 0, trick: 0.05 },
  pro: { speed: 4.8, react: 0.13, miss: 0.015, wall: 0.02, error: 0.55, pace: 15, aim: 'corners', net: 0.95, lob: 0.2, big: 0.8, trick: 0.3 },
};
const ACCEL = 13, REACH = BALL.r + RACKET.thick / 2, turn = a => V(-a.x, a.y, -a.z);

export class Bot {
  // team: 'far' or 'near'. half: the side it covers in doubles, seen in its own view, or 0 for the whole court.
  constructor(id, team, level, rng = Math.random) {
    this.id = id; this.team = team; this.level = level; this.rng = rng; this.half = 0; this.up = false; this.time = 0;
    this.at = { x: 0, z: -8 }; this.v = { x: 0, z: 0 }; this.goal = { x: 0, z: -8 }; this.plan = this.swing = this.serving = null; this.own = this.ready();
  }
  turned(p) { return this.team === 'near' ? turn(p) : copy(p); }
  get x() { return this.team === 'near' ? -this.at.x : this.at.x; } get z() { return this.team === 'near' ? -this.at.z : this.at.z; }
  get vx() { return this.team === 'near' ? -this.v.x : this.v.x; } get vz() { return this.team === 'near' ? -this.v.z : this.v.z; }
  get pose() { const q = this.own; return this.team === 'near' ? { ...q, p: turn(q.p), n: turn(q.n), u: turn(q.u), w: turn(q.w), v: turn(q.v) } : q; }
  // x and z in the bot's own view.
  place(x, z, now) { this.goal = { x, z }; this.plan = this.swing = this.serving = null; this.up = z > -5; if (now) { this.at = { x, z }; this.v = { x: 0, z: 0 }; } }
  ready() { return makePose(V(this.at.x - 0.16, 1.08, this.at.z + 0.42), norm(V(0.1, 0.12, 1)), -0.5, V(), 1); }

  // The best place to meet a ball along its predicted path. A plan has: slack, the seconds to spare, and value, higher is better.
  choose(plan, serve, now) {
    const L = this.level; let best = null;
    for (const q of plan.path) {
      const p = this.turned(q), t = q.t - now; if (p.z > -0.7 || t < 0.12 || q.y < 0.28 || q.y > 2.55 || (serve && !q.n)) continue;
      const volley = !q.n, high = q.y > 1.9 && p.z > -6, z = clamp(p.z - 0.5, -COURT.halfL + 0.35, -0.8), fore = p.x + 0.5, back = p.x - 0.45, W = COURT.halfW - 0.25;
      const x = clamp(Math.abs(fore - this.at.x) < Math.abs(back - this.at.x) + 0.4 ? fore : back, -W, W), away = Math.hypot(x - this.at.x, z - this.at.z);
      const slack = t - L.react - Math.max(0, away - 0.3) / L.speed - 0.12 - L.speed / ACCEL / 2;
      const value = Math.min(0, slack) * 12 - Math.abs(q.y - 0.95) * (high ? 0.15 : 0.9) - (volley ? (p.z > -5 ? -0.5 * L.net : 0.8) : 0) - away * 0.1 - (q.w ? L.wall : 0);
      if (!best || value > best.value) best = { value, slack, t: q.t, x, z, y: q.y, p, volley, w: q.w };
    }
    return best;
  }
  // A new ball to play. Whether it will be a miss is settled now, so that it looks like one.
  take(plan, now) {
    const L = this.level, r = this.rng; this.swing = null; this.plan = plan; if (!plan) return;
    const late = smooth(0.05, -0.35, plan.slack); plan.from = now + L.react + r() * 0.08;
    plan.miss = r() < L.miss + (plan.w ? L.wall : 0) + (0.1 + 2.5 * L.miss) * late; plan.error = L.error * (1 + late + (plan.w > 1 ? 0.4 : 0));
  }
  drop() { this.plan = null; }

  // Chooses a shot from p (own view). foes: where the other team stands, in this bot's view.
  shot(p, plan, foes) {
    const L = this.level, r = this.rng, W = COURT.halfW, near = foes.length ? foes.reduce((a, f) => a + f.z, 0) / foes.length : 8, foe = foes[Math.floor(r() * foes.length)] || { x: 0, z: 8 };
    const wide = () => { // away from everyone: the side with the most room
      let x = 0, room = -1; for (const c of [-W + 0.55, -W / 2, 0, W / 2, W - 0.55]) { const d = Math.min(...foes.map(f => Math.abs(f.x - c))) + r() * 1.2; if (d > room) { room = d; x = c; } } return x; };
    let out;
    if (p.y > 1.8 && p.z > -6.5 && L.net) {
      if (r() < L.big) { const s = this.winner(p); if (s) return s; }
      const s = smash(turn(p), -wide(), 15 + L.pace * 0.5, -7.2, 60); out = { v: turn(s.v), w: turn(s.w), smash: true };
    } else {
      let tx, tz, margin = 0.25 + r() * 0.45, pace = L.pace * (0.85 + r() * 0.3), spin = 25;
      if (plan.volley) { pace *= 0.95; spin = -25; margin = 0.15 + r() * 0.3; }
      tz = 6.2 + r() * 2; tx = L.aim === 'near' ? clamp(foe.x + (r() - 0.5) * 2, 0.7 - W, W - 0.7) : L.aim === 'corners' ? wide() : (r() * 2 - 1) * (W - 0.7);
      if (L.aim === 'corners') tz = 6.7 + r() * 1.5;
      if (!plan.volley && r() < L.lob * (near < 5 ? 2.4 : 0.6)) { margin = 2.3 + r() * 0.8; tz = 7.6 + r(); pace = 9; spin = 10; }
      else if (r() < L.trick) { const s = p.x > 0 ? -1 : 1; tx = s * (W - 0.45); tz = 3.6 + r() * 2; margin = 0.2; }
      const ux = tx - p.x, uz = tz - p.z, d = Math.hypot(ux, uz), w = V(uz / d * spin, 0, -ux / d * spin); out = { ...solveShotOver(p, tx, tz, margin, d / pace, w), w };
    }
    // Human error in direction, power and height.
    const g = () => gauss(r) * plan.error, a = g() * 0.022, k = 1 + g() * 0.022, h = Math.hypot(out.v.x, out.v.z), c = Math.cos(a), s = Math.sin(a);
    out.v = V((out.v.x * c - out.v.z * s) * k, (out.v.y + h * g() * 0.018) * k, (out.v.x * s + out.v.z * c) * k); return out;
  }
  // Looks for a smash that jumps out of the court or comes back over the net, by trying a few in the real physics.
  winner(p) {
    const q = turn(p), W = COURT.halfW; let best = null;
    for (const f of [0.5, -0.5, 0.85, -0.85, 0]) for (const speed of [25, 29]) {
      const s = smash(q, f * W, speed, -6.4, 200), b = { p: copy(q), v: copy(s.v), w: copy(s.w) }; let n = 0, good = 0; if (s.clear < 0.06) continue;
      for (let i = 0; i < 700 && !good; i++) { stepBall(b, PHYS.dt, (t, d) => { if (t === 'bounce') { n++; if (n > 1) good = d.p.z > 0 ? 1 : -1; } else if (t === 'wall' && !n) good = -1; }); if (outside(b.p)) good = n ? 2 : -1; }
      if (good > (best ? best.good : 0)) best = { good, v: turn(s.v), w: turn(s.w), smash: true }; if (good === 2) break;
    }
    return best;
  }

  serve(sx, second) { this.serving = { t: 1.3 + this.rng() * 0.4, sx, second, shot: null }; }      // sx in its own view
  held() { return this.turned(V(this.at.x - 0.32, 0.82, this.at.z + 0.55)); }
  serveShot(p) {
    const L = this.level, r = this.rng, { sx, second } = this.serving, W = COURT.halfW, tx = -sx * W * (0.3 + r() * 0.42), tz = 4.9 + r() * 1.3, pace = (L.pace * 0.72 + 3) * (second ? 0.85 : 1), d = Math.hypot(tx - p.x, tz - p.z), w = V((tz - p.z) / d * -15, 0, 0);
    const { v } = solveShotOver(p, tx, tz, 0.22 + r() * 0.2, d / pace, w), g = () => gauss(r) * L.error * (second ? 0.45 : 0.85), a = g() * 0.018, k = 1 + g() * 0.018;
    return { v: V((v.x - v.z * a) * k, v.y * k, (v.z + v.x * a) * k), w };
  }
  wind(at, p, shot, from) {
    const n = norm(sub(shot.v, from)), side = clamp((p.x - this.at.x) / 0.7, -1, 1), v = mul(norm(shot.v), clamp(len(shot.v) * 0.6, 4, 16));
    this.swing = { at, c: mad(p, n, -REACH), n, roll: -side * 1.25 * (1 + 0.5 * smooth(0.9, 0.3, p.y)) * smooth(2.4, 1.6, p.y), dir: norm(v), sp: len(v) };
  }

  // Returns { v, w } in the real court at the moment it hits the ball.
  update(dt, game) {
    this.time = game.clock; const now = this.time; let hit = null;
    if (this.serving) {
      const s = this.serving; s.t -= dt; const p = this.turned(this.held());
      if (!s.shot && s.t < 0.3) { s.shot = this.serveShot(p); this.wind(now + s.t, p, s.shot, V()); }
      if (s.t <= 0) { hit = s.shot; this.serving = null; }
    } else if (this.plan && game.phase === 'rally') {
      const q = this.plan; if (now > q.from) this.goal = { x: q.x, z: q.z };
      const left = q.t - now, reach = Math.hypot(q.p.x - this.at.x, q.p.z - this.at.z);
      if (!q.shot && left < 0.3 && reach - left * this.level.speed < 1.05) {
        q.shot = this.shot(q.p, q, game.foesOf(this.team).map(f => this.turned(V(f.x, 0, f.z)))); const off = q.miss ? V(0.05, q.y > 1 ? -0.34 : 0.34, 0) : V();
        this.wind(q.t + (q.miss ? 0.05 : 0), mad(q.p, off, 1), q.shot, V());
      }
      if (left <= 0) { if (q.shot && !q.miss && reach < 1.35) hit = q.shot; this.plan = null; }
    } else if (game.phase === 'rally') this.goal = this.home(game);
    this.move(dt); const was = this.own; this.own = this.swinging(); if (!this.swing || Math.abs(now - this.swing.at) > 0.02) this.own.v = mul(sub(this.own.p, was.p), 1 / dt);
    return hit && { v: this.turned(hit.v), w: this.turned(hit.w), smash: hit.smash };
  }
  // Where to wait: at the net side by side when attacking, near the back glass when defending.
  home(game) { const b = this.turned(game.ball.p), W = COURT.halfW; return { x: this.half ? this.half * W * 0.5 + b.x * 0.12 : b.x * 0.22, z: this.up ? -3 : -7.9 }; }
  move(dt) {
    const dx = this.goal.x - this.at.x, dz = this.goal.z - this.at.z, d = Math.hypot(dx, dz), s = d < 0.03 ? 0 : Math.min(this.level.speed, Math.sqrt(2 * ACCEL * 0.7 * d));
    const ex = (d ? dx / d * s : 0) - this.v.x, ez = (d ? dz / d * s : 0) - this.v.z, e = Math.hypot(ex, ez), k = e > ACCEL * dt ? ACCEL * dt / e : 1; this.v.x += ex * k; this.v.z += ez * k;
    this.at.x = clamp(this.at.x + this.v.x * dt, 0.25 - COURT.halfW, COURT.halfW - 0.25); this.at.z = clamp(this.at.z + this.v.z * dt, 0.35 - COURT.halfL, -0.7);
  }
  swinging() {
    const rest = this.ready(), s = this.swing; if (!s) return rest;
    const t = this.time - s.at; if (t > 0.6) { this.swing = null; return rest; }
    const w = t < 0 ? smooth(-0.32, -0.1, t) : 1 - smooth(0.14, 0.58, t), D = 0.42;
    return makePose(lerpV(rest.p, mad(s.c, s.dir, D * Math.tanh(s.sp * t / D)), w), norm(lerpV(rest.n, s.n, w)), lerp(-0.5, s.roll, w), V(), 1);
  }
}
