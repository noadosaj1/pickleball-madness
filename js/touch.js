// Two thumbs: one on a joystick for walking, the other drags the paddle.
// No browser code here, so it can be tested in Node.
import { clamp } from './vec.js';

export const STICK = 54;                  // pixels from the middle to full speed
const DEAD = 0.14;

export class Thumbs {
  constructor() { this.hand = 1; this.reset(); }
  reset() { this.stick = null; this.aim = null; this.move = { x: 0, z: 0 }; this.dx = 0; this.dy = 0; this.idle = 0; }

  // The joystick is under the hand that does not hold the paddle.
  down(id, x, y, w) {
    const stickSide = this.hand > 0 ? x < w * 0.45 : x > w * 0.55;
    if (stickSide && !this.stick) {
      this.stick = { id, x, y }; return 'stick';             // it appears under the thumb, so landing never moves you
    }
    if (!stickSide && !this.aim) { this.aim = { id, x, y }; return 'aim'; }
    return null;
  }
  drag(id, x, y) {
    if (this.stick && this.stick.id === id) this.push(x, y);
    else if (this.aim && this.aim.id === id) { this.dx += x - this.aim.x; this.dy += y - this.aim.y; this.aim.x = x; this.aim.y = y; }
  }
  up(id) {
    if (this.stick && this.stick.id === id) { this.stick = null; this.move.x = this.move.z = 0; }
    if (this.aim && this.aim.id === id) { this.aim = null; this.idle = 0; }
  }
  push(x, y) {
    const s = this.stick; let dx = x - s.x, dy = y - s.y; const d = Math.hypot(dx, dy);
    // Past the edge the joystick follows the thumb, so turning back always answers at once.
    if (d > STICK) { s.x += dx * (1 - STICK / d); s.y += dy * (1 - STICK / d); dx *= STICK / d; dy *= STICK / d; }
    const r = Math.min(1, d / STICK), k = r > DEAD ? (r - DEAD) / (1 - DEAD) / (Math.hypot(dx, dy) || 1) : 0;
    this.move.x = dx * k; this.move.z = dy * k;
  }
  // How far the paddle thumb moved since the last call, in pixels.
  take() { const d = { x: this.dx, y: this.dy }; this.dx = this.dy = 0; return d; }
}

// With the thumb off the screen the paddle sinks back to a ready height, too slowly to
// count as a swing. Before a serve it also goes below the ball. at: point on the racket plane.
export function rest(at, thumbs, dt, serving) {
  thumbs.idle += dt;
  if (thumbs.aim || thumbs.idle < 0.3) return at;
  const go = (v, to) => v + clamp(to - v, -0.85 * dt, 0.85 * dt);
  return { x: serving ? go(at.x, 0.3 * thumbs.hand) : at.x, y: go(at.y, serving ? 0.5 : 0.65) };
}
