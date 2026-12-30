// A stand-in for a person: it only produces key states and a mouse target,
// with timing and aiming errors, and never touches the ball or the paddle.
import { PHYS, COURT } from '../js/constants.js';
import { stepBall } from '../js/physics.js';
import { gauss, clamp } from '../js/vec.js';
import { SERVE_Y } from '../js/game.js';
import { inCourt } from '../js/rules.js';
import { Look } from '../js/look.js';
import { EYE, fovFor, mouseToPlane } from '../js/paddle.js';

export class Bot {
  constructor(rng, { timing = 0.018, aim = 0.035 } = {}) {
    this.rng = rng; this.timing = timing; this.aim = aim;
    this.t = 0; this.input = { move: { x: 0, z: 0 }, target: { x: 0.3, y: 0.6 } };
    this.sw = null; this.key = null; this.think = 0;
  }
  g(s) { return gauss(this.rng) * s; }
  // Straight swipe through (x, y) at time `at`.
  swipe(at, x, y, ang, speed) { this.sw = { at, x, y, dx: Math.sin(ang), dy: Math.cos(ang), speed }; }

  update(dt, game) {
    this.t += dt;
    const I = this.input, p = game.player, r = game.rally;
    I.move.x = I.move.z = 0;
    const key = game.phase + (r ? r.hits : '');
    if (key !== this.key) { this.key = key; this.sw = null; this.wait = 0.7; this.think = 0; this.plan = null; }

    if (game.phase === 'serve') {
      this.wait -= dt;
      if (!this.sw && this.wait < 0) {
        const s = game.sx;
        this.swipe(this.t + 0.5, 0.3 * game.hand + this.g(this.aim * 0.6), SERVE_Y, -s * 0.62 + this.g(0.05), 5.1 + this.g(0.25));
      }
    } else if (game.phase === 'rally' && r.last === 'ai' && !r.result) {
      this.think -= dt;
      if (this.think <= 0 && !this.sw) { this.think = 0.06; this.plan = this.look(game); }
      const q = this.plan;
      if (q && !q.leave) {
        const ex = q.bx - p.x, ez = q.bz - p.z;
        if (Math.abs(ex) > 0.12) I.move.x = Math.sign(ex);
        if (Math.abs(ez) > 0.12) I.move.z = Math.sign(ez);
        const c = this.sw ? null : this.crossing(game);
        if (c && c.at - this.t < 0.2 && (c.n || q.volley)) {
          q.x = c.x; q.y = c.y; q.at = c.at;
          const lx = q.x - p.x, deep = p.z > 4.5;
          if (Math.abs(lx) < 1.35) {
            const aimX = clamp(-q.x * 0.35 + this.g(0.8), -1.8, 1.8);
            const ang = clamp((aimX - q.x) / 6, -0.8, 0.8);
            this.swipe(q.at + this.g(this.timing), lx + this.g(this.aim), q.y + this.g(this.aim), ang,
              (deep ? 3.7 : 1.0 + (p.z - 1) * 0.55) + this.g(0.3) - (q.volley ? 0.7 : 0));
          }
        }
      }
    }
    const s = this.sw;
    if (s) {
      const d = clamp((this.t - s.at) * s.speed, -0.3, 0.35);
      const k = 1 - Math.exp(-dt * 25);
      const tx = s.x + s.dx * d, ty = s.y + s.dy * d;
      if (d <= -0.3) { I.target.x += (tx - I.target.x) * k; I.target.y += (ty - I.target.y) * k; }
      else { I.target.x = tx; I.target.y = ty; }
      if (this.t - s.at > 0.5) this.sw = null;
    }
    return I;
  }

  // When and where the ball will reach the paddle plane from where we stand.
  crossing(game) {
    const b = { p: { ...game.ball.p }, v: { ...game.ball.v }, w: { ...game.ball.w } };
    let n = game.rally.bounces;
    for (let i = 1; i < 90; i++) {
      stepBall(b, PHYS.dt, [], k => { if (k === 'bounce') n++; });
      if (n > 1) return null;
      if (b.p.z >= game.player.z - 1.22) return { at: this.t + i * PHYS.dt - 0.03, x: b.p.x, y: b.p.y, n };
    }
    return null;
  }

  look(game) {
    const b = { p: { ...game.ball.p }, v: { ...game.ball.v }, w: { ...game.ball.w } }, r = game.rally, p = game.player;
    let n = r.bounces, out = false, best = null;
    const em = (k, d) => { if (k === 'bounce' && ++n === 1 && r.hits > 1 && !inCourt(d.p)) out = true; };
    for (let i = 1; i < 600 && n < 2; i++) {
      stepBall(b, PHYS.dt, [], em);
      if (out) return { leave: true };
      if (i % 3 || b.p.z < 0.6 || b.p.y < 0.25 || b.p.y > 1.7) continue;
      const volley = n === 0, bz = Math.max(0.6, b.p.z + 1.24);
      if (volley && (r.hits < 3 || bz < COURT.kitchen + 0.3)) continue;
      const bx = b.p.x - (b.p.x > p.x ? 0.45 : -0.45), t = i * PHYS.dt;
      const slack = t - Math.hypot(bx - p.x, bz - p.z) / 4 - 0.1;
      const val = Math.min(0, slack) * 10 - Math.abs(b.p.y - 0.8) - (volley ? 0.4 : 0);
      if (!best || val > best.val) best = { val, at: this.t + t - 0.035, x: b.p.x, y: b.p.y, bx, bz, volley };
    }
    return best;
  }
}

