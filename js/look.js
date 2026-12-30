// Where the player's head turns. Pure maths, so it can be tested without a browser.
// Aiming uses a fixed view (see paddle.js), so nothing here can change a shot.
import { EYE, PLANE } from './paddle.js';
import { clamp, lerp, smooth } from './vec.js';

const BASE = EYE.pitch;
const angles = (p, eye) => {
  const dx = p.x - eye.x, dz = Math.max(0.35, eye.z - p.z);
  return { yaw: Math.atan2(-dx, dz), pitch: Math.atan2(p.y - eye.y, Math.hypot(dx, dz)) };
};
const mix = (a, b, k) => ({ yaw: lerp(a.yaw, b.yaw, k), pitch: lerp(a.pitch, b.pitch, k) });

export class Look {
  constructor() { this.yaw = 0; this.pitch = BASE; this.vy = 0; this.vp = 0; }
  reset() { this.yaw = 0; this.pitch = BASE; this.vy = this.vp = 0; }

  // The direction to look in before strength and smoothing, and how quickly to turn there.
  aim(game, mode) {
    const p = game.player, b = game.ball, eye = { x: p.x, y: EYE.y, z: p.z + EYE.back }, rest = { yaw: 0, pitch: BASE, time: 0.32 };
    const paddle = angles(game.paddle.pose.p, eye);
    if (mode === 'paddle') return { ...paddle, time: 0.17 };
    const front = p.z - PLANE - b.p.z;                       // ball to paddle plane
    if (!game.ballOn || game.phase === 'setup') return rest;
    if (game.phase === 'serve') {                             // ball in hand, court still in view
      return { ...mix(rest, mode === 'mix' ? mix(angles(b.p, eye), paddle, 0.35) : angles(b.p, eye), 0.5), time: 0.25 };
    }
    if (game.phase === 'dead' && game.t > 1.1) return rest;
    if (front < -0.35) return mode === 'mix' && game.phase === 'rally' ? { ...paddle, time: 0.25 } : rest;
    // Eyes lead a moving ball a little, which also hides the smoothing.
    const lead = 0.09, at = { x: b.p.x + b.v.x * lead, y: b.p.y + b.v.y * lead, z: Math.min(b.p.z + b.v.z * lead, p.z - PLANE) };
    const far = smooth(2, 7, front), ball = angles(at, eye);
    ball.pitch -= 0.1 * far;                                  // keep the court below a distant ball in view
    ball.pitch = Math.max(ball.pitch, -0.75);
    if (mode === 'ball') return { ...ball, time: 0.14 };
    const incoming = game.rally && game.rally.last === 'ai' && game.phase === 'rally' && Math.abs(b.p.x - p.x) < 1.7;
    const near = incoming ? smooth(0.5, 0.12, game.eta()) : 0;
    return { ...mix(ball, paddle, near * 0.6), time: lerp(0.15, 0.12, near) };
  }

  update(dt, game, mode, strength) {
    let t;
    if (mode === 'off') {
      // Only look up when a lob would leave the top of the view.
      const p = game.player, b = game.ball;
      const up = game.ballOn && b.p.z < p.z ? clamp(Math.atan2(b.p.y - EYE.y, p.z - b.p.z + EYE.back) - 0.3, 0, 0.5) : 0;
      t = { yaw: 0, pitch: BASE + up, time: 0.2 };
    } else {
      const a = this.aim(game, mode);
      t = { yaw: clamp(a.yaw * strength, -0.85, 0.85), pitch: clamp(BASE + (a.pitch - BASE) * strength, -0.72, 0.5), time: a.time };
      // Following the paddle never turns up after the ball. It only stops looking further
      // down than the normal view while that would push the ball off the top of the screen.
      const p = game.player, b = game.ball;
      if (mode === 'paddle' && game.ballOn && game.phase === 'rally' && b.p.z < p.z - PLANE) {
        const top = angles(b.p, { x: p.x, y: EYE.y, z: p.z + EYE.back }).pitch - 0.5;
        t.pitch = Math.max(t.pitch, Math.min(top, BASE));
      }
    }
    [this.yaw, this.vy] = ease(this.yaw, t.yaw, this.vy, t.time, dt);
    [this.pitch, this.vp] = ease(this.pitch, t.pitch, this.vp, t.time, dt);
  }
}

// Critically damped spring with a top speed: no jerks, no overshoot, same at any frame rate.
const TOP = 4;                                                // radians per second
function ease(x, to, v, time, dt) {
  const n = Math.max(1, Math.ceil(dt / 0.004)), h = dt / n, w = 2 / time;
  for (let i = 0; i < n; i++) {
    const gap = clamp(to - x, -TOP / w * 2, TOP / w * 2);
    v += (w * w * gap - 2 * w * v) * h; x += v * h;
  }
  return [x, v];
}
