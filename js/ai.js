// The opponent. It plays by the same physics as the player: it reads the ball,
// runs at human speed, and swings a paddle whose angle and speed decide the shot.
import { COURT, PHYS } from './constants.js';
import { V, copy, add, sub, mul, mad, len, norm, lerp, lerpV, clamp, smooth, gauss } from './vec.js';
import { REACH, solvePaddle, solveShotOver, stepBall } from './physics.js';
import { makePose } from './paddle.js';
import { inCourt } from './rules.js';

// speed: metres per second on foot. react: seconds before it moves. error: size of its
// misjudgements. miss, spray: chance of a clean miss and of a wild shot. aim: where it
// likes to hit, seen from where the player stands. Optional: pace of its drives, lift over the
// net, how often it plays a dink at the net, a drop from anywhere or a lob, how soon it rushes the net,
// sky: how much higher its lobs go, hold: how much shorter it aims, as very hard shots carry, and mix: a new kind of shot every time.
export const LEVELS = {
  easy: { speed: 2.5, react: 0.28, error: 1.2, miss: 0.08, spray: 0.34, wild: 2.8, aim: 'near' },
  medium: { speed: 3.3, react: 0.2, error: 1, miss: 0.03, spray: 0.16, wild: 2.5, aim: 'anywhere' },
  hard: { speed: 3.9, react: 0.14, error: 0.7, miss: 0.01, spray: 0.07, wild: 2, aim: 'away' },
};
const ACCEL = 10;
const KITCHEN_FEET = COURT.kitchen + 0.12;
const nothing = () => {};

export class AI {
  constructor(rng = Math.random) {
    this.rng = rng; this.level = LEVELS.medium;
    this.x = 0; this.z = -6.9; this.vx = 0; this.vz = 0;
    this.goal = { x: 0, z: -6.9 };
    this.time = 0; this.plan = null; this.swing = null; this.react = 0; this.think = 0;
    this.approach = false; this.serving = null; this.trick = 0;
    this.pose = this.prev = this.readyPose();
  }

  place(x, z) { this.goal = { x, z }; this.plan = this.swing = this.serving = null; this.approach = false; }

  readyPose() {
    return makePose(V(this.x - 0.16, 1.05, this.z + 0.42), norm(V(0.1, 0.12, 1)), -0.5, V(), 1);
  }

  // Called when the player hits the ball: new judgement errors for this ball.
  watch() {
    const g = () => gauss(this.rng) * L.error, L = this.level;
    this.plan = null; this.swing = null; this.think = 0;
    this.react = L.react + this.rng() * 0.14;
    this.err = { len: g() * 0.3, side: g() * 0.2, a: g() * 0.035, c: g() * 0.03, t: g() * 0.008 };
    if (this.rng() < L.miss) this.err.a = 0.3;                  // clean miss
    this.wild = this.rng() < L.spray ? L.wild : L.error;                  // sprayed shot
  }

  startServe(sx) {
    this.serving = { t: 1.5 + this.rng() * 0.5, sx, released: false };
  }
  heldBall() { return V(this.x - 0.3, 0.98, this.z + 0.5); }

  // Look ahead with the real ball physics and choose where to meet the ball.
  makePlan(ball, rally) {
    const b = { p: copy(ball.p), v: copy(ball.v), w: copy(ball.w) };
    let bounces = rally.bounces, out = false, best = null;
    const emit = (type, d) => {
      if (type !== 'bounce') return;
      if (++bounces === 1 && rally.hits > 1 && !inCourt(V(d.p.x + this.err.side, 0, d.p.z + this.err.len))) out = true;
    };
    for (let i = 1; i < 720 && bounces < 2; i++) {
      stepBall(b, PHYS.dt, [], emit);
      if (out) return { leave: true };
      if (i % 4 || b.p.z > -0.5 || b.p.y < 0.22 || b.p.y > 1.9) continue;
      const bz = Math.min(-0.6, b.p.z - 0.6);
      const volley = bounces === 0;
      if (volley && (rally.hits < 3 || bz > -KITCHEN_FEET - 0.25)) continue;
      const fore = b.p.x + 0.55, back = b.p.x - 0.5;
      const bx = Math.abs(fore - this.x) < Math.abs(back - this.x) + 0.35 ? fore : back;
      const t = i * PHYS.dt;
      const slack = t - Math.max(0, Math.hypot(bx - this.x, bz - this.z) - 0.25) / (this.level.speed * 0.92) - 0.22;
      const value = Math.min(0, slack) * 12 - Math.abs(b.p.y - 0.85) - (volley ? (this.level.rush ? -0.3 : 0.35) : 0) - Math.abs(bz - this.z) * 0.12;
      if (!best || value > best.value) {
        best = { value, slack, at: this.time + t, x: bx, z: bz, ball: { p: copy(b.p), v: copy(b.v), w: copy(b.w) }, volley };
      }
    }
    return best;
  }

