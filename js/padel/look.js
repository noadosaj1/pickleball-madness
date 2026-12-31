// Where the player's head turns on the padel court. Aiming never depends on it (see ../paddle.js).
// By itself: the view follows a ball that goes past to the glass and is back in time for the hit.
// By hand: it only turns around when the player asks for it.
import { EYE, PLANE } from '../paddle.js';
import { clamp, lerp, smooth } from '../vec.js';

const SIDE = 1.8, ROUND = 2.55, TOP = 6;                      // radians, and radians per second
export class PadelLook {
  constructor(calm = false) { this.calm = calm; this.reset(); }
  reset() { this.yaw = 0; this.pitch = EYE.pitch; this.vy = this.vp = 0; this.side = 0; this.turned = 0; }
  // Turns towards the side the ball is on, or back again.
  turn(game) { this.turned = this.turned ? 0 : this.sideOf(game); }
  sideOf(game) { const a = game.wallAt ? game.wallAt.p.x : game.ball.p.x, d = a - game.player.x; return Math.abs(d) < 0.15 ? -game.hand : -Math.sign(d); }   // left is positive

  update(dt, game, auto) {
    const p = game.player, b = game.ball.p, q = game.paddle.pose.p, ez = p.z + EYE.back;
    const to = (x, y, z) => ({ yaw: Math.atan2(p.x - x, Math.max(0.35, ez - z)) * 0.8, pitch: EYE.pitch + (Math.atan2(y - EYE.y, Math.hypot(x - p.x, Math.max(0.35, ez - z))) - EYE.pitch) * 0.8 });
    let t = to(q.x, q.y, q.z), time = 0.17;
    if (game.ballOn && b.z < p.z - PLANE) t.pitch = Math.max(t.pitch, Math.min(0.3, Math.atan2(b.y - EYE.y, ez - b.z) - 0.5));   // keep the ball below the top edge
    const wall = game.live && game.mine !== false && game.wallAt, past = b.z > p.z - PLANE - 0.6;
    if (auto && wall && past && game.spot) {
      if (!this.side) this.side = this.sideOf(game);
      const hit = game.crossing(), wait = hit ? hit.t - game.clock : 1, dx = b.x - p.x, dz = ez - b.z;
      // The angle to the ball, counted on around the chosen side so that it never flips behind the head.
      let a = Math.atan2(-dx, dz) * this.side; if (a < -0.4) a += Math.PI * 2; a = clamp(a, 0, this.calm ? 1.1 : SIDE);
      const k = game.r.w ? smooth(0.6, 0.22, wait) : 0, flat = Math.max(0.8, Math.hypot(dx, dz));
      t = { yaw: lerp(a * this.side, t.yaw, k), pitch: lerp(clamp(Math.atan2(b.y - EYE.y, flat), -0.45, 0.3), t.pitch, k) }; time = 0.13;
    } else this.side = 0;
    if (auto || (this.turned && !game.live)) this.turned = 0;
    if (this.turned) { t = { yaw: this.turned * ROUND, pitch: -0.2 }; time = 0.13; }
    [this.yaw, this.vy] = ease(this.yaw, t.yaw, this.vy, time, dt); [this.pitch, this.vp] = ease(this.pitch, clamp(t.pitch, -0.72, 0.5), this.vp, time, dt);
  }
}
// The same damped spring as ../look.js, with a higher top speed because the turns are bigger.
function ease(x, to, v, time, dt) {
  const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n, w = 2 / time;
  for (let i = 0; i < n; i++) { const gap = clamp(to - x, -TOP / w * 2, TOP / w * 2); v += (w * w * gap - 2 * w * v) * h; x += v * h; }
  return [x, v];
}