// Someone new to the game: walks roughly behind the ring on the court, never
// places the racket, and just swipes when the ball seems close.
export class Novice {
  constructor(rng, { timing = 0.06, angle = 0.3, power = 1.4 } = {}) {
    Object.assign(this, { rng, timing, angle, power, t: 0, key: null, sw: null });
    this.input = { move: { x: 0, z: 0 }, target: { x: 0.35, y: 0.55 } };
  }
  update(dt, game) {
    this.t += dt;
    const I = this.input, p = game.player, r = game.rally, g = s => gauss(this.rng) * s;
    I.move.x = I.move.z = 0;
    const key = game.phase + (r ? r.hits : '');
    if (key !== this.key) { this.key = key; this.sw = null; this.wait = 0.35 + this.rng() * 0.15; this.late = g(this.timing); this.lazy = this.rng() < 0.03; this.spot = null; }
    this.wait -= dt;
    const plan = (at, ang, sp) => { this.sw = { at, dx: Math.sin(ang), dy: Math.cos(ang), sp: Math.max(1.5, sp) }; };
    if (game.phase === 'serve' && !this.sw && this.wait < -0.5) plan(this.t + 0.4, g(this.angle), 4.5 + g(this.power));
    if (game.phase === 'rally' && r.last === 'ai' && !r.result && this.wait < 0) {
      if (game.landing && !this.spot) this.spot = { x: game.landing.x + g(0.25), z: game.landing.z + 2.3 + g(0.4) };
      if (this.spot) {
        const ex = this.spot.x - (this.spot.x > p.x ? 0.4 : -0.4) - p.x, ez = this.spot.z - p.z;
        if (Math.abs(ex) > 0.3) I.move.x = Math.sign(ex);
        if (Math.abs(ez) > 0.3) I.move.z = Math.sign(ez);
      }
      const eta = (p.z - 1.1 - game.ball.p.z) / Math.max(3, game.ball.v.z);
      if (!this.sw && !this.lazy && r.bounces === 1 && eta < 0.12) plan(this.t + eta + this.late, g(this.angle * 1.6), 4.5 + g(this.power));
    }
    const s = this.sw, hx = 0.35, hy = game.phase === 'serve' ? SERVE_Y : 0.8;
    let d = -0.3;
    if (s) { d = clamp((this.t - s.at) * s.sp, -0.3, 0.4); if (this.t - s.at > 0.6) this.sw = null; }
    const k = s && d > -0.3 ? 1 : 1 - Math.exp(-dt * 9);
    I.target.x += (hx + (s ? s.dx : 0) * d - I.target.x) * k; I.target.y += (hy + (s ? s.dy : 1) * d - I.target.y) * k;
    return I;
  }
}

// Keeps the cursor on the ball as it is drawn on the screen, through the moving camera,
// and swipes from there. With walk: false the feet are left to the game.
export class Follower extends Novice {
  constructor(rng, { walk = true, look = 'paddle', ...rest } = {}) {
    super(rng, rest); this.walk = walk; this.mode = look; this.look = new Look(); this.at = { x: 0.35, y: 0.8 }; this.view = { aspect: 4 / 3, sens: 1 };
  }
  update(dt, game) {
    const I = super.update(dt, game), p = game.player, b = game.ball.p, L = this.look, s = this.sw;
    L.update(dt, game, this.mode, 0.8);
    if (game.phase === 'serve') return I;
    const d = s ? clamp((this.t - s.at) * s.sp, -0.3, 0.4) : -0.3, move = this.walk ? I.move : { x: 0, z: 0 };
    if (d > -0.3) return { move, target: { x: this.at.x + s.dx * (d + 0.3), y: this.at.y + s.dy * (d + 0.3) } };
    if (game.phase === 'rally' && game.rally.last === 'ai') {
      const x = b.x - p.x, y = b.y - EYE.y, z = p.z + EYE.back - b.z, cy = Math.cos(L.yaw), sy = Math.sin(L.yaw), cp = Math.cos(L.pitch), sp = Math.sin(L.pitch);
      const f = z * cy - x * sy, fwd = f * cp + y * sp, th = Math.tan(fovFor(this.view.aspect) / 2);
      if (fwd > 0.2) {
        const m = mouseToPlane(clamp((x * cy + z * sy) / fwd / th / this.view.aspect, -1, 1), clamp((y * cp - f * sp) / fwd / th, -1, 1), this.view), k = 1 - Math.exp(-dt * 9);
        this.at.x += (m.x - this.at.x) * k; this.at.y += (m.y - this.at.y) * k;
      }
    }
    return { move, target: { ...this.at } };
  }
}