  chooseShot(plan, foe) {
    const r = this.rng, p = plan.ball.p; let { dink = 0.4, drop = 0, lob = 0, sky = 0, pace = 7.8, lift = 1, hold = 0 } = this.level;
    let tx, tz, margin, Tmin;
    if (this.level.mix) {                                    // slow, hard, short or high, but never the last one again
      let k = Math.floor(r() * 3); if (k >= this.trick) k++; this.trick = k;
      [pace, lift, drop, lob] = [[6.6, 1, 0, 0], [10.8, 0.65, 0, 0], [7.8, 1, 1, 0], [7.8, 1, 0, 1]][k]; dink = 0;
    }
    if ((p.z > -3.4 && r() < dink) || (drop && r() < drop)) {                            // soft shot at the net
      tx = clamp(p.x * 0.5 + (r() - 0.5) * 2, -2.2, 2.2); tz = 1.2 + r() * 0.7; margin = 0.2 + r() * 0.2; Tmin = 0.65;
    } else {
      tx = (r() - 0.5) * 2.8 + foe.x * 0.25; tz = 3.7 + r() * 1.7 - hold;
      if (this.level.aim === 'near') tx = clamp(foe.x + (r() - 0.5) * 1.8, -2.4, 2.4);
      else if (this.level.aim === 'away' && r() < 0.7) tx = (foe.x > 0 ? -1 : 1) * (0.9 + r() * 1.3);
      else if (this.level.aim === 'lines') { tx = (r() < 0.65 === foe.x > 0 ? -1 : 1) * (1.6 + r() * 0.6); tz = 4.6 + r() * 0.8; }
      margin = (0.55 + r() * 0.6) * lift; Tmin = (tz - p.z) / pace;
      if (lob && r() < lob) { margin = 2 + sky + r(); tz = 4.6 + r() * 1.2; }
    }
    const { v } = solveShotOver(p, tx, tz, margin, Tmin);
    return this.disturb(v, 0.045 * this.wild, 0.045 * this.wild, 0.03 * this.wild);
  }
  // Human error goes into the swing itself, so it shows up as a real mishit.
  disturb(v, yaw, power, lift) {
    const g = () => gauss(this.rng), a = g() * yaw, s = 1 + g() * power;
    const h = Math.hypot(v.x, v.z), c = Math.cos(a), k = Math.sin(a);
    return V((v.x * c - v.z * k) * s, (v.y + h * g() * lift) * s, (v.x * k + v.z * c) * s);
  }

  setSwing(at, ball, want, off) {
    const { n, v } = solvePaddle(ball, want);
    const side = clamp((ball.p.x - this.x) / 0.7, -1, 1);
    const roll = side * 1.25 * (1 + 0.5 * smooth(0.9, 0.3, ball.p.y));
    const base = makePose(ball.p, n, -roll, V(), 1);
    const c = add(mad(ball.p, n, -REACH), add(mul(base.u, off.a), mul(base.w, off.c)));
    this.swing = { at, c, n, v, roll: -roll, dir: norm(v), sp: len(v) };
  }

  update(dt, game) {
    this.time += dt;
    const { ball, rally } = game;
    const live = rally && !rally.result;

    if (this.serving && !this.serving.done) {
      const s = this.serving, FALL = 0.24;
      s.t -= dt;
      if (!this.swing && s.t <= 0.3) {
        const h = this.heldBall();
        const b = { p: h, v: V(), w: V() };
        for (let i = 0; i < Math.round(FALL / dt); i++) stepBall(b, dt, [], nothing);
        const tx = -s.sx * (0.8 + this.rng() * 1.5), tz = 3.7 + this.rng() * 1.8;
        const { v } = solveShotOver(b.p, tx, tz, 0.5 + this.rng() * 0.4, 1.2);
        const wild = this.rng() < 0.07 ? 3 : 1;
        this.setSwing(this.time + s.t + FALL, b, this.disturb(v, 0.03 * wild, 0.03 * wild, 0.02 * wild), { a: 0, c: 0 });
      }
      if (!s.released && s.t <= 0) { s.released = true; game.releaseAiServe(this.heldBall()); }
      if (s.released && rally && rally.hits > 0) s.done = true;
    } else if (live && rally.last === 'player') {
      if (this.react > 0) this.react -= dt;
      else {
        this.think -= dt;
        if (!this.swing && this.think <= 0) {
          this.think = 0.08;
          this.plan = this.makePlan(ball, rally) || this.plan;
        }
        const p = this.plan;
        if (p && !p.leave) {
          this.goal = { x: p.x, z: p.z };
          if (!this.swing && p.at - this.time < 0.32 && p.at - this.time > 0.06) {
            const reach = Math.hypot(p.ball.p.x - this.x, p.ball.p.z - this.z - 0.3);
            const soon = reach - (p.at - this.time) * this.level.speed;
            if (soon < 0.85) {
              const off = { a: this.err.a, c: this.err.c };
              this.setSwing(p.at + this.err.t, p.ball, this.chooseShot(p, game.player), off);
            }
          }
        } else if (p && p.leave) this.goal = { x: this.x, z: this.z };
      }
    } else if (live && rally.last === 'ai') {
      if (rally.hits >= 3 && !this.approach && this.z > (this.level.rush ? -7.5 : -5.6) && this.rng() < (this.level.rush || 0.6) * dt) this.approach = true;
      this.goal = { x: ball.p.x * 0.2, z: this.approach ? -2.75 : -6.6 };
    } else if (rally && rally.result) this.goal = { x: this.x, z: this.z };

    this.move(dt, live && rally.lastVolley === 'ai');
    this.prev = this.pose;
    this.pose = this.swingPose(dt);
  }

  afterHit() { this.plan = null; }

  move(dt, afterVolley) {
    let dx = this.goal.x - this.x, dz = this.goal.z - this.z;
    const d = Math.hypot(dx, dz);
    // Arrive smoothly: never faster than can be braked in the distance left.
    const v = Math.min(this.level.speed, Math.sqrt(2 * ACCEL * 0.7 * d)) * (d < 0.03 ? 0 : 1);
    const wx = d ? dx / d * v : 0, wz = d ? dz / d * v : 0;
    const ex = wx - this.vx, ez = wz - this.vz, e = Math.hypot(ex, ez), m = ACCEL * dt;
    const k = e > m ? m / e : 1;
    this.vx += ex * k; this.vz += ez * k;
    if (afterVolley && this.z + this.vz * 0.15 > -KITCHEN_FEET - 0.08) this.vz = Math.min(0, this.vz);
    this.x += this.vx * dt; this.z = Math.min(-0.5, this.z + this.vz * dt);
  }

  swingPose(dt) {
    const ready = this.readyPose(), s = this.swing;
    if (!s) { ready.v = V(this.vx, 0, this.vz); return ready; }
    const t = this.time - s.at;
    if (t > 0.6) { this.swing = null; return ready; }
    const w = t < 0 ? smooth(-0.34, -0.12, t) : 1 - smooth(0.14, 0.58, t);
    const D = 0.42;
    const p = lerpV(ready.p, mad(s.c, s.dir, D * Math.tanh(s.sp * t / D)), w);
    const n = norm(lerpV(ready.n, s.n, w));
    const v = mul(sub(p, this.pose.p), 1 / dt);
    // Around contact the tangent of the swing path is exactly the planned velocity.
    return makePose(p, n, lerp(-0.5, s.roll, w), Math.abs(t) < 0.02 ? copy(s.v) : v, 1);
  }
}
